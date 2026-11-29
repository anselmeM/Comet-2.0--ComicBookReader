/**
 * @file Pure helpers for constructing safe S3/R2 object keys.
 *
 * Kept separate from `storage.ts` so route tests that mock the S3 client
 * module don't need to stub these pure functions as well.
 */

/** Archive extensions we accept as comic uploads. */
const ALLOWED_ARCHIVE_EXTENSIONS = ['.cbz', '.cbr', '.zip'];

/** Content-types we accept when signing an upload. */
export const ALLOWED_UPLOAD_CONTENT_TYPES = [
  'application/octet-stream',
  'application/zip',
  'application/x-zip-compressed',
  'application/x-cbz',
  'application/vnd.comicbook+zip',
  'application/x-cbr',
  'application/vnd.rar',
  'application/x-rar-compressed',
  'application/vnd.comicbook-rar',
];

/**
 * Normalizes a client-supplied file name into a safe single path segment.
 * Strips directory components (defeating `../` prefix traversal) and any
 * character outside `[A-Za-z0-9._-]`, then requires a known archive extension.
 */
export function sanitizeUploadFileName(fileName: unknown): string {
  const base = typeof fileName === 'string' ? fileName.split(/[\\/]/).pop() || '' : '';
  const cleaned = base.replace(/[^A-Za-z0-9._-]/g, '').replace(/^\.+/, '');
  const extension = cleaned.slice(cleaned.lastIndexOf('.')).toLowerCase();
  if (!ALLOWED_ARCHIVE_EXTENSIONS.includes(extension)) {
    return 'comic.cbz';
  }
  return cleaned;
}

/**
 * Builds the object key for a comic upload, scoped to the owning user so a
 * client cannot escape its own prefix.
 */
export function buildComicStorageKey(userId: string, comicId: string, fileName: unknown): string {
  return `${userId}/${comicId}/${sanitizeUploadFileName(fileName)}`;
}

export function isAllowedUploadContentType(contentType: unknown): boolean {
  return typeof contentType === 'string' && ALLOWED_UPLOAD_CONTENT_TYPES.includes(contentType);
}
