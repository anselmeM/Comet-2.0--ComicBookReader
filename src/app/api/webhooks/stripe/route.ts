import { headers } from 'next/headers';
import { NextResponse } from 'next/server';
import { stripe } from '@/lib/stripe';
import { db } from '@/lib/db';
import { getCache, setCache } from '@/lib/cache';
import { logger } from '@/lib/logger';
import Stripe from 'stripe';

/**
 * Stripe SDK v22's `Subscription` type omits `current_period_end` (a real
 * Stripe API field). Read it defensively so the webhook still syncs the
 * period end when the API returns it.
 */
function currentPeriodEndSeconds(subscription: Stripe.Subscription): number {
  return (
    (subscription as Stripe.Subscription as { current_period_end?: number }).current_period_end ??
    0
  );
}

/**
 * Price IDs that grant PREMIUM. Empty when billing isn't configured — in that
 * case we accept whatever price Stripe reports (nothing to compare against).
 */
function premiumPriceIds(): string[] {
  return [process.env.STRIPE_PREMIUM_PRICE_ID, process.env.STRIPE_PREMIUM_PRICE_ID_ANNUAL].filter(
    (id): id is string => Boolean(id),
  );
}

/**
 * Returns true when the purchased price is one of our configured PREMIUM
 * prices. Guards against any completed checkout on the account (other
 * products, internal test prices) accidentally unlocking PREMIUM. When no
 * prices are configured there is nothing to compare against, so allow.
 */
function isPremiumPrice(priceId: string): boolean {
  const allowed = premiumPriceIds();
  return allowed.length === 0 || allowed.includes(priceId);
}

function subscriptionIsActive(subscription: Stripe.Subscription): boolean {
  return subscription.status === 'active' || subscription.status === 'trialing';
}

/**
 * Statuses that mean access is over. `past_due` is deliberately excluded:
 * Stripe is still retrying payment, and a later invoice.payment_succeeded
 * restores access — we should not revoke on a transient failure.
 */
function subscriptionIsTerminal(subscription: Stripe.Subscription): boolean {
  return ['unpaid', 'canceled', 'incomplete_expired'].includes(subscription.status);
}

/**
 * POST /api/webhooks/stripe — Securely handles Stripe events.
 *
 * Error semantics matter for Stripe's retry policy:
 * - 400 (signature failure, missing metadata): permanent — Stripe won't retry.
 * - 500 (transient processing failure): Stripe retries with backoff. The DB
 *   writes below are idempotent (set the same values), so retries are safe
 *   (at-least-once delivery without duplicate side effects).
 */
export async function POST(req: Request) {
  const body = await req.text();
  const signature = (await headers()).get('Stripe-Signature');

  // Fail closed. Passing an empty string to constructEvent is NOT a no-op —
  // Stripe computes the HMAC with whatever key it is given, so a missing secret
  // would let anyone forge a valid signature and grant themselves PREMIUM.
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!webhookSecret) {
    logger.error('[Stripe Webhook] STRIPE_WEBHOOK_SECRET is not configured; refusing to process');
    return new NextResponse('Webhook not configured', { status: 503 });
  }

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(body, signature ?? '', webhookSecret);
  } catch (error) {
    // Invalid signature or missing secret — acknowledge with 400 (no retry).
    return new NextResponse(`Webhook Error: ${(error as Error).message}`, { status: 400 });
  }

  try {
    // Idempotency: Stripe redelivers events with the same id; skip anything
    // already processed successfully (24h window). Failures are NOT marked, so
    // retries re-run.
    const processed = await getCache(`stripe:event:${event.id}`);
    if (processed) {
      return new NextResponse(null, { status: 200 });
    }

    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object as Stripe.Checkout.Session;
        const userId = session.metadata?.userId;

        if (!userId) {
          // Non-billing checkout or missing metadata — permanent, no retry.
          return new NextResponse('User id is required', { status: 400 });
        }
        if (!session.subscription) {
          // One-off payment (no subscription) — nothing to sync; acknowledge.
          return new NextResponse(null, { status: 200 });
        }

        if (session.payment_status === 'unpaid') {
          // Checkout finished without payment (e.g. async method pending).
          // Do not grant PREMIUM; the later invoice.payment_succeeded will.
          return new NextResponse(null, { status: 200 });
        }

        const subscription = await stripe.subscriptions.retrieve(session.subscription as string);
        const priceId = (subscription as Stripe.Subscription).items.data[0]?.price.id;
        if (!priceId) {
          logger.error('[Stripe Webhook] Subscription has no price items', {
            subscriptionId: subscription.id,
          });
          return new NextResponse('Subscription has no price', { status: 400 });
        }

        if (!isPremiumPrice(priceId)) {
          // Permanent — retrying will not change the price.
          logger.error('[Stripe Webhook] Checkout completed for non-PREMIUM price', { priceId });
          return new NextResponse('Price is not a configured PREMIUM price', { status: 400 });
        }

        const updated = await db.user.updateMany({
          where: { id: userId },
          data: {
            stripeSubscriptionId: subscription.id,
            stripeCustomerId: (subscription as Stripe.Subscription).customer as string ?? null,
            stripePriceId: priceId,
            stripeCurrentPeriodEnd: new Date(currentPeriodEndSeconds(subscription) * 1000),
            plan: 'PREMIUM',
          },
        });
        if (updated.count === 0) {
          logger.error('[Stripe Webhook] Checkout metadata references unknown user', { userId });
          return new NextResponse('Unknown user', { status: 400 });
        }
        break;
      }

      case 'invoice.payment_succeeded': {
        const invoice = event.data.object as Stripe.Invoice & { subscription?: string | null };
        if (!invoice.subscription) {
          // One-off invoice — nothing to renew; acknowledge.
          break;
        }

        const subscription = await stripe.subscriptions.retrieve(invoice.subscription);
        const priceId = (subscription as Stripe.Subscription).items.data[0]?.price.id;
        if (!priceId) {
          // Permanent condition — retrying will not add a price item.
          logger.error('[Stripe Webhook] Subscription has no price items', {
            subscriptionId: subscription.id,
          });
          return new NextResponse('Subscription has no price', { status: 400 });
        }

        const updated = await db.user.updateMany({
          where: { stripeSubscriptionId: subscription.id },
          data: {
            stripePriceId: priceId,
            stripeCurrentPeriodEnd: new Date(currentPeriodEndSeconds(subscription) * 1000),
          },
        });
        if (updated.count === 0) {
          // No local user owns this subscription — retrying won't help.
          logger.warn('[Stripe Webhook] No user for subscription; acknowledging', {
            subscriptionId: subscription.id,
          });
        }
        break;
      }

      case 'customer.subscription.deleted': {
        const subscription = event.data.object as Stripe.Subscription;

        await db.user.updateMany({
          where: { stripeSubscriptionId: subscription.id },
          data: {
            stripeSubscriptionId: null,
            stripePriceId: null,
            stripeCurrentPeriodEnd: null,
            plan: 'FREE',
          },
        });
        break;
      }

      case 'customer.subscription.updated': {
        const subscription = event.data.object as Stripe.Subscription;
        const priceId = subscription.items?.data?.[0]?.price.id;

        // Only active/trialing subscriptions grant PREMIUM. Terminal states
        // (canceled/unpaid/expired/incomplete) drop to FREE; `past_due` is
        // transient (Stripe is retrying) and is handled by payment_failed.
        if (!subscriptionIsActive(subscription)) {
          await db.user.updateMany({
            where: { stripeSubscriptionId: subscription.id },
            data: {
              stripeSubscriptionId: subscription.status === 'canceled' ? null : subscription.id,
              stripePriceId: null,
              stripeCurrentPeriodEnd: null,
              plan: 'FREE',
            },
          });
          break;
        }

        // An active subscription must still be on one of our PREMIUM prices.
        // Without this, a subscription created for any other price on the
        // account would unlock PREMIUM here even though checkout validates it.
        if (priceId && !isPremiumPrice(priceId)) {
          logger.error('[Stripe Webhook] Active subscription has non-PREMIUM price', { priceId });
          await db.user.updateMany({
            where: { stripeSubscriptionId: subscription.id },
            data: { plan: 'FREE' },
          });
          break;
        }

        await db.user.updateMany({
          where: { stripeSubscriptionId: subscription.id },
          data: {
            ...(priceId ? { stripePriceId: priceId } : {}),
            stripeCurrentPeriodEnd: new Date(currentPeriodEndSeconds(subscription) * 1000),
            plan: 'PREMIUM',
          },
        });
        break;
      }

      case 'invoice.payment_failed': {
        // Dunning: stop the retry's side effects from leaving the user on
        // PREMIUM. Only downgrade when the subscription is no longer active —
        // Stripe still retries payment for past_due subscriptions, and an
        // eventual invoice.payment_succeeded restores PREMIUM.
        const invoice = event.data.object as Stripe.Invoice & { subscription?: string | null };
        if (!invoice.subscription) {
          break;
        }

        const subscription = await stripe.subscriptions.retrieve(invoice.subscription);
        if (subscriptionIsTerminal(subscription)) {
          await db.user.updateMany({
            where: { stripeSubscriptionId: subscription.id },
            data: { plan: 'FREE' },
          });
        }
        break;
      }

      default:
        // Unhandled event type — acknowledge so Stripe stops delivering it.
        break;
    }
  } catch (error) {
    logger.error('[Stripe Webhook] Processing failed', { type: event.type }, error as Error);
    // 500 → Stripe retries with backoff. Writes are idempotent, so retries
    // are safe; the failure is surfaced in logs for investigation.
    return new NextResponse('Webhook processing failed', { status: 500 });
  }

  // Mark as processed (24h) so Stripe redeliveries are deduped. Failures above
  // return before this, so a 500 keeps the event unmarked for retry.
  await setCache(`stripe:event:${event.id}`, '1', 60 * 60 * 24);

  return new NextResponse(null, { status: 200 });
}
