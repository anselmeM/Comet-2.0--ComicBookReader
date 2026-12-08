'use client';

import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { getErrorMessage } from '@/lib/errors';
import { DashboardLayout } from '@/components/organisms/Dashboard/DashboardLayout';
import { DashboardComic } from '@/components/molecules/DashboardComicCard';
import { UploadCloud, Loader2, Library } from 'lucide-react';
import { useComicParser } from '@/hooks/useComicParser';
import { useLibrary, useDeleteComic } from '@/hooks/useLibrary';
import { useCloudSync } from '@/hooks/useCloudSync';
import { getAllCachedComicsMetadata } from '@/lib/idb';
import { useSession } from 'next-auth/react';
import { ComicDTO } from '@/types';
import { useNotification } from '@/components/atoms/Toast';
import { logger } from '@/lib/logger';
import { useDebounce } from '@/hooks/useDebounce';

export default function LibraryPage() {
  const { parseComic, isParsing, progress } = useComicParser();
  const {
    downloadFromCloud,
    syncLocalComicToCloud,
    isSyncing: isCloudDownloading,
  } = useCloudSync();

  // State for pagination, search and sort
  const [currentPage, setCurrentPage] = useState(1);
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearchQuery = useDebounce(searchQuery, 400);
  const [sortBy, setSortBy] = useState('recent');

  // State for advanced filters
  const [yearStart, setYearStart] = useState<number | null>(null);
  const [yearEnd, setYearEnd] = useState<number | null>(null);
  const [readStatus, setReadStatus] = useState('all');
  const [isOfflineOnly, setIsOfflineOnly] = useState(false);
  const [localComicIds, setLocalComicIds] = useState<Set<string>>(new Set());

  const {
    data: libraryData,
    isLoading,
    error,
    refetch,
  } = useLibrary({
    page: currentPage,
    limit: 20,
    search: debouncedSearchQuery,
    sortBy: sortBy,
    yearStart,
    yearEnd,
    readStatus,
    includeIds: isOfflineOnly ? Array.from(localComicIds) : undefined,
  });

  const deleteMutation = useDeleteComic();

  const handleBulkDelete = async (ids: string[]) => {
    try {
      await Promise.all(ids.map((id) => deleteMutation.mutateAsync(id)));
      await refetch();
    } catch (e) {
      logger.error('Bulk delete error', {}, e as Error);
      throw e;
    }
  };

  const { status: sessionStatus, data: session } = useSession();
  const [isDragging, setIsDragging] = useState(false);

  // Check local storage availability
  React.useEffect(() => {
    const checkLocal = async () => {
      const cached = await getAllCachedComicsMetadata(session?.user?.id);
      setLocalComicIds(new Set(cached.map((c) => c.comicId)));
    };
    checkLocal();
  }, [libraryData, session?.user?.id]);

  // Transform real comics from API to DashboardComic format
  const dashboardComics: DashboardComic[] = useMemo(() => {
    const comics: ComicDTO[] = libraryData?.data ?? [];
    return comics.map((comic) => ({
      id: comic.id,
      title: comic.title,
      author: comic.series || undefined,
      coverUrl: comic.coverUrl || undefined,
      pageCount: comic.pageCount,
      year: comic.year || undefined,
      issue: comic.issue || undefined,
      rating: comic.rating || undefined,
      isFavorite: comic.isFavorite,
      syncStatus: comic.syncStatus,
      isLocallyAvailable: localComicIds.has(comic.id),
      progress: comic.progress
        ? {
            lastPage: comic.progress.lastPage,
            totalPages: comic.progress.totalPages,
            totalTimeSpent: comic.progress.totalTimeSpent,
            lastReadAt: comic.progress.lastReadAt,
          }
        : undefined,
    }));
  }, [libraryData?.data, localComicIds]);

  const handleFileUpload = useCallback(
    async (file: File) => {
      if (!file) return;
      try {
        await parseComic(file);
        await refetch();
      } catch (e) {
        logger.error('File upload failed', {}, e as Error);
      }
    },
    [parseComic, refetch],
  );

  // Drag-and-drop is bound at the window level. The old handlers sat on a
  // `hidden` element, which never receives dragover/drop, so dropping a file
  // did nothing and the overlay never appeared.
  useEffect(() => {
    let depth = 0;
    const isFileDrag = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes('Files');

    const onDragEnter = (e: DragEvent) => {
      if (!isFileDrag(e)) return;
      e.preventDefault();
      depth += 1;
      setIsDragging(true);
    };
    const onDragOver = (e: DragEvent) => {
      if (!isFileDrag(e)) return;
      e.preventDefault();
    };
    const onDragLeave = (e: DragEvent) => {
      if (!isFileDrag(e)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) setIsDragging(false);
    };
    const onDrop = (e: DragEvent) => {
      if (!isFileDrag(e)) return;
      e.preventDefault();
      depth = 0;
      setIsDragging(false);
      const file = e.dataTransfer?.files?.[0];
      if (file) void handleFileUpload(file);
    };

    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);

    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [handleFileUpload]);

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleFileUpload(file);
    e.target.value = '';
  };

  const { triggerNotification } = useNotification();

  const handleRestoreFromCloud = async (comicId: string, title: string) => {
    try {
      const file = await downloadFromCloud(comicId, title);
      await parseComic(file, {
        skipServerPOST: true,
        existingComicId: comicId,
        // The file just came from the cloud; re-uploading it would be a
        // pointless full transfer (and can overwrite the stored copy).
        skipCloudUpload: true,
      });
      triggerNotification('Comic restored from cloud', 'success');
    } catch (e) {
      logger.error('Restore failed', {}, e instanceof Error ? e : undefined);
      triggerNotification(
        `Restore failed: ${getErrorMessage(e) || 'Corrupted archive file'}`,
        'error',
      );
    } finally {
      // The pages are cached before the metadata/upload steps run, so refresh
      // availability even when a later step throws (otherwise a successfully
      // restored comic keeps showing "Missing Locally" until a reload).
      const cached = await getAllCachedComicsMetadata(session?.user?.id);
      setLocalComicIds(new Set(cached.map((c) => c.comicId)));
      await refetch();
    }
  };

  const handleSyncToCloud = async (comicId: string) => {
    try {
      await syncLocalComicToCloud(comicId, session?.user?.id);
      await refetch();
    } catch (e) {
      logger.error('Manual sync to cloud failed', {}, e instanceof Error ? e : undefined);
    }
  };

  if (sessionStatus === 'loading' || (isLoading && !libraryData)) {
    return (
      <div className="min-h-screen bg-comet-bg flex items-center justify-center">
        <div className="bg-comet-surface p-8 rounded-3xl shadow-xl flex flex-col items-center gap-4">
          <Loader2 size={48} className="text-comet-accent animate-spin" />
          <p className="text-comet-muted font-medium">Loading your library...</p>
        </div>
      </div>
    );
  }

  if (error) {
    const errorMessage =
      error instanceof Error ? getErrorMessage(error) : 'Could not connect to the server';
    return (
      <div className="min-h-screen bg-comet-bg flex items-center justify-center text-comet-text">
        <div className="bg-comet-surface p-8 rounded-3xl shadow-xl flex flex-col items-center gap-4 max-w-md text-center border border-comet-border">
          <Library size={32} className="text-red-500 mx-auto" />
          <h2 className="text-xl font-bold">Failed to load library</h2>
          <p className="text-comet-muted">{errorMessage}</p>
          <button
            onClick={() => refetch()}
            className="bg-comet-accent text-white px-6 py-2 rounded-full font-medium"
          >
            Try Again
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      <div
        className={`fixed bottom-8 right-8 z-50 transition-all ${isDragging ? 'scale-100 opacity-100' : 'scale-0 opacity-0'}`}
      >
        <div className="bg-comet-accent text-white px-6 py-4 rounded-2xl shadow-xl flex items-center gap-3">
          <UploadCloud size={24} />
          <span className="font-semibold">Drop comic file here</span>
        </div>
      </div>

      <input
        type="file"
        accept=".cbz,.cbr"
        id="comic-upload-input"
        className="hidden"
        onChange={handleFileInput}
      />

      {isParsing && (
        <div className="fixed inset-0 bg-black/80 z-[200] flex items-center justify-center">
          <div className="bg-neutral-900 p-8 rounded-3xl text-center border border-neutral-800">
            <Loader2 size={48} className="text-comet-accent animate-spin mx-auto mb-4" />
            <p className="text-white font-medium">
              {isCloudDownloading
                ? 'Downloading from Cloud...'
                : `Parsing ${progress ? `${progress.page} / ${progress.total}` : 'Comic'}...`}
            </p>
          </div>
        </div>
      )}

      <DashboardLayout
        comics={dashboardComics}
        onFileSelect={handleFileUpload}
        onRestoreFromCloud={handleRestoreFromCloud}
        onSyncToCloud={handleSyncToCloud}
        onComicUpload={() => refetch()}
        pagination={libraryData?.pagination}
        onPageChange={setCurrentPage}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        sortBy={sortBy}
        onSortChange={setSortBy}
        onBulkDelete={handleBulkDelete}
        yearStart={yearStart}
        onYearStartChange={setYearStart}
        yearEnd={yearEnd}
        onYearEndChange={setYearEnd}
        readStatus={readStatus}
        onReadStatusChange={setReadStatus}
        isOfflineOnly={isOfflineOnly}
        onOfflineOnlyChange={setIsOfflineOnly}
      />
    </>
  );
}
