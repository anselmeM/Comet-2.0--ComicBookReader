/**
 * @file Next.js Middleware — Route Protection
 */
import NextAuth from 'next-auth';
import { authConfig } from './auth.config';
import { NextResponse } from 'next/server';
import { isTestAuthBypassEnabled } from '@/lib/test-auth';

const { auth } = NextAuth(authConfig);

export default auth((req) => {
  const { nextUrl } = req;
  const isLoggedIn = !!req.auth;

  const isPublicApiRoute =
    nextUrl.pathname.startsWith('/api/auth') ||
    nextUrl.pathname === '/api/stripe/locale' ||
    nextUrl.pathname === '/api/health' ||
    nextUrl.pathname.startsWith('/api/webhooks/');

  const isPublicRoute = [
    '/',
    '/login',
    '/register',
    '/forgot-password',
    '/reset-password',
    '/pricing',
  ].includes(nextUrl.pathname);

  if (isPublicRoute) {
    if (isLoggedIn && (nextUrl.pathname === '/login' || nextUrl.pathname === '/register')) {
      return Response.redirect(new URL('/library', nextUrl));
    }
  } else if (!isPublicApiRoute) {
    // Auth bypass for testing — e2e runs only (E2E_TEST_MODE), never deployed
    const hasBypass = isTestAuthBypassEnabled() && req.cookies.get('__COMET_TEST_BYPASS');
    if (!hasBypass && !isLoggedIn) {
      let callbackUrl = nextUrl.pathname;
      if (nextUrl.search) {
        callbackUrl += nextUrl.search;
      }
      const encodedCallbackUrl = encodeURIComponent(callbackUrl);
      return Response.redirect(new URL(`/login?callbackUrl=${encodedCallbackUrl}`, nextUrl));
    }
  }

  // 2. Generate CSP Nonce for requests that proceed
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const isDev = process.env.NODE_ENV === 'development';
  const storageOrigins = [
    process.env.NEXT_PUBLIC_AWS_ENDPOINT,
    'https://*.720bf5927abfac2a87f236c63a5941a6.r2.cloudflarestorage.com',
  ]
    .filter(Boolean)
    .join(' ');
  const connectSrc = `connect-src 'self' https://comicvine.gamespot.com https://api.stripe.com https://*.ingest.sentry.io https://*.ingest.us.sentry.io ${storageOrigins}${isDev ? ' http://localhost:3101 ws://localhost:*' : ''};`;
  const cspHeader =
    `default-src 'self'; script-src 'self' ${isDev ? "'unsafe-eval'" : ''} 'nonce-${nonce}' https://js.stripe.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' blob: data: https://comicvine.gamespot.com https://images.unsplash.com https://i.pravatar.cc https://www.transparenttextures.com; font-src 'self' https://fonts.gstatic.com; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; worker-src 'self' blob:; ${connectSrc}${isDev ? '' : ' upgrade-insecure-requests;'}`
      .replace(/\s{2,}/g, ' ')
      .trim();

  const requestHeaders = new Headers(req.headers);
  requestHeaders.set('x-nonce', nonce);
  // Next.js reads the nonce from the `content-security-policy` REQUEST header
  // (see next/dist/server/route-modules/app-page/parse-request-headers.js) and
  // stamps it onto its own inline hydration/bootstrap scripts. Setting the CSP
  // only on the response leaves those scripts nonce-less, so the browser blocks
  // them, React never hydrates, and every framer-motion element stays stuck at
  // its `initial` state (opacity: 0).
  requestHeaders.set('Content-Security-Policy', cspHeader);

  const response = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });
  response.headers.set('Content-Security-Policy', cspHeader);
  return response;
});

export const config = {
  // Match all routes EXCEPT static files, _next internals, and favicon
  matcher: [
    // PWA assets (sw.js, workbox-*.js, swe-worker-*.js, worker-*.js) must be
    // reachable without a session: the browser fetches them before/without auth.
    // Intercepting them 302s to /login, so the SW never registers or updates and
    // stale bundles keep being served.
    '/((?!_next/static|_next/image|favicon.ico|icons/|manifest.json|sw\\.js|workbox-|swe-worker-|worker-|unrar\\.wasm|offline\\.html|robots\\.txt|openapi\\.json|\\.well-known).*)',
  ],
};
