import { NextResponse } from 'next/server';

import { withAuth } from '@/lib/api-middleware';

import { db } from '@/lib/db';

import { createNotification } from '@/lib/notifications';

import { logger } from '@/lib/logger';

import { parseJsonBody, badRequest } from '@/lib/api-validation';

import { FriendRequestActionSchema } from '@/types/schemas';

/**

 * PUT /api/friends/requests/[id] â€” Accepts or declines a friend request

 */

export const PUT = withAuth(
  async (req: Request, { params }: { params: Promise<{ id: string }> }, session) => {
    let id: string | undefined;

    try {
      ({ id } = await params);

      const body = await parseJsonBody(FriendRequestActionSchema, req);

      if (!body.ok) return badRequest(body.error);

      const { action } = body.data;

      const request = await db.friendRequest.findUnique({
        where: { id },

        include: {
          receiver: {
            select: { name: true },
          },
        },
      });

      if (!request) {
        return NextResponse.json({ error: 'Request not found' }, { status: 404 });
      }

      if (request.receiverId !== session.user.id) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }

      const nextStatus = action === 'ACCEPT' ? 'ACCEPTED' : 'DECLINED';

      // Conditional transition inside a transaction: only a still-PENDING
      // request addressed to this user moves, so two concurrent accepts cannot
      // both create a friendship. An upsert makes a retry/existing row a no-op.
      const applied = await db.$transaction(async (tx) => {
        const transitioned = await tx.friendRequest.updateMany({
          where: { id, receiverId: session.user.id, status: 'PENDING' },
          data: { status: nextStatus },
        });

        if (transitioned.count === 0) return false;

        if (action === 'ACCEPT') {
          await tx.friendship.upsert({
            where: {
              userId_friendId: { userId: request.senderId, friendId: request.receiverId },
            },
            update: {},
            create: { userId: request.senderId, friendId: request.receiverId },
          });
        }

        return true;
      });

      if (!applied) {
        return NextResponse.json({ error: 'Request already processed' }, { status: 409 });
      }

      if (action === 'DECLINE') {
        return NextResponse.json({ success: true, message: 'Friend request declined' });
      }

      // Create notification for the sender

      await createNotification({
        userId: request.senderId,

        type: 'FRIEND_REQUEST_ACCEPTED',

        title: 'Friend Request Accepted',

        message: `${request.receiver.name || 'A user'} accepted your friend request!`,

        link: '/friends', // Link to friends page
      });

      return NextResponse.json({ success: true, message: 'Friend request accepted' });
    } catch (error) {
      logger.error('Friend Request PUT error', { id }, error as Error);

      return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
  },
);
