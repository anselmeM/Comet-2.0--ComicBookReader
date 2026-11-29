import { NextResponse } from 'next/server';
import { getErrorMessage } from '@/lib/errors';
import fs from 'fs';
import path from 'path';
import { logger } from '@/lib/logger';
import { validateSession } from '@/lib/auth-utils';
import { resolveMockStoragePath, safeDownloadFileName } from '@/lib/mock-storage';

const MOCK_S3_DIR = path.join(process.cwd(), 'prisma', 'mock-s3');

// Mock storage is a development-only facility. In production the filesystem is
// ephemeral and unauthenticated writes would be an abuse vector, so disable it.
function productionGuard(): NextResponse | null {
  if (process.env.NODE_ENV === 'production') {
    return NextResponse.json(
      { error: 'Mock storage is only available in development' },
      { status: 404 },
    );
  }
  return null;
}

/** Mock storage is a dev convenience, not a public bucket — require a session. */
async function authGuard(): Promise<NextResponse | null> {
  const { errorResponse } = await validateSession();
  return errorResponse;
}

// Helper to ensure mock directory exists
function ensureMockDir() {
  if (!fs.existsSync(MOCK_S3_DIR)) {
    fs.mkdirSync(MOCK_S3_DIR, { recursive: true });
  }
}

// GET - Download file from mock storage
export async function GET(req: Request) {
  try {
    const blocked = productionGuard();
    if (blocked) return blocked;

    const unauthorized = await authGuard();
    if (unauthorized) return unauthorized;
    const { searchParams } = new URL(req.url);
    const key = searchParams.get('key');

    if (!key) {
      return NextResponse.json({ error: 'Key is required' }, { status: 400 });
    }

    ensureMockDir();
    const filePath = resolveMockStoragePath(MOCK_S3_DIR, key);
    if (!filePath) {
      return NextResponse.json({ error: 'Invalid key' }, { status: 400 });
    }

    if (!fs.existsSync(filePath)) {
      return NextResponse.json({ error: 'File not found in mock storage' }, { status: 404 });
    }

    const fileBuffer = fs.readFileSync(filePath);
    return new Response(fileBuffer, {
      headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Disposition': `attachment; filename="${safeDownloadFileName(key)}"`,
      },
    });
  } catch (error) {
    logger.error('[MOCK_S3_GET_ERROR]', {}, error instanceof Error ? error : undefined);
    return NextResponse.json(
      { error: getErrorMessage(error) || 'Failed to download from mock storage' },
      { status: 500 },
    );
  }
}

// PUT - Upload file to mock storage
export async function PUT(req: Request) {
  try {
    const blocked = productionGuard();
    if (blocked) return blocked;

    const unauthorized = await authGuard();
    if (unauthorized) return unauthorized;
    const { searchParams } = new URL(req.url);
    const key = searchParams.get('key');

    if (!key) {
      return NextResponse.json({ error: 'Key is required' }, { status: 400 });
    }

    ensureMockDir();
    const filePath = resolveMockStoragePath(MOCK_S3_DIR, key);
    if (!filePath) {
      return NextResponse.json({ error: 'Invalid key' }, { status: 400 });
    }

    const arrayBuffer = await req.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    // Save to local mock directory
    fs.writeFileSync(filePath, buffer);
    logger.info(`[Mock S3] Saved ${buffer.length} bytes to ${filePath}`);

    return NextResponse.json({ success: true });
  } catch (error) {
    logger.error('[MOCK_S3_PUT_ERROR]', {}, error instanceof Error ? error : undefined);
    return NextResponse.json(
      { error: getErrorMessage(error) || 'Failed to upload to mock storage' },
      { status: 500 },
    );
  }
}

// DELETE - Remove file from mock storage
export async function DELETE(req: Request) {
  try {
    const blocked = productionGuard();
    if (blocked) return blocked;

    const unauthorized = await authGuard();
    if (unauthorized) return unauthorized;
    const { searchParams } = new URL(req.url);
    const key = searchParams.get('key');

    if (!key) {
      return NextResponse.json({ error: 'Key is required' }, { status: 400 });
    }

    ensureMockDir();
    const filePath = resolveMockStoragePath(MOCK_S3_DIR, key);
    if (!filePath) {
      return NextResponse.json({ error: 'Invalid key' }, { status: 400 });
    }

    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
      logger.info(`[Mock S3] Deleted ${filePath}`);
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    logger.error('[MOCK_S3_DELETE_ERROR]', {}, error instanceof Error ? error : undefined);
    return NextResponse.json(
      { error: getErrorMessage(error) || 'Failed to delete from mock storage' },
      { status: 500 },
    );
  }
}
