/**
 * Per-instance circuit breaker for Upstash.
 *
 * When Redis is unreachable every call pays the full timeout. An API route
 * that touches rate limiting + cache would then spend seconds doing nothing.
 * After one failure, skip Redis for a cooldown so requests go straight to the
 * in-memory fallback. Long cooldown: a dead endpoint does not self-heal.
 */
const COOLDOWN_MS = 5 * 60_000;

let disabledUntil = 0;

export function isRedisAvailable(now: number = Date.now()): boolean {
  return now >= disabledUntil;
}

export function markRedisUnavailable(now: number = Date.now()): void {
  disabledUntil = now + COOLDOWN_MS;
}

export function resetRedisGuard(): void {
  disabledUntil = 0;
}
