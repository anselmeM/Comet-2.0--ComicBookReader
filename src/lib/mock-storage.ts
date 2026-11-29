import path from 'path';

/**
 * Pure helpers for the development-only mock S3 route.
 *
 * Keys arrive from the query string and must never escape the mock directory.
 * Forward slashes are flattened to underscores (mirroring how objects are laid
 * out on disk); backslashes, `..`, NUL bytes and any other characters outside
 * the archive-key alphabet are rejected outright.
 */
const KEY_PATTERN = /^[A-Za-z0-9._-]+$/;

export function resolveMockStoragePath(rootDir: string, key: string): string | null {
  if (!key || key.includes('\0') || key.includes('\\') || key.includes('..')) return null;

  const flattened = key.replace(/\//g, '_');
  if (!KEY_PATTERN.test(flattened) || flattened === '.' || flattened === '..') return null;

  const resolvedRoot = path.resolve(rootDir);
  const resolved = path.resolve(resolvedRoot, flattened);

  // Containment check: the final path must be a child of the mock root.
  if (resolved === resolvedRoot || !resolved.startsWith(resolvedRoot + path.sep)) {
    return null;
  }

  return resolved;
}

/** Builds a header-safe filename for Content-Disposition (no quotes/CRLF). */
export function safeDownloadFileName(key: string): string {
  const base = path.basename(key.replace(/\\/g, '/')).replace(/["\r\n]/g, '_');
  return base || 'download.bin';
}
