/**
 * @file Rate Limiter using Upstash Ratelimit
 * Falls back to an in-memory store if Redis is not configured.
 *
 * This is the single source of truth for rate limiting. `withAuth` and every
 * route that needs throttling go through `rateLimit()` so there is exactly one
 * failure policy rather than two limiter instances with different behaviour.
 */
import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';
import { logger } from '@/lib/logger';

let redis: Redis | null = null;

try {
  if (process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN) {
    redis = Redis.fromEnv();
  }
} catch (err) {
  logger.warn(
    '[RateLimit] Failed to initialize Upstash client:',
    {},
    err instanceof Error ? err : undefined,
  );
}

// Cache one Ratelimit instance per (limit, window) pair so the caller's
// contract is actually honored (the previous single instance ignored them).
const limiters = new Map<string, Ratelimit>();

function getLimiter(limit: number, windowMs: number): Ratelimit | null {
  if (!redis) return null;
  const key = `${limit}:${windowMs}`;
  const existing = limiters.get(key);
  if (existing) return existing;

  const created = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(limit, `${windowMs} ms`),
    analytics: true,
    prefix: 'comet:ratelimit',
  });
  limiters.set(key, created);
  return created;
}

/** Keys that protect authentication: if Redis is missing we must fail closed. */
const FAIL_CLOSED_PREFIXES = [
  'auth_',
  'reg_',
  'reset_',
  'reset_complete_',
  'invite_',
  'friendreq_',
  'messages_',
];

/** True for keys whose loss of rate limiting is a security regression. */
export function isAuthCriticalKey(key: string): boolean {
  return FAIL_CLOSED_PREFIXES.some((prefix) => key.startsWith(prefix));
}

// In-memory fallback
interface RateLimitRecord {
  count: number;
  resetAt: number;
}
const memoryStore = new Map<string, RateLimitRecord>();

const unlimited = (limit: number) => ({
  isLimited: false,
  remaining: limit,
  reset: 0,
  headers: {
    'X-RateLimit-Limit': limit.toString(),
    'X-RateLimit-Remaining': limit.toString(),
    'X-RateLimit-Reset': '0',
  },
});

const limited = (limit: number) => ({
  isLimited: true,
  remaining: 0,
  reset: 0,
  headers: {
    'X-RateLimit-Limit': limit.toString(),
    'X-RateLimit-Remaining': '0',
    'X-RateLimit-Reset': '0',
  },
});

/**
 * Checks if a request should be rate-limited.
 *
 * @param key Unique key to limit (e.g. IP address or email)
 * @param limit Maximum number of requests allowed
 * @param windowMs Time window in milliseconds
 * @returns Object with limit status and headers
 */
export async function rateLimit(key: string, limit: number, windowMs: number) {
  const limiter = getLimiter(limit, windowMs);

  if (limiter) {
    try {
      // The instance is scoped to this limit/window; the key alone identifies
      // the subject so different routes (and different limits) don't collide.
      const { success, remaining, reset, limit: actualLimit } = await limiter.limit(key);

      return {
        isLimited: !success,
        remaining,
        reset,
        headers: {
          'X-RateLimit-Limit': actualLimit.toString(),
          'X-RateLimit-Remaining': remaining.toString(),
          'X-RateLimit-Reset': reset.toString(),
        },
      };
    } catch (err) {
      logger.error(
        `[RateLimit] Redis error for key ${key}:`,
        {},
        err instanceof Error ? err : undefined,
      );

      // A Redis outage is exactly when credential stuffing is cheapest. On
      // serverless the in-memory fallback below is per-instance and therefore
      // no limiter at all, so auth-critical keys must fail closed on runtime
      // errors too — not just when Redis was never configured.
      if (isAuthCriticalKey(key)) {
        logger.error(`[RateLimit] Redis error — failing closed for auth key ${key}`);
        return limited(limit);
      }
    }
  }

  // Distributed limiting is unavailable. Per-instance in-memory limiting is
  // bypassable on serverless, so for auth-critical keys we fail closed (refuse)
  // rather than allow unlimited credential/reset/reset-mail traffic. Other
  // routes degrade to the per-instance fallback below instead of bricking the
  // whole app when Upstash is not configured.
  if (!redis && isAuthCriticalKey(key)) {
    logger.error(
      `[RateLimit] UPSTASH_REDIS is not configured — failing closed for auth key ${key}`,
    );
    return limited(limit);
  }

  // Fallback to memory
  const identifier = `${key}:${limit}:${windowMs}`;
  const now = Date.now();
  let record = memoryStore.get(identifier);

  if (record && now > record.resetAt) {
    memoryStore.delete(identifier);
    record = undefined;
  }

  if (!record) {
    record = {
      count: 1,
      resetAt: now + windowMs,
    };
    memoryStore.set(identifier, record);
  } else {
    record.count++;
  }

  // Prevent memory leak - more aggressive cleanup
  if (memoryStore.size > 2000) {
    const keysToDelete = Array.from(memoryStore.keys()).slice(0, 500);
    keysToDelete.forEach((k) => memoryStore.delete(k));
  }

  const current = record.count;
  const reset = record.resetAt;
  const remaining = Math.max(0, limit - current);
  const isLimited = current > limit;

  return {
    isLimited,
    remaining,
    reset,
    headers: {
      'X-RateLimit-Limit': limit.toString(),
      'X-RateLimit-Remaining': remaining.toString(),
      'X-RateLimit-Reset': reset.toString(),
    },
  };
}
