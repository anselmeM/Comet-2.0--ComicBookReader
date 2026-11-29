import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import JSZip from 'jszip';

// Mock JSZip before the worker module is imported.
vi.mock('jszip', () => ({
  default: {
    loadAsync: vi.fn(),
  },
}));

// Captured from the single self.addEventListener('message', …) registration.
let messageHandler: ((event: unknown) => Promise<void>) | null = null;
const mockPostMessage = vi.fn();

/**
 * The worker registers its listener at module scope, and ESM modules are cached
 * across imports. Import it exactly once (after mocking `self`) instead of
 * re-importing per test and inventing a fresh mock, which previously left the
 * handler null so every assertion was skipped behind `if (messageHandler)`.
 */
beforeAll(async () => {
  global.self = {
    addEventListener: vi.fn((event: string, handler: (event: unknown) => Promise<void>) => {
      if (event === 'message') messageHandler = handler;
    }),
    postMessage: mockPostMessage,
  } as unknown as typeof globalThis.self;

  global.createImageBitmap = vi.fn().mockResolvedValue({
    width: 800,
    height: 1200,
    close: vi.fn(),
  }) as unknown as typeof createImageBitmap;

  await import('../comicParser.worker');
});

beforeEach(() => {
  mockPostMessage.mockClear();
  vi.mocked(JSZip.loadAsync).mockReset();
});

describe('comicParser.worker.ts (Web Worker)', () => {
  it('registers a message listener on load', () => {
    expect(messageHandler).toBeTypeOf('function');
  });

  it('parses a CBZ and posts PROGRESS + DONE', async () => {
    const mockBuffer = new ArrayBuffer(8);
    const mockZip = {
      files: {
        'page1.jpg': { dir: false, name: 'page1.jpg', async: async () => new Blob(['data1']) },
        'page2.png': { dir: false, name: 'page2.png', async: async () => new Blob(['data2']) },
        // macOS resource fork junk must be ignored.
        '__MACOSX/._page1.jpg': {
          dir: false,
          name: '__MACOSX/._page1.jpg',
          async: async () => new Blob(['junk']),
        },
      },
    };

    vi.mocked(JSZip.loadAsync).mockResolvedValue(mockZip as never);

    expect(messageHandler).not.toBeNull();
    await messageHandler!({
      data: {
        type: 'PARSE',
        buffer: mockBuffer,
        filename: 'test.cbz',
        comicId: 'test-comic',
      },
    });

    expect(JSZip.loadAsync).toHaveBeenCalledWith(mockBuffer);
    expect(mockPostMessage).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'PROGRESS', comicId: 'test-comic' }),
    );

    const doneCall = mockPostMessage.mock.calls.find(([msg]) => msg.type === 'DONE');
    expect(doneCall).toBeDefined();
    expect(doneCall![0]).toEqual(
      expect.objectContaining({ type: 'DONE', comicId: 'test-comic', pages: expect.any(Array) }),
    );
  });

  it('posts ERROR when parsing fails', async () => {
    vi.mocked(JSZip.loadAsync).mockRejectedValue(new Error('corrupt archive'));

    expect(messageHandler).not.toBeNull();
    await messageHandler!({
      data: { type: 'PARSE', buffer: new ArrayBuffer(0), filename: 'bad.cbz', comicId: 'c2' },
    });

    expect(mockPostMessage).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'ERROR', comicId: 'c2', error: 'corrupt archive' }),
    );
  });
});
