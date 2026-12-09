import { describe, expect, it } from 'vitest';
import {
  ALLOWED_EXTENSIONS,
  COMIC_MAX_FILE_SIZE,
  validateComicArchive,
} from '@/lib/comic-validation';

const ZIP_HEADER = new Uint8Array([0x50, 0x4b, 0x03, 0x04]);
const RAR_HEADER = new Uint8Array([0x52, 0x61, 0x72, 0x21]);

function comicFile(bytes: Uint8Array, name = 'comic.cbz') {
  return new File([bytes as BlobPart], name);
}

describe('validateComicArchive', () => {
  it('accepts a ZIP-based comic', async () => {
    await expect(validateComicArchive(comicFile(ZIP_HEADER))).resolves.toBeUndefined();
  });

  it('accepts a RAR-based comic', async () => {
    await expect(validateComicArchive(comicFile(RAR_HEADER, 'comic.cbr'))).resolves.toBeUndefined();
  });

  it('accepts the .zip extension', async () => {
    await expect(validateComicArchive(comicFile(ZIP_HEADER, 'comic.zip'))).resolves.toBeUndefined();
  });

  it('rejects files over the size limit', async () => {
    const oversized = {
      name: 'huge.cbz',
      size: COMIC_MAX_FILE_SIZE + 1,
      slice: () => new Blob(),
    } as unknown as File;

    await expect(validateComicArchive(oversized)).rejects.toThrow(/maximum limit of 1GB/);
  });

  it('rejects unsupported extensions', async () => {
    await expect(validateComicArchive(comicFile(ZIP_HEADER, 'comic.pdf'))).rejects.toThrow(
      /Invalid file type/,
    );

    await expect(validateComicArchive(comicFile(ZIP_HEADER, 'no-extension'))).rejects.toThrow(
      /Invalid file type/,
    );
  });

  it('rejects a file whose magic bytes are neither ZIP nor RAR', async () => {
    await expect(
      validateComicArchive(comicFile(new Uint8Array([0x25, 0x50, 0x44, 0x46]))), // %PDF
    ).rejects.toThrow(/corrupt or not a valid comic archive/);
  });

  it('exposes the extension allow-list', () => {
    expect(ALLOWED_EXTENSIONS).toEqual(['.cbz', '.cbr', '.zip']);
  });
});
