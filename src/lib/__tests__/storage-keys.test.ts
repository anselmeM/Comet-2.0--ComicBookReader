import { describe, expect, it } from 'vitest';
import {
  buildComicStorageKey,
  sanitizeUploadFileName,
  isAllowedUploadContentType,
} from '@/lib/storage-keys';

describe('sanitizeUploadFileName', () => {
  it('keeps a plain archive name', () => {
    expect(sanitizeUploadFileName('comic.cbz')).toBe('comic.cbz');
    expect(sanitizeUploadFileName('My Comic #1.cbr')).toBe('MyComic1.cbr');
  });

  it('strips directory traversal', () => {
    expect(sanitizeUploadFileName('../../evil/other-user/file.cbz')).toBe('file.cbz');
    expect(sanitizeUploadFileName('..\\..\\secret.zip')).toBe('secret.zip');
    expect(sanitizeUploadFileName('/etc/passwd')).toBe('comic.cbz');
  });

  it('falls back to comic.cbz for non-archive or empty names', () => {
    expect(sanitizeUploadFileName('')).toBe('comic.cbz');
    expect(sanitizeUploadFileName(undefined)).toBe('comic.cbz');
    expect(sanitizeUploadFileName('malware.exe')).toBe('comic.cbz');
  });
});

describe('buildComicStorageKey', () => {
  it('scopes the key to the user and sanitizes the name', () => {
    expect(buildComicStorageKey('user-1', 'comic-1', '../../user-2/x.cbz')).toBe(
      'user-1/comic-1/x.cbz',
    );
  });
});

describe('isAllowedUploadContentType', () => {
  it('allows archive content types only', () => {
    expect(isAllowedUploadContentType('application/x-cbz')).toBe(true);
    expect(isAllowedUploadContentType('application/vnd.comicbook+zip')).toBe(true);
    expect(isAllowedUploadContentType('text/html')).toBe(false);
    expect(isAllowedUploadContentType(undefined)).toBe(false);
  });
});
