import { asRoute } from '@/test/api-helpers';
import { dbMock as db } from '@/test/db-mock';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as routeModule from './route';
const { POST } = asRoute(routeModule);
import { stripe } from '@/lib/stripe';
import { headers } from 'next/headers';

vi.mock('@/lib/db', () => ({
  db: {
    user: {
      updateMany: vi.fn(),
    },
  },
}));

vi.mock('@/lib/stripe', () => ({
  stripe: {
    webhooks: {
      constructEvent: vi.fn(),
    },
    subscriptions: {
      retrieve: vi.fn(),
    },
  },
}));

vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

const { cache } = vi.hoisted(() => ({
  cache: { getCache: vi.fn(), setCache: vi.fn(), invalidateCache: vi.fn() },
}));
vi.mock('@/lib/cache', () => cache);

describe('POST /api/webhooks/stripe', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.STRIPE_WEBHOOK_SECRET = 'test_webhook_secret';
    vi.mocked(db.user.updateMany).mockResolvedValue({ count: 1 } as any);
    cache.getCache.mockResolvedValue(null);
    cache.setCache.mockResolvedValue(undefined);
  });

  function mockHeaders(signature: string | null) {
    const get = vi.fn((key: string) => {
      if (key === 'Stripe-Signature') return signature;
      return null;
    });
    vi.mocked(headers).mockResolvedValue({ get } as any);
  }

  function buildRequest(body: string, signature: string | null) {
    mockHeaders(signature);
    return new Request('http://localhost:3100/api/webhooks/stripe', {
      method: 'POST',
      body,
    });
  }

  it('returns 503 and does not parse when STRIPE_WEBHOOK_SECRET is missing', async () => {
    const prev = process.env.STRIPE_WEBHOOK_SECRET;
    delete process.env.STRIPE_WEBHOOK_SECRET;

    const res = await POST(buildRequest('{}', 'any_signature'));

    expect(res.status).toBe(503);
    expect(stripe.webhooks.constructEvent).not.toHaveBeenCalled();
    process.env.STRIPE_WEBHOOK_SECRET = prev;
  });

  it('should return 400 when stripe-signature header is missing', async () => {
    vi.mocked(stripe.webhooks.constructEvent).mockImplementation(() => {
      throw new Error('No signatures found matching the expected signature for payload');
    });

    const req = buildRequest('{}', null);
    const res = await POST(req);

    expect(res.status).toBe(400);
  });

  it('should return 400 when signature is invalid', async () => {
    vi.mocked(stripe.webhooks.constructEvent).mockImplementation(() => {
      throw new Error('No signatures found matching the expected signature for payload');
    });

    const req = buildRequest('{"type":"checkout.session.completed"}', 'invalid_signature');
    const res = await POST(req);

    expect(res.status).toBe(400);
    const text = await res.text();
    expect(text).toContain('Webhook Error');
  });

  it('should update user plan on checkout.session.completed event', async () => {
    const mockSubscription = {
      id: 'sub_test_123',
      customer: 'cus_test_123',
      items: { data: [{ price: { id: 'price_test_123' } }] },
      current_period_end: Math.floor(Date.now() / 1000) + 3600,
    };

    const mockEvent = {
      type: 'checkout.session.completed',
      data: {
        object: {
          id: 'cs_test_123',
          subscription: 'sub_test_123',
          metadata: { userId: 'user-123' },
        },
      },
    };

    vi.mocked(stripe.webhooks.constructEvent).mockReturnValue(mockEvent as any);
    vi.mocked(stripe.subscriptions.retrieve).mockResolvedValue(mockSubscription as any);

    const req = buildRequest(JSON.stringify(mockEvent), 'valid_signature');
    const res = await POST(req);

    expect(res.status).toBe(200);
    expect(stripe.webhooks.constructEvent).toHaveBeenCalledWith(
      JSON.stringify(mockEvent),
      'valid_signature',
      'test_webhook_secret',
    );
    expect(stripe.subscriptions.retrieve).toHaveBeenCalledWith('sub_test_123');
    expect(db.user.updateMany).toHaveBeenCalledWith({
      where: { id: 'user-123' },
      data: expect.objectContaining({
        stripeSubscriptionId: 'sub_test_123',
        stripeCustomerId: 'cus_test_123',
        stripePriceId: 'price_test_123',
        plan: 'PREMIUM',
      }),
    });
  });

  it('should return 400 on checkout.session.completed when userId metadata is missing', async () => {
    const mockEvent = {
      type: 'checkout.session.completed',
      data: {
        object: {
          id: 'cs_no_user',
          subscription: 'sub_test',
          metadata: {},
        },
      },
    };

    vi.mocked(stripe.webhooks.constructEvent).mockReturnValue(mockEvent as any);

    const req = buildRequest(JSON.stringify(mockEvent), 'valid_signature');
    const res = await POST(req);

    expect(res.status).toBe(400);
  });

  it('should update user on invoice.payment_succeeded event', async () => {
    const mockSubscription = {
      id: 'sub_test_456',
      items: { data: [{ price: { id: 'price_updated' } }] },
      current_period_end: Math.floor(Date.now() / 1000) + 7200,
    };

    const mockEvent = {
      type: 'invoice.payment_succeeded',
      data: {
        object: {
          subscription: 'sub_test_456',
        },
      },
    };

    vi.mocked(stripe.webhooks.constructEvent).mockReturnValue(mockEvent as any);
    vi.mocked(stripe.subscriptions.retrieve).mockResolvedValue(mockSubscription as any);

    const req = buildRequest(JSON.stringify(mockEvent), 'valid_signature');
    const res = await POST(req);

    expect(res.status).toBe(200);
    expect(db.user.updateMany).toHaveBeenCalledWith({
      where: { stripeSubscriptionId: 'sub_test_456' },
      data: expect.objectContaining({
        stripePriceId: 'price_updated',
      }),
    });
  });

  it('should downgrade user to FREE on customer.subscription.deleted event', async () => {
    const mockSubscription = {
      id: 'sub_cancelled',
    };

    const mockEvent = {
      type: 'customer.subscription.deleted',
      data: {
        object: mockSubscription,
      },
    };

    vi.mocked(stripe.webhooks.constructEvent).mockReturnValue(mockEvent as any);

    const req = buildRequest(JSON.stringify(mockEvent), 'valid_signature');
    const res = await POST(req);

    expect(res.status).toBe(200);
    expect(db.user.updateMany).toHaveBeenCalledWith({
      where: { stripeSubscriptionId: 'sub_cancelled' },
      data: expect.objectContaining({
        stripeSubscriptionId: null,
        stripePriceId: null,
        stripeCurrentPeriodEnd: null,
        plan: 'FREE',
      }),
    });
  });

  it('should return 200 for unsupported event types (acknowledged)', async () => {
    const mockEvent = {
      type: 'charge.succeeded',
      data: {
        object: { id: 'ch_123' },
      },
    };

    vi.mocked(stripe.webhooks.constructEvent).mockReturnValue(mockEvent as any);

    const req = buildRequest(JSON.stringify(mockEvent), 'valid_signature');
    const res = await POST(req);

    expect(res.status).toBe(200);
    expect(stripe.subscriptions.retrieve).not.toHaveBeenCalled();
  });

  it('acknowledges checkout without a subscription (one-off payment)', async () => {
    const mockEvent = {
      type: 'checkout.session.completed',
      data: {
        object: {
          id: 'cs_oneoff',
          subscription: null, // one-off payment, no subscription
          metadata: { userId: 'user-123' },
        },
      },
    };

    vi.mocked(stripe.webhooks.constructEvent).mockReturnValue(mockEvent as any);

    const req = buildRequest(JSON.stringify(mockEvent), 'valid_signature');
    const res = await POST(req);

    expect(res.status).toBe(200);
    expect(stripe.subscriptions.retrieve).not.toHaveBeenCalled();
    expect(db.user.updateMany).not.toHaveBeenCalled();
  });

  it('returns 500 (retryable) when subscription retrieval fails', async () => {
    const mockEvent = {
      type: 'checkout.session.completed',
      data: {
        object: {
          id: 'cs_test_123',
          subscription: 'sub_test_123',
          metadata: { userId: 'user-123' },
        },
      },
    };

    vi.mocked(stripe.webhooks.constructEvent).mockReturnValue(mockEvent as any);
    vi.mocked(stripe.subscriptions.retrieve).mockRejectedValue(new Error('stripe down'));

    const req = buildRequest(JSON.stringify(mockEvent), 'valid_signature');
    const res = await POST(req);

    expect(res.status).toBe(500);
    expect(db.user.updateMany).not.toHaveBeenCalled();
  });

  it('returns 400 (permanent) when the subscription has no price items', async () => {
    const mockEvent = {
      type: 'checkout.session.completed',
      data: {
        object: {
          id: 'cs_test_123',
          subscription: 'sub_test_123',
          metadata: { userId: 'user-123' },
        },
      },
    };

    vi.mocked(stripe.webhooks.constructEvent).mockReturnValue(mockEvent as any);
    vi.mocked(stripe.subscriptions.retrieve).mockResolvedValue({
      id: 'sub_test_123',
      items: { data: [] }, // no price items → cannot determine plan
      current_period_end: Math.floor(Date.now() / 1000) + 3600,
    } as any);

    const req = buildRequest(JSON.stringify(mockEvent), 'valid_signature');
    const res = await POST(req);

    expect(res.status).toBe(400);
    expect(db.user.updateMany).not.toHaveBeenCalled();
  });

  it('acknowledges invoice.payment_succeeded without a subscription', async () => {
    const mockEvent = {
      type: 'invoice.payment_succeeded',
      data: {
        object: {
          id: 'in_oneoff',
          subscription: null, // one-off invoice
        },
      },
    };

    vi.mocked(stripe.webhooks.constructEvent).mockReturnValue(mockEvent as any);

    const req = buildRequest(JSON.stringify(mockEvent), 'valid_signature');
    const res = await POST(req);

    expect(res.status).toBe(200);
    expect(stripe.subscriptions.retrieve).not.toHaveBeenCalled();
    expect(db.user.updateMany).not.toHaveBeenCalled();
  });

  it('skips events already processed (idempotency) without re-running work', async () => {
    cache.getCache.mockResolvedValue('1'); // already marked processed
    const mockEvent = {
      id: 'evt_already_done',
      type: 'checkout.session.completed',
      data: {
        object: {
          id: 'cs_test_123',
          subscription: 'sub_test_123',
          metadata: { userId: 'user-123' },
        },
      },
    };

    vi.mocked(stripe.webhooks.constructEvent).mockReturnValue(mockEvent as any);

    const res = await POST(buildRequest(JSON.stringify(mockEvent), 'valid_signature'));

    expect(res.status).toBe(200);
    expect(stripe.subscriptions.retrieve).not.toHaveBeenCalled();
    expect(db.user.updateMany).not.toHaveBeenCalled();
  });

  it('does not grant PREMIUM when the purchased price is not a configured PREMIUM price', async () => {
    process.env.STRIPE_PREMIUM_PRICE_ID = 'price_premium_monthly';
    process.env.STRIPE_PREMIUM_PRICE_ID_ANNUAL = 'price_premium_annual';

    const mockEvent = {
      id: 'evt_wrong_price',
      type: 'checkout.session.completed',
      data: {
        object: {
          id: 'cs_wrong',
          subscription: 'sub_wrong',
          metadata: { userId: 'user-123' },
        },
      },
    };

    vi.mocked(stripe.webhooks.constructEvent).mockReturnValue(mockEvent as any);
    vi.mocked(stripe.subscriptions.retrieve).mockResolvedValue({
      id: 'sub_wrong',
      customer: 'cus_1',
      items: { data: [{ price: { id: 'price_some_other_product' } }] },
      current_period_end: Math.floor(Date.now() / 1000) + 3600,
    } as any);

    const res = await POST(buildRequest(JSON.stringify(mockEvent), 'valid_signature'));

    expect(res.status).toBe(400);
    expect(db.user.updateMany).not.toHaveBeenCalled();

    delete process.env.STRIPE_PREMIUM_PRICE_ID;
    delete process.env.STRIPE_PREMIUM_PRICE_ID_ANNUAL;
  });

  it('downgrades to FREE on customer.subscription.updated when no longer active', async () => {
    const mockEvent = {
      id: 'evt_sub_updated_cancelled',
      type: 'customer.subscription.updated',
      data: {
        object: {
          id: 'sub_updated',
          status: 'unpaid',
          items: { data: [{ price: { id: 'price_premium_monthly' } }] },
        },
      },
    };

    vi.mocked(stripe.webhooks.constructEvent).mockReturnValue(mockEvent as any);

    const res = await POST(buildRequest(JSON.stringify(mockEvent), 'valid_signature'));

    expect(res.status).toBe(200);
    expect(db.user.updateMany).toHaveBeenCalledWith({
      where: { stripeSubscriptionId: 'sub_updated' },
      data: expect.objectContaining({ plan: 'FREE' }),
    });
  });

  it('refreshes period end and keeps PREMIUM on customer.subscription.updated when active', async () => {
    const periodEnd = Math.floor(Date.now() / 1000) + 3600;
    const mockEvent = {
      id: 'evt_sub_updated_active',
      type: 'customer.subscription.updated',
      data: {
        object: {
          id: 'sub_active',
          status: 'active',
          items: { data: [{ price: { id: 'price_premium_monthly' } }] },
          current_period_end: periodEnd,
        },
      },
    };

    vi.mocked(stripe.webhooks.constructEvent).mockReturnValue(mockEvent as any);

    const res = await POST(buildRequest(JSON.stringify(mockEvent), 'valid_signature'));

    expect(res.status).toBe(200);
    expect(db.user.updateMany).toHaveBeenCalledWith({
      where: { stripeSubscriptionId: 'sub_active' },
      data: expect.objectContaining({
        plan: 'PREMIUM',
        stripePriceId: 'price_premium_monthly',
        stripeCurrentPeriodEnd: new Date(periodEnd * 1000),
      }),
    });
  });

  it('does not grant PREMIUM to an active subscription on an unconfigured price', async () => {
    const previousPriceId = process.env.STRIPE_PREMIUM_PRICE_ID;
    process.env.STRIPE_PREMIUM_PRICE_ID = 'price_premium_monthly';
    const mockEvent = {
      id: 'evt_sub_updated_unconfigured_price',
      type: 'customer.subscription.updated',
      data: {
        object: {
          id: 'sub_unconfigured_price',
          status: 'active',
          items: { data: [{ price: { id: 'price_internal' } }] },
        },
      },
    };

    vi.mocked(stripe.webhooks.constructEvent).mockReturnValue(mockEvent as any);

    try {
      const response = await POST(buildRequest(JSON.stringify(mockEvent), 'valid_signature'));

      expect(response.status).toBe(200);
      expect(db.user.updateMany).toHaveBeenCalledWith({
        where: { stripeSubscriptionId: 'sub_unconfigured_price' },
        data: { plan: 'FREE' },
      });
    } finally {
      if (previousPriceId === undefined) {
        delete process.env.STRIPE_PREMIUM_PRICE_ID;
      } else {
        process.env.STRIPE_PREMIUM_PRICE_ID = previousPriceId;
      }
    }
  });

  it('downgrades to FREE on invoice.payment_failed for an inactive subscription', async () => {
    const mockEvent = {
      id: 'evt_payment_failed',
      type: 'invoice.payment_failed',
      data: { object: { id: 'in_failed', subscription: 'sub_past_due' } },
    };

    vi.mocked(stripe.webhooks.constructEvent).mockReturnValue(mockEvent as any);
    vi.mocked(stripe.subscriptions.retrieve).mockResolvedValue({
      id: 'sub_past_due',
      status: 'unpaid',
      items: { data: [] },
    } as any);

    const res = await POST(buildRequest(JSON.stringify(mockEvent), 'valid_signature'));

    expect(res.status).toBe(200);
    expect(db.user.updateMany).toHaveBeenCalledWith({
      where: { stripeSubscriptionId: 'sub_past_due' },
      data: { plan: 'FREE' },
    });
  });

  it('acknowledges invoice.payment_failed without a subscription', async () => {
    const mockEvent = {
      id: 'evt_payment_failed_without_subscription',
      type: 'invoice.payment_failed',
      data: { object: { id: 'in_failed_without_subscription', subscription: null } },
    };

    vi.mocked(stripe.webhooks.constructEvent).mockReturnValue(mockEvent as any);

    const response = await POST(buildRequest(JSON.stringify(mockEvent), 'valid_signature'));

    expect(response.status).toBe(200);
    expect(stripe.subscriptions.retrieve).not.toHaveBeenCalled();
    expect(db.user.updateMany).not.toHaveBeenCalled();
  });

  it('keeps PREMIUM on invoice.payment_failed while Stripe is still retrying (past_due)', async () => {
    const mockEvent = {
      id: 'evt_payment_failed_retry',
      type: 'invoice.payment_failed',
      data: { object: { id: 'in_failed2', subscription: 'sub_past_due2' } },
    };

    vi.mocked(stripe.webhooks.constructEvent).mockReturnValue(mockEvent as any);
    vi.mocked(stripe.subscriptions.retrieve).mockResolvedValue({
      id: 'sub_past_due2',
      status: 'past_due',
      items: { data: [] },
    } as any);

    const res = await POST(buildRequest(JSON.stringify(mockEvent), 'valid_signature'));

    expect(res.status).toBe(200);
    expect(db.user.updateMany).not.toHaveBeenCalled();
  });

  it('marks a successfully processed event so redeliveries are deduped', async () => {
    const mockEvent = {
      id: 'evt_fresh',
      type: 'checkout.session.completed',
      data: {
        object: {
          id: 'cs_test_123',
          subscription: 'sub_test_123',
          metadata: { userId: 'user-123' },
        },
      },
    };

    vi.mocked(stripe.webhooks.constructEvent).mockReturnValue(mockEvent as any);
    vi.mocked(stripe.subscriptions.retrieve).mockResolvedValue({
      id: 'sub_test_123',
      customer: 'cus_test_123',
      items: { data: [{ price: { id: 'price_test_123' } }] },
      current_period_end: Math.floor(Date.now() / 1000) + 3600,
    } as any);

    await POST(buildRequest(JSON.stringify(mockEvent), 'valid_signature'));

    expect(cache.setCache).toHaveBeenCalledWith('stripe:event:evt_fresh', '1', 60 * 60 * 24);
  });
});
