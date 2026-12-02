// @vitest-environment node
import { describe, it, expect } from 'vitest';
import path from 'path';
import { resolveMockStoragePath, safeDownloadFileName } from '../mock-storage';

const ROOT = path.join(process.cwd(), 'prisma', 'mock-s3');

describe('resolveMockStoragePath', () => {
  it('resolves a normal object key inside the root', () => {
    const resolved = resolveMockStoragePath(ROOT, 'user-1/comic-2/file.cbz');
    expect(resolved).toBe(path.resolve(ROOT, 'user-1_comic-2_file.cbz'));
  });

  it.each([
    ['backslash traversal (Windows)', '..\\..\\..\\Users\\Public\\evil.cbz'],
    ['forward-slash traversal', '../../etc/passwd'],
    ['parent segment', '..'],
    ['embedded parent segment', 'a/../../b'],
    ['NUL byte', 'file\0.cbz'],
    ['space', 'bad name.cbz'],
    ['absolute-ish odd chars', 'a:b'],
  ])('rejects %s', (_label, key) => {
    expect(resolveMockStoragePath(ROOT, key)).toBeNull();
  });

  it('keeps a flattened absolute-looking key inside the root', () => {
    const resolved = resolveMockStoragePath(ROOT, '/etc/passwd');
    expect(resolved).not.toBeNull();
    expect(resolved!.startsWith(path.resolve(ROOT) + path.sep)).toBe(true);
  });

  it('rejects an empty key', () => {
    expect(resolveMockStoragePath(ROOT, '')).toBeNull();
  });
});

describe('safeDownloadFileName', () => {
  it('strips quotes and CRLF from the filename', () => {
    expect(safeDownloadFileName('a/"b\r\nc.cbz')).toBe('_b__c.cbz');
  });

  it('falls back for an empty name', () => {
    expect(safeDownloadFileName('/')).toBe('download.bin');
  });
});
