import { NextRequest, NextResponse } from 'next/server';

import { validateSession } from '@/lib/auth-utils';

import { rateLimit } from '@/lib/rate-limit';

type SessionType = NonNullable<Awaited<ReturnType<typeof validateSession>>['session']>;

export type AuthenticatedHandler<T = unknown, R = NextRequest | Request> = (
  req: R,

  context: T,

  session: SessionType,
) => Promise<NextResponse> | NextResponse;

/**

 * Higher-Order Function to wrap Next.js App Router API endpoints with standard session validation.

 * Injects the guaranteed authenticated `session` into the handler.

 */

export function withAuth<T = unknown, R extends NextRequest | Request = NextRequest | Request>(
  handler: AuthenticatedHandler<T, R>,
) {
  return async (req: R, context: T) => {
    const { session, errorResponse } = await validateSession();

    if (errorResponse || !session) {
      return errorResponse || NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Apply global per-user rate limiting through the shared limiter.

    const limiter = await rateLimit(`user_${session.user.id}`, 300, 60 * 1000);

    if (limiter.isLimited) {
      return NextResponse.json(
        { error: 'Too Many Requests' },

        {
          status: 429,

          headers: limiter.headers,
        },
      );
    }

    return handler(req, context, session);
  };
}
