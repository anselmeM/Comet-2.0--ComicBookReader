import { NextResponse } from 'next/server';
import { validateSession } from '@/lib/auth-utils';
import { db } from '@/lib/db';
import { s3, BUCKET_NAME, verifyStorageConfig, headObjectSize } from '@/lib/storage';
import { buildComicStorageKey, isAllowedUploadContentType } from '@/lib/storage-keys';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { logger } from '@/lib/logger';
import { COMIC_CONFIG } from '@/lib/constants';

/**
 * POST /api/storage/upload — Generates a pre-signed URL for comic upload.
 * Available to all authenticated users so their comics persist across devices.
 */
export async function POST(req: Request) {
  let comicId: string | undefined;
  try {
    const { session, errorResponse } = await validateSession();
    if (errorResponse) return errorResponse;

    const body = await req.json();
    comicId = body.comicId;
    const { contentType, fileName, fileSize } = body;

    if (!comicId || !contentType || !fileSize) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    if (typeof fileSize !== 'number' || fileSize <= 0) {
      return NextResponse.json({ error: 'Invalid file size' }, { status: 400 });
    }

    if (fileSize > COMIC_CONFIG.MAX_UPLOAD_SIZE_BYTES) {
      return NextResponse.json({ error: 'File too large' }, { status: 413 });
    }

    if (!isAllowedUploadContentType(contentType)) {
      return NextResponse.json({ error: 'Unsupported content type' }, { status: 415 });
    }

    // 2. Verify comic ownership
    const comic = await db.comic.findFirst({
      where: { id: comicId, userId: session.user.id },
    });

    if (!comic) {
      return NextResponse.json({ error: 'Comic not found' }, { status: 404 });
    }

    // 3. Generate storage key: user-id/comic-id/filename (sanitized)
    const key = buildComicStorageKey(session.user.id, comicId, fileName);

    // 4. Generate PUT URL (with local mock fallback if S3 is not configured in dev)
    let url = '';
    const isDev = process.env.NODE_ENV === 'development';
    const isS3Configured = verifyStorageConfig(false);

    if (isDev && !isS3Configured) {
      url = `http://localhost:3101/api/storage/mock-s3?key=${encodeURIComponent(key)}`;
    } else if (!isS3Configured) {
      return NextResponse.json(
        { error: 'Cloud Sync is not configured for this environment' },
        { status: 503 },
      );
    } else {
      const command = new PutObjectCommand({
        Bucket: BUCKET_NAME,
        Key: key,
        ContentType: contentType,
        // Signing the exact length makes the size cap enforceable: the storage
        // backend rejects a body whose length differs from this value.
        ContentLength: fileSize,
        ACL: 'private',
      });
      url = await getSignedUrl(s3, command, { expiresIn: 3600 });
    }

    // 5. Update comic status to PENDING
    await db.comic.update({
      where: { id: comicId },
      data: {
        storageKey: key,
        syncStatus: 'PENDING',
      },
    });

    return NextResponse.json({ url, key });
  } catch (error) {
    logger.error('Storage upload error', { comicId }, error as Error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

/**
 * PATCH /api/storage/upload — Marks an upload as completed.
 */
export async function PATCH(req: Request) {
  let comicId: string | undefined;
  try {
    const { session, errorResponse } = await validateSession();
    if (errorResponse) return errorResponse;

    const body = await req.json();
    comicId = body.comicId;
    const { status } = body;

    if (!comicId || !status) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    if (status !== 'SYNCED' && status !== 'ERROR') {
      return NextResponse.json({ error: 'Invalid status' }, { status: 400 });
    }

    const comic = await db.comic.findFirst({
      where: { id: comicId, userId: session.user.id },
      select: { storageKey: true },
    });

    if (!comic) {
      return NextResponse.json({ error: 'Comic not found' }, { status: 404 });
    }

    if (status === 'SYNCED') {
      if (!comic.storageKey) {
        return NextResponse.json({ error: 'No upload key recorded' }, { status: 409 });
      }

      // Don't trust the client's word that the upload finished. When storage is
      // configured, confirm the object exists before advertising it as synced.
      if (verifyStorageConfig(false)) {
        try {
          await headObjectSize(comic.storageKey);
        } catch (storageError) {
          logger.warn(
            '[Storage] Upload verification failed',
            {
              comicId,
              storageKey: comic.storageKey,
            },
            storageError instanceof Error ? storageError : undefined,
          );
          return NextResponse.json(
            { error: 'Uploaded object not found in storage' },
            { status: 409 },
          );
        }
      }
    }

    await db.comic.updateMany({
      where: { id: comicId, userId: session.user.id },
      data: { syncStatus: status },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    logger.error('Storage upload patch error', { comicId }, error as Error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
