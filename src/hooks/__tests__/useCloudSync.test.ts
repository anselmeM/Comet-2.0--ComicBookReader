import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';

const { notify, getCachedComic } = vi.hoisted(() => ({
  notify: vi.fn(),
  getCachedComic: vi.fn(),
}));

vi.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}));

vi.mock('@/components/atoms/Toast', () => ({
  useNotification: () => ({ triggerNotification: notify }),
}));

vi.mock('@/lib/idb', () => ({ getCachedComic }));

vi.mock('jszip', () => ({
  default: class {
    file() {}
    async generateAsync() {
      return new Blob(['zipped']);
    }
  },
}));

import { useCloudSync } from '../useCloudSync';

const okJson = (body: unknown) => ({ ok: true, json: async () => body });

describe('useCloudSync', { timeout: 15_000 }, () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.clearAllMocks();
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });

  describe('downloadFromCloud', () => {
    it('throws with the server error when the download URL request fails', async () => {
      fetchMock.mockResolvedValueOnce({
        ok: false,
        json: async () => ({ error: 'Comic not found or not synced to cloud' }),
      });

      const { result } = renderHook(() => useCloudSync());

      await act(async () => {
        await expect(result.current.downloadFromCloud('comic-1', 'Title')).rejects.toThrow(
          'Comic not found or not synced to cloud',
        );
      });
    });

    it('throws when the file fetch fails', async () => {
      fetchMock
        .mockResolvedValueOnce(okJson({ url: 'https://storage/object' }))
        .mockResolvedValueOnce({ ok: false });

      const { result } = renderHook(() => useCloudSync());

      await act(async () => {
        await expect(result.current.downloadFromCloud('comic-1', 'Title')).rejects.toThrow(
          'Failed to download comic from cloud',
        );
      });
    });

    it('names a RAR object .cbr via magic bytes when the title has no extension', async () => {
      const blob = new Blob([new Uint8Array([0x52, 0x61, 0x72, 0x21, 0x00])]);
      fetchMock
        .mockResolvedValueOnce(okJson({ url: 'https://storage/object' }))
        .mockResolvedValueOnce({ ok: true, blob: async () => blob });

      const { result } = renderHook(() => useCloudSync());

      let file!: File;
      await act(async () => {
        file = await result.current.downloadFromCloud('comic-1', 'My Comic');
      });

      expect(file.name).toBe('My Comic.cbr');
    });

    it('keeps an existing valid extension and defaults unknown bytes to .cbz', async () => {
      fetchMock
        .mockResolvedValueOnce(okJson({ url: 'https://storage/object' }))
        .mockResolvedValueOnce({ ok: true, blob: async () => new Blob(['x']) });

      const { result } = renderHook(() => useCloudSync());

      let file!: File;
      await act(async () => {
        file = await result.current.downloadFromCloud('comic-1', 'My Comic.cbz');
      });

      expect(file.name).toBe('My Comic.cbz');
    });
  });

  describe('uploadToCloud', () => {
    it('uploads every part, completes the multipart upload and notifies', async () => {
      fetchMock
        .mockResolvedValueOnce(
          okJson({ uploadId: 'up-1', partUrls: ['https://put/1'], partSize: 10 }),
        )
        .mockResolvedValueOnce({ ok: true, headers: new Headers({ ETag: '"e1"' }) })
        .mockResolvedValueOnce(okJson({ success: true }));

      const { result } = renderHook(() => useCloudSync());
      const file = new File([new Uint8Array([1, 2, 3])], 'comic.cbz');

      await act(async () => {
        await result.current.uploadToCloud('comic-1', file);
      });

      expect(fetchMock).toHaveBeenNthCalledWith(
        1,
        '/api/storage/multipart/init',
        expect.objectContaining({ method: 'POST' }),
      );
      expect(fetchMock).toHaveBeenNthCalledWith(
        3,
        '/api/storage/multipart/complete',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({
            comicId: 'comic-1',
            uploadId: 'up-1',
            parts: [{ PartNumber: 1, ETag: '"e1"' }],
          }),
        }),
      );
      expect(notify).toHaveBeenCalledWith('Comic synced to cloud', 'success');
    });

    it('marks the comic as ERROR when the upload cannot be initialized', async () => {
      fetchMock
        .mockResolvedValueOnce({ ok: false, json: async () => ({ error: 'No storage' }) })
        .mockResolvedValueOnce(okJson({ success: true }));

      const { result } = renderHook(() => useCloudSync());
      const file = new File([new Uint8Array([1])], 'comic.cbz');

      await act(async () => {
        await result.current.uploadToCloud('comic-1', file);
      });

      expect(notify).toHaveBeenCalledWith('Cloud sync failed: No storage', 'error');
      expect(fetchMock).toHaveBeenLastCalledWith(
        '/api/storage/upload',
        expect.objectContaining({
          method: 'PATCH',
          body: JSON.stringify({ comicId: 'comic-1', status: 'ERROR' }),
        }),
      );
    });

    it('retries a failing part, then aborts and marks the comic as ERROR', async () => {
      vi.useFakeTimers();
      try {
        fetchMock
          .mockResolvedValueOnce(
            okJson({ uploadId: 'up-1', partUrls: ['https://put/1'], partSize: 10 }),
          )
          .mockResolvedValue({ ok: false, status: 500 });

        const { result } = renderHook(() => useCloudSync());
        const file = new File([new Uint8Array([1])], 'comic.cbz');

        await act(async () => {
          let settled = false;
          const upload = result.current
            .uploadToCloud('comic-1', file)
            .finally(() => (settled = true));

          // Advance in bounded steps so each retry's backoff timer is scheduled
          // before the next advance fires it (40s covers the 1+2+4+8s backoff).
          for (let i = 0; i < 40 && !settled; i++) {
            await vi.advanceTimersByTimeAsync(1000);
          }

          // Never await an unsettled promise under fake timers: that would also
          // freeze Vitest's own timeout and hang the whole suite.
          expect(settled).toBe(true);
          await upload;
        });

        expect(fetchMock).toHaveBeenCalledWith(
          '/api/storage/multipart/abort',
          expect.objectContaining({ method: 'POST' }),
        );
        expect(notify).toHaveBeenCalledWith(expect.stringContaining('Cloud sync failed'), 'error');
        expect(fetchMock).toHaveBeenLastCalledWith(
          '/api/storage/upload',
          expect.objectContaining({
            method: 'PATCH',
            body: JSON.stringify({ comicId: 'comic-1', status: 'ERROR' }),
          }),
        );
      } finally {
        vi.useRealTimers();
      }
    });
  });

  describe('syncLocalComicToCloud', () => {
    it('reports an error when the comic is not in the local cache', async () => {
      getCachedComic.mockResolvedValueOnce(undefined);

      const { result } = renderHook(() => useCloudSync());

      await act(async () => {
        await result.current.syncLocalComicToCloud('comic-1', 'user-1');
      });

      expect(notify).toHaveBeenCalledWith(
        'Failed to sync to cloud: Comic pages not found in local cache',
        'error',
      );
    });

    it('zips cached pages and uploads them', async () => {
      getCachedComic.mockResolvedValueOnce({
        comicId: 'comic-1',
        title: 'My Comic',
        pages: [{ blob: new Blob(['page']), width: 10, height: 10 }],
      });
      fetchMock
        .mockResolvedValueOnce(
          okJson({ uploadId: 'up-1', partUrls: ['https://put/1'], partSize: 10 }),
        )
        .mockResolvedValueOnce({ ok: true, headers: new Headers({ ETag: '"e1"' }) })
        .mockResolvedValueOnce(okJson({ success: true }));

      const { result } = renderHook(() => useCloudSync());

      await act(async () => {
        await result.current.syncLocalComicToCloud('comic-1', 'user-1');
      });

      expect(getCachedComic).toHaveBeenCalledWith('comic-1', 'user-1');
      expect(fetchMock).toHaveBeenNthCalledWith(
        1,
        '/api/storage/multipart/init',
        expect.objectContaining({
          method: 'POST',
          body: expect.stringContaining('"comicId":"comic-1"'),
        }),
      );
      expect(notify).toHaveBeenCalledWith('Comic synced to cloud', 'success');
    });
  });
});
