import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const { getCachedComic, setCachedComic, executeParserWorker, extractCoverUrl } = vi.hoisted(() => ({
  getCachedComic: vi.fn(),
  setCachedComic: vi.fn(),
  executeParserWorker: vi.fn(),
  extractCoverUrl: vi.fn(),
}));

vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: { user: { id: 'user-1' } } }),
}));

vi.mock('@/lib/idb', () => ({ getCachedComic, setCachedComic }));

vi.mock('@/lib/comic-worker-client', () => ({ executeParserWorker }));

vi.mock('@/lib/thumbnail', () => ({ extractCoverUrl }));

vi.mock('../useAuthCallback', () => ({
  useAuthCallback: () => ({ handleAuthError: vi.fn() }),
}));

import { useComicPages } from '../useComicPages';

const PAGES = [{ blob: new Blob(['page']), width: 100, height: 150 }];

const okJson = (body: unknown) => ({ ok: true, json: async () => body });

describe('useComicPages', { timeout: 15_000 }, () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  let queryClient: QueryClient;
  let originalOnLine: PropertyDescriptor | undefined;

  function wrapper({ children }: { children: React.ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  }

  /** URL-based fetch mock: robust against query start order and double fetches. */
  function mockStorage(overrides: { downloadFails?: boolean } = {}) {
    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.startsWith('/api/comics/')) return okJson({ title: 'Saga' });
      if (url.startsWith('/api/storage/download')) {
        return overrides.downloadFails
          ? { ok: false, json: async () => ({ error: 'Not synced in cloud' }) }
          : okJson({ url: 'https://storage/object' });
      }
      if (url === 'https://storage/object') {
        return { ok: true, blob: async () => new Blob(['archive']) };
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });
  }

  beforeEach(() => {
    vi.clearAllMocks();
    queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    fetchMock = vi.fn().mockResolvedValue(okJson({ title: 'Comic' }));
    vi.stubGlobal('fetch', fetchMock);
    executeParserWorker.mockResolvedValue(PAGES);
    extractCoverUrl.mockResolvedValue('data:image/jpeg;base64,cover');
    originalOnLine = Object.getOwnPropertyDescriptor(window.navigator, 'onLine');
  });

  afterEach(() => {
    if (originalOnLine) {
      Object.defineProperty(window.navigator, 'onLine', originalOnLine);
    }
    vi.unstubAllGlobals();
  });

  it('returns the locally cached comic without downloading it again', async () => {
    const cached = {
      comicId: 'comic-1',
      title: 'Cached',
      pages: PAGES,
      coverUrl: '',
      cachedAt: 0,
      sizeBytes: 4,
      lastAccessedAt: 0,
    };
    getCachedComic.mockResolvedValueOnce(cached);

    const { result } = renderHook(() => useComicPages('comic-1'), { wrapper });

    await waitFor(() => expect(result.current.comic).toEqual(cached));
    expect(fetchMock).not.toHaveBeenCalledWith(
      expect.stringContaining('/api/storage/download'),
      expect.anything(),
    );
  });

  it('auto-restores a cloud comic and caches it under the server id', async () => {
    getCachedComic.mockResolvedValueOnce(undefined);
    mockStorage();

    const { result } = renderHook(() => useComicPages('comic-1'), { wrapper });

    await waitFor(() => expect(result.current.comic?.comicId).toBe('comic-1'));

    expect(setCachedComic).toHaveBeenCalledWith(
      expect.objectContaining({
        comicId: 'comic-1',
        title: 'Saga',
        pages: PAGES,
        coverUrl: 'data:image/jpeg;base64,cover',
      }),
      'user-1',
    );
    expect(result.current.error).toBeNull();
  });

  it('surfaces the cloud failure instead of only asking for a re-import', async () => {
    getCachedComic.mockResolvedValueOnce(undefined);
    mockStorage({ downloadFails: true });

    const { result } = renderHook(() => useComicPages('comic-1'), { wrapper });

    await waitFor(() => expect(result.current.error).not.toBeNull());
    expect(result.current.error?.message).toContain('cloud restore failed');
    expect(result.current.error?.message).toContain('Not synced in cloud');
    expect(setCachedComic).not.toHaveBeenCalled();
  });

  it('reports the offline error without attempting a download', async () => {
    getCachedComic.mockResolvedValueOnce(undefined);
    Object.defineProperty(window.navigator, 'onLine', { configurable: true, get: () => false });

    const { result } = renderHook(() => useComicPages('comic-1'), { wrapper });

    await waitFor(() => expect(result.current.error).not.toBeNull());
    expect(result.current.error?.message).toBe(
      'Comic not found in local storage. Please re-import the comic file.',
    );
    expect(fetchMock).not.toHaveBeenCalledWith(
      expect.stringContaining('/api/storage/download'),
      expect.anything(),
    );
  });
});
