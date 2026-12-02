import type { ReaderMode } from '@/stores/readerStore';

export function getPagesToRender<T>(
  pages: readonly T[] | undefined,
  mode: ReaderMode,
  isGuidedViewEnabled: boolean,
  isSmallScreen: boolean,
  currentPage: number,
): Array<{ page: T; index: number }> {
  if (!pages?.length) return [];

  const current = pages[currentPage] || pages[0];

  if (mode === 'single-page' || isGuidedViewEnabled || isSmallScreen) {
    return [{ page: current, index: currentPage }];
  }

  if (currentPage === 0) {
    return [{ page: pages[0], index: 0 }];
  }

  const pairIndex = currentPage % 2 === 1 ? currentPage : currentPage - 1;
  const pair: Array<{ page: T; index: number }> = [];

  if (mode === 'manga-rtl') {
    if (pages[pairIndex + 1]) pair.push({ page: pages[pairIndex + 1], index: pairIndex + 1 });
    if (pages[pairIndex]) pair.push({ page: pages[pairIndex], index: pairIndex });
  } else {
    if (pages[pairIndex]) pair.push({ page: pages[pairIndex], index: pairIndex });
    if (pages[pairIndex + 1]) pair.push({ page: pages[pairIndex + 1], index: pairIndex + 1 });
  }

  return pair.length > 0 ? pair : [{ page: pages[0], index: 0 }];
}
