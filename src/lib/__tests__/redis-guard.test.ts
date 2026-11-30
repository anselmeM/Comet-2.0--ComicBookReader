import { beforeEach, describe, expect, it } from 'vitest';
import { isRedisAvailable, markRedisUnavailable, resetRedisGuard } from '../redis-guard';

describe('redis guard', () => {
  beforeEach(() => resetRedisGuard());

  it('is available by default', () => {
    expect(isRedisAvailable(1000)).toBe(true);
  });

  it('skips Redis for the cooldown after a failure', () => {
    markRedisUnavailable(1000);
    expect(isRedisAvailable(1000)).toBe(false);
    expect(isRedisAvailable(1000 + 4 * 60_000)).toBe(false);
    expect(isRedisAvailable(1000 + 5 * 60_000)).toBe(true);
  });

  it('can be reset', () => {
    markRedisUnavailable(1000);
    resetRedisGuard();
    expect(isRedisAvailable(1000)).toBe(true);
  });
});
