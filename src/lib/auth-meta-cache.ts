/**
 * Short-lived, in-process cache for the small slice of the user row the JWT
 * callback needs on every request (plan, role, passwordChangedAt).
 *
 * Every authenticated API call runs `auth()` → the jwt callback, which used to
 * issue a fresh `SELECT` against Neon. On cold serverless connections that
 * round-trip is expensive. A short TTL keeps plan/role changes and token
 * revocation accurate to within 30 seconds while removing the query from the
 * hot path.
 */
export interface AuthMeta {
  plan: string;
  role: string;
  passwordChangedAt: Date | null;
}

interface Entry {
  value: AuthMeta;
  expiresAt: number;
}

const DEFAULT_TTL_MS = 30_000;
const MAX_ENTRIES = 5_000;

const store = new Map<string, Entry>();

export async function getAuthMeta(
  userId: string,
  load: (id: string) => Promise<AuthMeta | null>,
  ttlMs: number = DEFAULT_TTL_MS,
  now: number = Date.now(),
): Promise<AuthMeta | null> {
  const hit = store.get(userId);
  if (hit && hit.expiresAt > now) return hit.value;

  const value = await load(userId);
  if (value) {
    if (store.size >= MAX_ENTRIES) store.clear();
    store.set(userId, { value, expiresAt: now + ttlMs });
  }
  return value;
}

export function clearAuthMetaCache(userId?: string): void {
  if (userId) store.delete(userId);
  else store.clear();
}
