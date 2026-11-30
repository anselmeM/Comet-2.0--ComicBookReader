/**

 * @file API Cache using Upstash Redis

 * Falls back to in-memory Map if Redis is not configured.

 */

import { Redis } from '@upstash/redis';

import { logger } from '@/lib/logger';

import { withTimeout } from '@/lib/with-timeout';
import { isRedisAvailable, markRedisUnavailable } from '@/lib/redis-guard';

// A hung Redis request must not stall the route; Upstash normally answers in
// single-digit ms, so 250ms is generous. Fall back to memory on timeout.
const REDIS_TIMEOUT_MS = 250;

// Initialize Redis client if environment variables are present

let redis: Redis | null = null;

try {
  if (process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN) {
    redis = Redis.fromEnv();
  }
} catch (err) {
  logger.warn(
    '[Cache] Failed to initialize Upstash Redis:',

    {},

    err instanceof Error ? err : undefined,
  );
}

// In-memory fallback

type CacheEntry<T> = {
  data: T;

  expiresAt: number;
};

const memoryStore = new Map<string, CacheEntry<unknown>>();

/**

 * Gets a value from the cache.

 */

export async function getCache<T>(key: string): Promise<T | null> {
  if (redis && isRedisAvailable()) {
    try {
      return await withTimeout(redis.get<T>(key), REDIS_TIMEOUT_MS);
    } catch (err) {
      markRedisUnavailable();

      logger.error(
        `[Cache] Redis GET error for key ${key}:`,

        {},

        err instanceof Error ? err : undefined,
      );
    }
  }

  // Fallback to memory

  const entry = memoryStore.get(key);

  if (!entry) return null;

  if (Date.now() > entry.expiresAt) {
    memoryStore.delete(key);

    return null;
  }

  return entry.data as T;
}

/**

 * Sets a value in the cache with a specific TTL.

 */

export async function setCache<T>(key: string, data: T, ttlSeconds = 60): Promise<void> {
  if (redis && isRedisAvailable()) {
    try {
      await withTimeout(redis.set(key, data, { ex: ttlSeconds }), REDIS_TIMEOUT_MS);

      return;
    } catch (err) {
      markRedisUnavailable();

      logger.error(
        `[Cache] Redis SET error for key ${key}:`,

        {},

        err instanceof Error ? err : undefined,
      );
    }
  }

  // Fallback to memory

  memoryStore.set(key, {
    data,

    expiresAt: Date.now() + ttlSeconds * 1000,
  });

  if (memoryStore.size > 500) {
    const oldestKey = memoryStore.keys().next().value;

    if (oldestKey) memoryStore.delete(oldestKey);
  }
}

/**

 * Invalidates a specific cache key or multiple keys using a prefix.

 */

export async function invalidateCache(keyOrPrefix: string, usePrefix = false): Promise<void> {
  if (redis && isRedisAvailable()) {
    try {
      if (!usePrefix) {
        await withTimeout(redis.del(keyOrPrefix), REDIS_TIMEOUT_MS);
      } else {
        // Caution: KEYS/SCAN might be slow on large databases,

        // but for a user-prefixed cache it's usually fine.

        let cursor = '0';

        do {
          const [nextCursor, keys] = await withTimeout(redis.scan(cursor, {
            match: `${keyOrPrefix}*`,

            count: 100,
          }), REDIS_TIMEOUT_MS);

          if (keys.length > 0) {
            await withTimeout(redis.del(...keys), REDIS_TIMEOUT_MS);
          }

          cursor = nextCursor;
        } while (cursor !== '0');
      }

      return;
    } catch (err) {
      markRedisUnavailable();

      logger.error(
        `[Cache] Redis DEL error for ${keyOrPrefix}:`,

        {},

        err instanceof Error ? err : undefined,
      );
    }
  }

  // Fallback to memory

  if (!usePrefix) {
    memoryStore.delete(keyOrPrefix);

    return;
  }

  for (const key of memoryStore.keys()) {
    if (key.startsWith(keyOrPrefix)) {
      memoryStore.delete(key);
    }
  }
}

/**

 * Helper to generate a cache key for a user and endpoint.

 */

export function genCacheKey(userId: string, endpoint: string, params?: unknown): string {
  const base = `comet:u:${userId}:${endpoint}`;

  if (!params) return base;

  // Use a stable stringify for params to ensure consistent keys

  const stableParams =
    typeof params === 'object' && params !== null
      ? Object.keys(params)

          .sort()

          .reduce<Record<string, unknown>>((acc, key) => {
            acc[key] = (params as Record<string, unknown>)[key];

            return acc;
          }, {})
      : params;

  return `${base}:${JSON.stringify(stableParams)}`;
}
