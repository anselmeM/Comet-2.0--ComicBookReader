/**
 * @file API route for reading progress.
 * - GET /api/comics/[id]/progress — Fetches reading progress for a comic
 * - PUT /api/comics/[id]/progress — Updates reading progress for a comic
 *
 * Requires: Valid Auth.js session + ownership of the comic
 */
import { NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-middleware';
import { db } from '@/lib/db';
import { logger } from '@/lib/logger';
import { UpdateProgressRequestSchema } from '@/types/schemas';
import { getCache, setCache, invalidateCache } from '@/lib/cache';
import { createNotification } from '@/lib/notifications';
import { evaluateBadges, BADGES } from '@/lib/badges';

/**
 * GET /api/comics/[id]/progress — Fetches reading progress for a comic
 */
export const GET = withAuth(
  async (req: Request, { params }: { params: Promise<{ id: string }> }, session) => {
    const { id: comicId } = await params;

    try {
      // Verify ownership through the comic
      const comic = await db.comic.findUnique({
        where: { id: comicId },
        include: { progress: true },
      });

      if (!comic) {
        return NextResponse.json({ error: 'Comic not found' }, { status: 404 });
      }

      if (comic.userId !== session.user.id) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }

      return NextResponse.json(comic.progress, { status: 200 });
    } catch (err: unknown) {
      logger.error(`[API GET /comics/${comicId}/progress] ERROR`, {}, err as Error);
      return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
  },
);

/**
 * PUT /api/comics/[id]/progress — Updates reading progress for a comic.
 * Upserts the ReadingProgress record and updates User stats (streaks, time).
 */
export const PUT = withAuth(
  async (req: Request, { params }: { params: Promise<{ id: string }> }, session) => {
    const { id: comicId } = await params;

    try {
      const json = await req.json();
      const result = UpdateProgressRequestSchema.safeParse(json);

      if (!result.success) {
        return NextResponse.json(
          { error: 'Invalid request data', details: result.error.format() },
          { status: 400 },
        );
      }

      const body = result.data;

      // 1. Verify ownership and fetch user for streak logic
      const [comic, user] = await Promise.all([
        db.comic.findUnique({ where: { id: comicId } }),
        db.user.findUnique({ where: { id: session.user.id } }),
      ]);

      if (!comic || !user) {
        return NextResponse.json({ error: 'Not found' }, { status: 404 });
      }

      if (comic.userId !== session.user.id) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }

      // The library owns the authoritative page count. Never trust the client's
      // totalPages for completion status or for what we persist — a forged
      // { lastPage: 0, totalPages: 1 } would otherwise mark every comic complete.
      const authoritativeTotalPages = comic.pageCount > 0 ? comic.pageCount : body.totalPages;
      if (authoritativeTotalPages > 0 && body.lastPage >= authoritativeTotalPages) {
        return NextResponse.json(
          { error: 'lastPage cannot be greater than or equal to totalPages' },
          { status: 400 },
        );
      }

      // 2. Sanity check for timeDelta: Ensure it's not logically impossible
      // Fetch current progress to check last update time
      const currentProgress = await db.readingProgress.findUnique({
        where: { comicId },
      });

      let validatedTimeDelta = Math.max(0, body.timeDelta || 0);
      if (currentProgress?.lastReadAt && validatedTimeDelta > 0) {
        const msSinceLastUpdate = Date.now() - new Date(currentProgress.lastReadAt).getTime();
        const secondsSinceLastUpdate = Math.ceil(msSinceLastUpdate / 1000) + 30; // 30s buffer for clock drift/network

        if (validatedTimeDelta > secondsSinceLastUpdate) {
          logger.warn('[API] Suspicious timeDelta reported', {
            userId: session.user.id,
            comicId,
            validatedTimeDelta,
            secondsSinceLastUpdate,
          });
          validatedTimeDelta = Math.max(0, secondsSinceLastUpdate);
        }
      }

      // 3. Determine read status
      const readStatus =
        body.readStatus ??
        (body.lastPage === 0
          ? 'UNREAD'
          : body.lastPage >= authoritativeTotalPages - 1
            ? 'COMPLETED'
            : 'READING');

      // 4. Streak Logic
      const now = new Date();
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const yesterday = new Date(today.getTime() - 24 * 60 * 60 * 1000);
      const lastRead = user.lastReadDate ? new Date(user.lastReadDate) : null;
      if (lastRead) lastRead.setHours(0, 0, 0, 0);

      let newStreak = user.readingStreak;
      if (!lastRead) {
        newStreak = 1;
      } else {
        const diffDays = Math.floor((today.getTime() - lastRead.getTime()) / (1000 * 60 * 60 * 24));
        if (diffDays === 1) {
          newStreak += 1;
        } else if (diffDays > 1) {
          newStreak = 1;
        }
        // if diffDays === 0, streak remains unchanged
      }

      // 5. Run database updates in an interactive transaction
      const progress = await db.$transaction(async (tx) => {
        // Read the previous state inside the transaction so pagesReadDelta is
        // not derived from a snapshot taken before the row lock.
        const txCurrentProgress = await tx.readingProgress.findUnique({ where: { comicId } });

        // Upsert progress
        const p = await tx.readingProgress.upsert({
          where: { comicId },
          update: {
            lastPage: body.lastPage,
            totalPages: authoritativeTotalPages,
            zoomLevel: body.zoomLevel,
            readStatus,
            totalTimeSpent: { increment: validatedTimeDelta },
            lastReadAt: now,
          },
          create: {
            userId: session.user.id,
            comicId,
            lastPage: body.lastPage,
            totalPages: authoritativeTotalPages,
            zoomLevel: body.zoomLevel,
            readStatus,
            totalTimeSpent: validatedTimeDelta,
            lastReadAt: now,
          },
        });

        // Update comic lastReadAt
        await tx.comic.update({
          where: { id: comicId },
          data: { lastReadAt: now },
        });

        // Streak writes are conditional so two concurrent saves cannot both
        // increment it: UPDATE re-evaluates its predicate after locking the row,
        // so the losing writer matches zero rows.
        if (!lastRead) {
          await tx.user.updateMany({
            where: { id: session.user.id, lastReadDate: null },
            data: { readingStreak: 1, lastReadDate: now },
          });
        } else {
          await tx.user.updateMany({
            where: { id: session.user.id, lastReadDate: { lt: yesterday } },
            data: { readingStreak: 1, lastReadDate: now },
          });
          await tx.user.updateMany({
            where: { id: session.user.id, lastReadDate: { gte: yesterday, lt: today } },
            data: { readingStreak: { increment: 1 }, lastReadDate: now },
          });
        }
        await tx.user.updateMany({
          where: { id: session.user.id, lastReadDate: { gte: today } },
          data: { lastReadDate: now },
        });

        // Calculate pages read delta
        const pagesReadDelta = txCurrentProgress
          ? Math.max(0, body.lastPage - txCurrentProgress.lastPage)
          : body.lastPage + 1;

        if (pagesReadDelta > 0 || validatedTimeDelta > 0) {
          const thirtyMinutesAgo = new Date(Date.now() - 30 * 60 * 1000);

          // Find if there is a recent session for this user and comic
          const recentSession = await tx.readingSession.findFirst({
            where: {
              userId: session.user.id,
              comicId,
              createdAt: { gte: thirtyMinutesAgo },
            },
            orderBy: { createdAt: 'desc' },
          });

          if (recentSession) {
            await tx.readingSession.update({
              where: { id: recentSession.id },
              data: {
                pagesRead: { increment: pagesReadDelta },
                durationSeconds: { increment: validatedTimeDelta },
              },
            });
          } else {
            await tx.readingSession.create({
              data: {
                userId: session.user.id,
                comicId,
                pagesRead: pagesReadDelta,
                durationSeconds: validatedTimeDelta,
                createdAt: now,
              },
            });
          }
        }

        return p;
      });

      // Trigger notifications for completion and streak (cheap, rare — always run)
      const wasCompleted = currentProgress?.readStatus === 'COMPLETED';
      const isNewlyCompleted = !wasCompleted && readStatus === 'COMPLETED';
      const streakExtended = newStreak > user.readingStreak;

      if (isNewlyCompleted) {
        await createNotification({
          userId: session.user.id,
          type: 'SYSTEM_ALERT',
          title: 'Comic Completed!',
          message: `Congratulations! You have finished reading "${comic.title}".`,
          link: '/library',
        });
      }

      if (streakExtended) {
        await createNotification({
          userId: session.user.id,
          type: 'SYSTEM_ALERT',
          title: 'Reading Streak Extended!',
          message: `You extended your daily reading streak to ${newStreak} days! 🔥`,
          link: '/library',
        });
      }

      // Heavy work — badge evaluation (several queries) and library cache
      // invalidation — runs on every save otherwise (every page turn).
      // Throttle to once per 5 minutes per user; milestone events (status
      // change, completion, streak extension) always run it immediately so
      // badges and library status never visibly lag.
      const readStatusChanged = currentProgress
        ? currentProgress.readStatus !== readStatus
        : true;
      const forceHeavyWork = readStatusChanged || isNewlyCompleted || streakExtended;

      const heavyWorkKey = `comet:u:${session.user.id}:progress:heavy`;
      const heavyWorkRecentlyRan = await getCache(heavyWorkKey);

      if (forceHeavyWork || !heavyWorkRecentlyRan) {
        await setCache(heavyWorkKey, '1', 300);

        // Invalidate library cache for this user since reading progress changed
        await invalidateCache(`comet:u:${session.user.id}:library`, true);

        // Gamification Evaluation
        const newlyEarnedBadges: { id: string; name: string; description: string }[] = [];
        try {
          const newBadgeIds = await evaluateBadges(session.user.id);
          if (newBadgeIds.length > 0) {
            // Trigger notifications for new badges
            for (const badgeId of newBadgeIds) {
              const badge = BADGES.find((b) => b.id === badgeId);
              if (badge) {
                newlyEarnedBadges.push(badge);
                await createNotification({
                  userId: session.user.id,
                  type: 'SYSTEM_ALERT',
                  title: 'Badge Unlocked! 🏆',
                  message: `You earned the "${badge.name}" badge: ${badge.description}`,
                  link: '/settings',
                });
              }
            }
          }
        } catch (err: unknown) {
          logger.error(
            `[API PUT /comics/${comicId}/progress] Gamification evaluation error`,
            {},
            err as Error,
          );
        }

        return NextResponse.json({ ...progress, newlyEarnedBadges }, { status: 200 });
      }

      return NextResponse.json({ ...progress, newlyEarnedBadges: [] }, { status: 200 });
    } catch (err: unknown) {
      logger.error(`[API PUT /comics/${comicId}/progress] ERROR`, {}, err as Error);
      return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
  },
);

/**
 * DELETE /api/comics/[id]/progress — Resets reading progress for a comic
 */
export const DELETE = withAuth(
  async (req: Request, { params }: { params: Promise<{ id: string }> }, session) => {
    const { id: comicId } = await params;

    try {
      // Verify ownership
      const comic = await db.comic.findUnique({
        where: { id: comicId },
      });

      if (!comic) {
        return NextResponse.json({ error: 'Comic not found' }, { status: 404 });
      }

      if (comic.userId !== session.user.id) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }

      // Delete the progress and reset lastReadAt
      await db.$transaction([
        db.readingProgress.delete({
          where: { comicId },
        }),
        db.comic.update({
          where: { id: comicId },
          data: { lastReadAt: null },
        }),
      ]);

      return NextResponse.json({ success: true }, { status: 200 });
    } catch (err: unknown) {
      if (err instanceof Error && err.message.includes('Record to delete does not exist')) {
        return NextResponse.json({ success: true }, { status: 200 });
      }
      logger.error(`[API DELETE /comics/${comicId}/progress] ERROR`, {}, err as Error);
      return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
  },
);
