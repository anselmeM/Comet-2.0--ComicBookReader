/**
 * Serverless Prisma against Neon should connect through the pooler with a
 * single connection per function instance. The production `DATABASE_URL` is a
 * sensitive Vercel secret and is left untouched; these parameters are added at
 * runtime instead so every environment (production, preview, local) gets them.
 */
export function withNeonPoolParams(url: string | undefined): string | undefined {
  if (!url) return url;
  if (!url.includes('.neon.tech')) return url;
  if (/[?&]pgbouncer=/.test(url)) return url;

  const separator = url.includes('?') ? '&' : '?';
  return `${url}${separator}pgbouncer=true&connection_limit=1&connect_timeout=10&pool_timeout=10`;
}
