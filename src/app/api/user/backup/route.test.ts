import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeSession, jsonRequest } from '@/test/api-helpers';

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

import { POST } from './route';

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
});
