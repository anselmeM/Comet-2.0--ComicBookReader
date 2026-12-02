import { describe, expect, it } from 'vitest';
import { getPagesToRender } from './get-pages-to-render';

const pages = ['cover', 'page-1', 'page-2', 'page-3'];

describe('getPagesToRender', () => {
  it('returns no pages when the comic has no pages', () => {
    expect(getPagesToRender(undefined, 'single-page', false, false, 0)).toEqual([]);
    expect(getPagesToRender([], 'dual-spread', false, false, 0)).toEqual([]);
  });

  it('renders only the current page in single-page, guided, and small-screen modes', () => {
    const expected = [{ page: 'page-2', index: 2 }];

    expect(getPagesToRender(pages, 'single-page', false, false, 2)).toEqual(expected);
    expect(getPagesToRender(pages, 'dual-spread', true, false, 2)).toEqual(expected);
    expect(getPagesToRender(pages, 'dual-spread', false, true, 2)).toEqual(expected);
  });

  it('keeps the cover alone and pairs subsequent pages in left-to-right order', () => {
    expect(getPagesToRender(pages, 'dual-spread', false, false, 0)).toEqual([
      { page: 'cover', index: 0 },
    ]);
    expect(getPagesToRender(pages, 'dual-spread', false, false, 1)).toEqual([
      { page: 'page-1', index: 1 },
      { page: 'page-2', index: 2 },
    ]);
    expect(getPagesToRender(pages, 'dual-spread', false, false, 2)).toEqual([
      { page: 'page-1', index: 1 },
      { page: 'page-2', index: 2 },
    ]);
  });

  it('reverses page pairs for right-to-left manga reading', () => {
    expect(getPagesToRender(pages, 'manga-rtl', false, false, 1)).toEqual([
      { page: 'page-2', index: 2 },
      { page: 'page-1', index: 1 },
    ]);
  });
});
