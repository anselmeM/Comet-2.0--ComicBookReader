import { beforeEach, describe, expect, it, vi } from 'vitest';
import { asRoute, fakeSession, getRequest, jsonRequest } from '@/test/api-helpers';

vi.mock('@/lib/api-middleware', () => ({ withAuth: (fn: unknown) => fn }));

const { mockDb } = vi.hoisted(() => ({ mockDb: {} as any }));

vi.mock('@/lib/db', async () => {
  const { createMockDb } = await import('@/test/api-helpers');
  const db = createMockDb();
  Object.assign(db, {
    $executeRaw: vi.fn(),
  });
  Object.assign(mockDb, db);
  return { db };
});

vi.mock('@/lib/logger', () => ({
  logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() },
}));

import * as routeModule from './route';
const { GET, POST } = asRoute(routeModule);

describe('GET /api/user/backup', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('exports settings, progress, and bookmarks with defaults for a missing user', async () => {
    const lastReadAt = new Date('2026-01-02T03:04:05.000Z');
    mockDb.user.findUnique.mockResolvedValue(null);
    mockDb.comic.findMany.mockResolvedValue([
      {
        filehash: 'a'.repeat(64),
        title: 'Comic',
        series: 'Series',
        issue: 1,
        year: 2020,
        isFavorite: true,
        rating: 4,
        tags: 'favorite',
        metadata: null,
        progress: {
          lastPage: 3,
          totalPages: 20,
          zoomLevel: 1.5,
          readStatus: 'READING',
          totalTimeSpent: 120,
          lastReadAt,
        },
        bookmarks: [{ pageNumber: 3, label: 'Resume', note: 'Start here' }],
      },
    ]);

    const response = await GET(getRequest('http://test/api/user/backup'), undefined, fakeSession);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.settings).toEqual({ defaultReadingMode: 'single-page', theme: 'dark' });
    expect(body.streaks).toEqual({ readingStreak: 0, lastReadDate: null });
    expect(body.comicsData[0]).toMatchObject({
      filehash: 'a'.repeat(64),
      progress: { lastPage: 3, lastReadAt: lastReadAt.toISOString() },
      bookmarks: [{ pageNumber: 3, label: 'Resume', note: 'Start here' }],
    });
  });

  it('returns an explicit error when the export query fails', async () => {
    mockDb.comic.findMany.mockRejectedValueOnce(new Error('database unavailable'));

    const response = await GET(getRequest('http://test/api/user/backup'), undefined, fakeSession);

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({ error: 'Failed to export backup data' });
  });
});

describe('POST /api/user/backup', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockDb.comic.findUnique.mockResolvedValue({ id: 'comic-1' });
  });

  it('restores bookmarks idempotently and leaves absent metadata unchanged', async () => {
    const res = await POST(
      jsonRequest('http://test/api/user/backup', {
        comicsData: [
          {
            filehash: 'a'.repeat(64),
            bookmarks: [{ pageNumber: 1 }, { pageNumber: 2 }, { pageNumber: 2 }],
          },
        ],
      }),
      undefined,
      fakeSession,
    );

    expect(res.status).toBe(200);
    expect(mockDb.comic.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ metadata: undefined }),
      }),
    );
    expect(mockDb.$executeRaw).toHaveBeenCalledTimes(1);
    expect(mockDb.$executeRaw.mock.calls[0][0].sql).toContain(
      'ON CONFLICT ("userId", "comicId", "pageNumber") DO NOTHING',
    );
  });

  it('rejects invalid backup data before opening a transaction', async () => {
    const response = await POST(
      jsonRequest('http://test/api/user/backup', { comicsData: [{ filehash: 'invalid' }] }),
      undefined,
      fakeSession,
    );

    expect(response.status).toBe(400);
    expect(mockDb.$transaction).not.toHaveBeenCalled();
  });

  it('restores user settings, streaks, and reading progress', async () => {
    const lastReadDate = '2026-01-02T03:04:05.000Z';

    const response = await POST(
      jsonRequest('http://test/api/user/backup', {
        settings: { defaultReadingMode: 'dual-spread', theme: 'sepia' },
        streaks: { readingStreak: 7, lastReadDate },
        comicsData: [
          {
            filehash: 'a'.repeat(64),
            progress: { lastPage: 3, totalPages: 20 },
          },
        ],
      }),
      undefined,
      fakeSession,
    );

    expect(response.status).toBe(200);
    expect(mockDb.user.update).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      data: {
        defaultReadingMode: 'dual-spread',
        theme: 'sepia',
        readingStreak: 7,
        lastReadDate: new Date(lastReadDate),
      },
    });
    expect(mockDb.readingProgress.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId_comicId: { userId: 'user-1', comicId: 'comic-1' } },
        create: expect.objectContaining({
          lastPage: 3,
          totalPages: 20,
          zoomLevel: 1,
          readStatus: 'UNREAD',
        }),
      }),
    );
  });

  it('returns an explicit error when the restore transaction fails', async () => {
    mockDb.$transaction.mockRejectedValueOnce(new Error('database unavailable'));

    const response = await POST(
      jsonRequest('http://test/api/user/backup', { settings: { theme: 'light' } }),
      undefined,
      fakeSession,
    );

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({ error: 'Failed to import backup data' });
  });
});
