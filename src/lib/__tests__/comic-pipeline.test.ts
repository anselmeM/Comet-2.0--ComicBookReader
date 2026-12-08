/**
 * @vitest-environment jsdom
 *
 * runComicPipeline — the restore path must not re-upload a file it just
 * downloaded, and must keep the metadata it PATCHes consistent with the
 * import path.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/comic-validation', () => ({
  validateComicArchive: vi.fn().mockResolvedValue(undefined),
}));
vi.mock('@/lib/hash', () => ({
  computeFileHash: vi.fn().mockResolvedValue('filehash-1'),
}));
vi.mock('@/lib/thumbnail', () => ({
  extractCoverUrl: vi.fn().mockResolvedValue('data:image/jpeg;base64,cover'),
}));
vi.mock('@/lib/comic-worker-client', () => ({
  executeParserWorker: vi.fn().mockResolvedValue([
    { blob: new Blob(['page-1']), width: 100, height: 150 },
    { blob: new Blob(['page-2']), width: 100, height: 150 },
  ]),
}));

const { idbMocks } = vi.hoisted(() => ({
  idbMocks: {
    setCachedComic: vi.fn(),
    getCachedComic: vi.fn(),
    evictCachedComic: vi.fn(),
  },
}));

vi.mock('@/lib/idb', () => idbMocks);
vi.mock('@/lib/lru', () => ({ runLRUEviction: vi.fn() }));

import { runComicPipeline } from '@/lib/comic-pipeline';

const FILE = new File([new Uint8Array([1, 2, 3])], 'Comic.cbz', {
  type: 'application/vnd.comicbook+zip',
});

describe('runComicPipeline', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.clearAllMocks();
    fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);
    idbMocks.getCachedComic.mockResolvedValue({
      comicId: 'filehash-1',
      title: 'Comic',
      pages: [],
      coverUrl: '',
      cachedAt: 0,
      sizeBytes: 0,
      lastAccessedAt: 0,
    });
  });

  it('restores without re-uploading the file or POSTing to the library', async () => {
    const uploadToCloud = vi.fn();

    const comicId = await runComicPipeline(FILE, {
      userId: 'user-1',
      userPlan: 'PREMIUM',
      skipServerPOST: true,
      existingComicId: 'comic-1',
      skipCloudUpload: true,
      onProgress: vi.fn(),
      uploadToCloud,
    });

    expect(comicId).toBe('comic-1');
    expect(uploadToCloud).not.toHaveBeenCalled();

    // Only the metadata PATCH runs; the library POST is skipped.
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/comics/comic-1');
    expect(init.method).toBe('PATCH');

    // sizeBytes is the extracted pages total (6 + 6), matching the import
    // path's semantics rather than the compressed archive size.
    expect(JSON.parse(init.body as string)).toEqual({
      coverUrl: 'data:image/jpeg;base64,cover',
      pageCount: 2,
      sizeBytes: 12,
    });

    // The cache is written under the hash, then re-keyed to the server id.
    expect(idbMocks.setCachedComic).toHaveBeenCalledTimes(2);
    expect(idbMocks.setCachedComic).toHaveBeenLastCalledWith(
      expect.objectContaining({ comicId: 'comic-1' }),
      'user-1',
    );
    expect(idbMocks.evictCachedComic).toHaveBeenCalledWith('filehash-1', 'user-1');
  });

  it('uploads to the cloud after a normal import', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ id: 'server-1', newlyEarnedBadges: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    const uploadToCloud = vi.fn().mockResolvedValue(undefined);

    const comicId = await runComicPipeline(FILE, {
      userId: 'user-1',
      userPlan: 'PREMIUM',
      onProgress: vi.fn(),
      uploadToCloud,
    });

    expect(comicId).toBe('server-1');
    expect(uploadToCloud).toHaveBeenCalledWith('server-1', FILE);
  });

  it('does not upload for free plans', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ id: 'server-1', newlyEarnedBadges: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    const uploadToCloud = vi.fn();

    await runComicPipeline(FILE, {
      userId: 'user-1',
      userPlan: 'FREE',
      onProgress: vi.fn(),
      uploadToCloud,
    });

    expect(uploadToCloud).not.toHaveBeenCalled();
  });
});
