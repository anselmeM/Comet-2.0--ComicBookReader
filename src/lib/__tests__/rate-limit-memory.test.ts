import { describe, expect, it } from 'vitest';
import { isAuthCriticalKey, rateLimit } from '../rate-limit';

// No UPSTASH env vars in the test environment, so rateLimit() exercises the
// in-memory fallback that production degrades to when Redis is unreachable.
describe('rateLimit in-memory fallback', () => {
  it('allows up to the limit then rejects', async () => {
    const key = `mem_${Date.now()}_a`;
    expect((await rateLimit(key, 2, 60_000)).isLimited).toBe(false);
    expect((await rateLimit(key, 2, 60_000)).isLimited).toBe(false);
    const third = await rateLimit(key, 2, 60_000);
    expect(third.isLimited).toBe(true);
    expect(third.remaining).toBe(0);
  });

  it('counts keys independently', async () => {
    const base = `mem_${Date.now()}_b`;
    await rateLimit(`${base}:1`, 1, 60_000);
    await rateLimit(`${base}:1`, 1, 60_000);
    expect((await rateLimit(`${base}:2`, 1, 60_000)).isLimited).toBe(false);
  });

  it('classifies auth-critical keys', () => {
    expect(isAuthCriticalKey('auth_1.2.3.4')).toBe(true);
    expect(isAuthCriticalKey('reset_complete_x')).toBe(true);
    expect(isAuthCriticalKey('user_cuid')).toBe(false);
  });
});
