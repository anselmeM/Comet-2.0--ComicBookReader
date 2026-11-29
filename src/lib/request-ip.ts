import type { NextRequest } from 'next/server';

/**
 * Resolves the client IP for rate limiting.
 *
 * Prefers platform-set headers over the client-controlled `x-forwarded-for`:
 * - `x-real-ip` — set by the reverse proxy/platform (Vercel sets it)
 * - `x-vercel-forwarded-for` — Vercel's canonical forwarded header
 * - `x-forwarded-for` — falls back to the first entry (on Vercel this header
 *   is overwritten by the proxy, so it's safe there; on naive self-hosted
 *   proxies a client can append, hence the preference order)
 */
export function getClientIp(req: Request | NextRequest): string {
  // Proxy headers are only trustworthy when a known proxy overwrites them
  // (Vercel does). Operators on a naive/self-hosted proxy can set
  // TRUST_PROXY_HEADERS=false to ignore them entirely; with no reliable peer
  // address available this collapses everyone into one bucket, which fails
  // safe rather than letting a client rotate X-Forwarded-For to evade limits.
  if (process.env.TRUST_PROXY_HEADERS === 'false') {
    return '127.0.0.1';
  }

  const realIp = req.headers.get('x-real-ip');
  if (realIp) return realIp;

  const vercelForwarded = req.headers.get('x-vercel-forwarded-for');
  if (vercelForwarded) return vercelForwarded.split(',')[0].trim();

  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();

  return '127.0.0.1';
}
