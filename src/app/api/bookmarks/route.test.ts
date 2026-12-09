import { asRoute } from '@/test/api-helpers';
import { dbMock as db } from '@/test/db-mock';
import { describe, it, expect, vi, beforeEach } from 'vitest';

import * as routeModule from './route';
const { GET, POST } = asRoute(routeModule);

import { auth } from '@/auth';

import { Session } from 'next-auth';

vi.mock('@/auth', () => ({
  auth: vi.fn() as any,
}));

type CometSession = Session & {
  user: { id: string; plan: string; hasCompletedOnboarding: boolean };
};

vi.mock('@/lib/db', () => ({
  db: {
    comic: {
      findUnique: vi.fn(),
    },

    readingProgress: {
      findUnique: vi.fn(),

      create: vi.fn(),
    },

    bookmark: {
      findMany: vi.fn(),

      upsert: vi.fn(),
    },
  },
}));

describe('Bookmarks API Route', () => {
  const mockSession = {
    user: {
      id: 'user-123',

      plan: 'FREE',

      hasCompletedOnboarding: true,
    },

    expires: new Date().toISOString(),
  } as unknown as CometSession;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('GET', () => {
    it('should return 401 if unauthorized', async () => {
      vi.mocked(auth as any).mockResolvedValue(null);

      const req = new Request('http://localhost:3100/api/bookmarks?comicId=comic-123');

      const response = await GET(req);

      expect(response.status).toBe(401);
    });

    it('should return 404 if comic does not belong to user', async () => {
      vi.mocked(auth as any).mockResolvedValue(mockSession);

      vi.mocked(db.comic.findUnique).mockResolvedValue(null); // Not found or different user

      const req = new Request('http://localhost:3100/api/bookmarks?comicId=comic-123');

      const response = await GET(req);

      expect(response.status).toBe(404);

      const data = await response.json();

      expect(data.error).toContain('access denied');
    });

    it('should return bookmarks if comic belongs to user', async () => {
      vi.mocked(auth as any).mockResolvedValue(mockSession);

      vi.mocked(db.comic.findUnique).mockResolvedValue({
        id: 'comic-123',

        userId: 'user-123',
      } as any);

      vi.mocked(db.bookmark.findMany).mockResolvedValue([{ id: 'b-1', pageNumber: 1 }] as any);

      const req = new Request('http://localhost:3100/api/bookmarks?comicId=comic-123');

      const response = await GET(req);

      expect(response.status).toBe(200);

      const data = await response.json();

      expect(data.bookmarks).toHaveLength(1);
    });
  });

  describe('POST', () => {
    it('should return 404 if comic does not belong to user', async () => {
      vi.mocked(auth as any).mockResolvedValue(mockSession);

      vi.mocked(db.comic.findUnique).mockResolvedValue(null); // Not found or different user

      const req = new Request('http://localhost:3100/api/bookmarks', {
        method: 'POST',

        headers: { 'content-type': 'application/json' },

        body: JSON.stringify({ comicId: 'comic-123', pageNumber: 5 }),
      });

      const response = await POST(req);

      expect(response.status).toBe(404);
    });

    it('should upsert bookmark if comic belongs to user', async () => {
      vi.mocked(auth as any).mockResolvedValue(mockSession);

      vi.mocked(db.comic.findUnique).mockResolvedValue({
        id: 'comic-123',

        userId: 'user-123',

        pageCount: 10,
      } as any);

      vi.mocked(db.readingProgress.findUnique).mockResolvedValue({ id: 'p-1' } as any);

      vi.mocked(db.bookmark.upsert).mockResolvedValue({ id: 'b-1' } as any);

      const req = new Request('http://localhost:3100/api/bookmarks', {
        method: 'POST',

        headers: { 'content-type': 'application/json' },

        body: JSON.stringify({ comicId: 'comic-123', pageNumber: 5 }),
      });

      const response = await POST(req);

      expect(response.status).toBe(200);

      expect(db.bookmark.upsert).toHaveBeenCalled();
    });

    it('does not touch ReadingProgress when creating a bookmark', async () => {
      vi.mocked(auth as any).mockResolvedValue(mockSession);

      vi.mocked(db.comic.findUnique).mockResolvedValue({
        id: 'comic-123',

        userId: 'user-123',

        pageCount: 10,
      } as any);

      vi.mocked(db.readingProgress.findUnique).mockResolvedValue(null); // no progress yet

      vi.mocked(db.readingProgress.create).mockResolvedValue({ id: 'p-new' } as any);

      vi.mocked(db.bookmark.upsert).mockResolvedValue({ id: 'b-1' } as any);

      const req = new Request('http://localhost:3100/api/bookmarks', {
        method: 'POST',

        headers: { 'content-type': 'application/json' },

        body: JSON.stringify({ comicId: 'comic-123', pageNumber: 5 }),
      });

      const response = await POST(req);

      expect(response.status).toBe(200);

      expect(db.readingProgress.create).not.toHaveBeenCalled();
    });

    it('rejects a negative pageNumber with 400', async () => {
      vi.mocked(auth as any).mockResolvedValue(mockSession);

      const req = new Request('http://localhost:3100/api/bookmarks', {
        method: 'POST',

        headers: { 'content-type': 'application/json' },

        body: JSON.stringify({ comicId: 'comic-123', pageNumber: -1 }),
      });

      const response = await POST(req);

      expect(response.status).toBe(400);

      expect(db.bookmark.upsert).not.toHaveBeenCalled();
    });
  });
});
