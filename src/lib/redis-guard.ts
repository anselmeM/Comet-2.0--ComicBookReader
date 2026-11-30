/**
 * Per-instance circuit breaker for Upstash.
 *
 * When Redis is unreachable every call pays the full timeout (800ms). An API
 * route that touches rate limiting + cache would then spend ~2.4s doing
 * nothing. After one failure, skip Redis for a cooldown so requests go
 * straight to the in-memory fallback.
 */
const COOLDOWN_MS = 30_000;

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
