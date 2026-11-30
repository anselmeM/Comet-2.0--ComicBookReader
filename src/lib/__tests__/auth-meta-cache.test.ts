import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearAuthMetaCache, getAuthMeta } from '../auth-meta-cache';

const load = (meta: { plan: string; role: string; passwordChangedAt: Date | null } | null) =>
  vi.fn(async () => meta);

describe('getAuthMeta', () => {
  beforeEach(() => clearAuthMetaCache());

  it('loads once and serves from cache within the TTL', async () => {
    const loader = load({ plan: 'PREMIUM', role: 'USER', passwordChangedAt: null });

    const first = await getAuthMeta('u1', loader, 1000, 1000);
    const second = await getAuthMeta('u1', loader, 1000, 1500);

    expect(first?.plan).toBe('PREMIUM');
    expect(second?.plan).toBe('PREMIUM');
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('reloads after the TTL expires', async () => {
    const loader = load({ plan: 'FREE', role: 'USER', passwordChangedAt: null });

    await getAuthMeta('u1', loader, 1000, 1000);
    await getAuthMeta('u1', loader, 1000, 2500);

    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('does not cache a missing user', async () => {
    const loader = load(null);
    await getAuthMeta('missing', loader, 1000, 1000);
    await getAuthMeta('missing', loader, 1000, 1100);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('clearAuthMetaCache forces a reload', async () => {
    const loader = load({ plan: 'FREE', role: 'USER', passwordChangedAt: null });
    await getAuthMeta('u1', loader, 1000, 1000);
    clearAuthMetaCache('u1');
    await getAuthMeta('u1', loader, 1000, 1100);
    expect(loader).toHaveBeenCalledTimes(2);
  });
});
