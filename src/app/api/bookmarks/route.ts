import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-middleware';
import { db } from '@/lib/db';
import { logger } from '@/lib/logger';
import { parseJsonBody, badRequest } from '@/lib/api-validation';
import { BookmarkCreateSchema, BookmarkUpdateSchema } from '@/types/schemas';

/**
 * GET /api/bookmarks?comicId=... — Returns all bookmarks for a specific comic.
 */
export const GET = withAuth(async (req: NextRequest, context, session) => {
  try {
    const { searchParams } = new URL(req.url);
    const comicId = searchParams.get('comicId');

    if (!comicId) {
      return NextResponse.json({ error: 'Comic ID is required' }, { status: 400 });
    }

    // Verify comic ownership
    const comic = await db.comic.findUnique({
      where: {
        id: comicId,
        userId: session.user.id,
      },
    });

    if (!comic) {
      return NextResponse.json({ error: 'Comic not found or access denied' }, { status: 404 });
    }

    const bookmarks = await db.bookmark.findMany({
      where: {
        userId: session.user.id,
        comicId,
      },
      orderBy: {
        pageNumber: 'asc',
      },
    });

    return NextResponse.json({ bookmarks });
  } catch (error) {
    logger.error('[API] Bookmark GET error', {}, error as Error);
    return NextResponse.json({ error: 'Failed to fetch bookmarks' }, { status: 500 });
  }
});

/**
 * POST /api/bookmarks — Creates or updates a bookmark for a specific page.
 */
export const POST = withAuth(async (req: NextRequest, context, session) => {
  try {
    const parsed = await parseJsonBody(BookmarkCreateSchema, req);
    if (!parsed.ok) return badRequest(parsed.error);
    const { comicId, pageNumber, label } = parsed.data;

    // Verify comic ownership
    const comic = await db.comic.findUnique({
      where: {
        id: comicId,
        userId: session.user.id,
      },
    });

    if (!comic) {
      return NextResponse.json({ error: 'Comic not found or access denied' }, { status: 404 });
    }

    // Create or update bookmark
    const bookmark = await db.bookmark.upsert({
      where: {
        userId_comicId_pageNumber: {
          userId: session.user.id,
          comicId,
          pageNumber,
        },
      },
      update: {
        label: label || null,
      },
      create: {
        userId: session.user.id,
        comicId,
        pageNumber,
        label: label || null,
      },
    });

    return NextResponse.json({ bookmark });
  } catch (error) {
    logger.error('[API] Bookmark POST error', {}, error as Error);
    return NextResponse.json({ error: 'Failed to create bookmark' }, { status: 500 });
  }
});

/**
 * PUT /api/bookmarks — Updates a bookmark label by ID.
 */
export const PUT = withAuth(async (req: NextRequest, context, session) => {
  try {
    const parsed = await parseJsonBody(BookmarkUpdateSchema, req);
    if (!parsed.ok) return badRequest(parsed.error);
    const { id, label } = parsed.data;

    // updateMany so an unknown/foreign id is a 404 rather than a P2025 → 500.
    const result = await db.bookmark.updateMany({
      where: { id, userId: session.user.id },
      data: { label: label ?? null },
    });

    if (result.count === 0) {
      return NextResponse.json({ error: 'Bookmark not found' }, { status: 404 });
    }

    const bookmark = await db.bookmark.findFirst({ where: { id, userId: session.user.id } });

    return NextResponse.json({ bookmark });
  } catch (error) {
    logger.error('[API] Bookmark PUT error', {}, error as Error);
    return NextResponse.json({ error: 'Failed to update bookmark' }, { status: 500 });
  }
});

/**
 * DELETE /api/bookmarks?id=... — Deletes a bookmark by ID.
 */
export const DELETE = withAuth(async (req: NextRequest, context, session) => {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: 'Bookmark ID is required' }, { status: 400 });
    }

    const result = await db.bookmark.deleteMany({
      where: {
        id,
        userId: session.user.id,
      },
    });

    if (result.count === 0) {
      return NextResponse.json({ error: 'Bookmark not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    logger.error('[API] Bookmark DELETE error', {}, error as Error);
    return NextResponse.json({ error: 'Failed to delete bookmark' }, { status: 500 });
  }
});
