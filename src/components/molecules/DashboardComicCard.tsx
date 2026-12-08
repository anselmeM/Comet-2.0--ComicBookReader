'use client';

import React from 'react';
import { getErrorMessage } from '@/lib/errors';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  Heart,
  Loader2,
  Sparkles,
  CheckCircle2,
  Circle,
  LayoutGrid,
  Edit3,
  Cloud,
  CloudDownload,
  CloudOff,
  Trash2,
  BookOpen,
  Check,
  AlertCircle,
  Pin,
} from 'lucide-react';
import Link from 'next/link';
import Image from 'next/image';
import { motion } from 'framer-motion';
import { useEnrichment } from '@/hooks/useEnrichment';
import { useDeleteComic } from '@/hooks/useLibrary';
import { MetadataModal } from '../organisms/Dashboard/views/MetadataModal';
import { PremiumModal } from '../atoms/PremiumModal';
import { logger } from '@/lib/logger';

export interface DashboardComic {
  id: string;
  title: string;
  author?: string | null;
  coverUrl?: string | null;
  pageCount: number;
  year?: number | null;
  issue?: number | null;
  rating?: number | null;
  isFavorite?: boolean;
  isPinned?: boolean;
  syncStatus?: 'LOCAL' | 'PENDING' | 'SYNCED' | 'ERROR';
  isLocallyAvailable?: boolean;
  comicVineId?: string | null;
  addedAt?: string | Date;
  progress?: {
    lastPage: number;
    totalPages: number;
    totalTimeSpent?: number;
    lastReadAt?: string | null;
    readStatus?: string;
  } | null;
}

interface DashboardComicCardProps {
  comic: DashboardComic;
  variant?: 'dashboard' | 'standard';
  onNotification?: (msg: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
  onRestoreFromCloud?: (id: string, title: string) => Promise<void>;
  onSyncToCloud?: (id: string) => Promise<void>;
  isFav?: boolean;
  onToggleFav?: () => void | Promise<void>;
  isEditMode?: boolean;
  isSelected?: boolean;
  onToggleSelect?: (id: string) => void;
  density?: 'compact' | 'default' | 'large';
  showPageCount?: boolean;
  showYear?: boolean;
  showProgress?: boolean;
}

/**
 * Unified Comic Card component with multiple style variants.
 * Handles both the interactive dashboard view and the standard library view.
 */
export function DashboardComicCard({
  comic,
  variant = 'dashboard',
  onNotification,
  onRestoreFromCloud,
  onSyncToCloud,
  isFav,
  onToggleFav,
  isEditMode,
  isSelected,
  onToggleSelect,
  density = 'default',
  showPageCount = true,
  showYear = true,
  showProgress = true,
}: DashboardComicCardProps) {
  const { setNodeRef, transform, transition, isDragging } = useSortable({
    id: comic.id,
    disabled: variant === 'standard',
  });

  const enrichment = useEnrichment();
  const deleteMutation = useDeleteComic();
  const [isMetadataOpen, setIsMetadataOpen] = React.useState(false);
  const [isPremiumModalOpen, setIsPremiumModalOpen] = React.useState(false);
  const [isTogglingFav, setIsTogglingFav] = React.useState(false);

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const progressPercent = comic.progress
    ? Math.round((comic.progress.lastPage / comic.progress.totalPages) * 100)
    : 0;

  const handleClick = () => {
    if (isEditMode) {
      onToggleSelect?.(comic.id);
    }
  };

  const handleFavoriteClick = async (e: React.MouseEvent) => {
    e.stopPropagation();
    // These controls are rendered inside the card's <Link>; without this the
    // click both toggles the favorite and navigates into the reader.
    e.preventDefault();
    if (!onToggleFav || isTogglingFav) return;
    try {
      setIsTogglingFav(true);
      await onToggleFav();
    } finally {
      setIsTogglingFav(false);
    }
  };

  const handleEnrich = async (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    try {
      if (onNotification) onNotification(`Enriching "${comic.title}"...`, 'info');
      await enrichment.mutateAsync(comic.id);
      if (onNotification) onNotification(`Metadata updated for "${comic.title}"!`, 'success');
    } catch (err) {
      if (
        getErrorMessage(err)?.includes('Premium feature') ||
        getErrorMessage(err)?.includes('PREMIUM_REQUIRED')
      ) {
        setIsPremiumModalOpen(true);
      } else {
        if (onNotification)
          onNotification(getErrorMessage(err) || `Failed to enrich "${comic.title}"`, 'error');
        else logger.error('Manual enrichment failed:', {}, err instanceof Error ? err : undefined);
      }
    }
  };

  const handleDelete = (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    if (confirm(`Are you sure you want to delete "${comic.title}"?`)) {
      deleteMutation.mutate(comic.id);
    }
  };

  const handleMetadataClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    setIsMetadataOpen(true);
  };

  const handleRestoreClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    if (onRestoreFromCloud) {
      if (onNotification) onNotification(`Starting restoration of "${comic.title}"...`, 'info');
      onRestoreFromCloud(comic.id, comic.title);
    }
  };

  const handleSyncClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    if (onSyncToCloud) {
      onSyncToCloud(comic.id);
    }
  };

  // Sync Badge Renderer
  const renderSyncBadge = () => {
    if (isEditMode) return null;
    const badgeBase =
      'absolute top-2 left-2 z-20 flex items-center gap-1 backdrop-blur-md text-[9px] font-black uppercase tracking-widest px-2 py-0.5 rounded-md shadow-md text-white';

    if (comic.isPinned) {
      return (
        <div
          className={`${badgeBase} bg-comet-ink/90 border border-comet-accent/40`}
          title="Pinned for offline reading"
        >
          <Pin size={9} aria-hidden="true" />
          <span>Pinned</span>
        </div>
      );
    }
    if (comic.syncStatus === 'SYNCED') {
      return (
        <div className={`${badgeBase} bg-comet-success/90`}>
          <Check size={9} strokeWidth={3} />
          <span>Synced</span>
        </div>
      );
    }
    if (comic.syncStatus === 'PENDING') {
      return (
        <div className={`${badgeBase} bg-comet-warning/90 animate-pulse`}>
          <Loader2 size={9} className="animate-spin" />
          <span>Syncing</span>
        </div>
      );
    }
    if (comic.syncStatus === 'ERROR') {
      return (
        <div className={`${badgeBase} bg-comet-error/90`}>
          <AlertCircle size={9} />
          <span>Error</span>
        </div>
      );
    }
    // LOCAL (Offline-only)
    return (
      <div className={`${badgeBase} bg-zinc-800/85 text-zinc-300`}>
        <CloudOff size={9} />
        <span>Offline</span>
      </div>
    );
  };

  // Density Classes
  const paddingClass = density === 'compact' ? 'p-2' : density === 'large' ? 'p-6' : 'p-4';
  const titleSizeClass =
    density === 'compact' ? 'text-xs' : density === 'large' ? 'text-base' : 'text-sm';
  const authorSizeClass =
    density === 'compact' ? 'text-[10px]' : density === 'large' ? 'text-sm' : 'text-xs';
  const gapClass = density === 'compact' ? 'gap-0.5' : 'gap-1';
  const cardRadius = density === 'compact' ? 'rounded-2xl' : 'rounded-3xl';

  // Variant: Standard (Dark mode library style)
  if (variant === 'standard') {
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        whileHover={{ y: -4 }}
        className="group relative bg-neutral-900 rounded-xl overflow-hidden border border-neutral-800 shadow-lg hover:border-comet-accent/50 transition-all cursor-pointer"
      >
        <Link href={`/reader/${comic.id}`} className="block">
          <div className="aspect-[2/3] relative bg-neutral-800 overflow-hidden">
            {comic.coverUrl ? (
              <Image
                src={comic.coverUrl}
                alt={comic.title}
                fill
                sizes="(max-width: 768px) 50vw, (max-width: 1200px) 25vw, 15vw"
                className="object-cover group-hover:scale-105 transition-transform duration-500"
                loading="lazy"
                unoptimized
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-neutral-600">
                <BookOpen size={48} strokeWidth={1} />
              </div>
            )}

            {renderSyncBadge()}

            <div className="absolute bottom-0 left-0 w-full h-1 bg-black/40">
              <div className="h-full bg-comet-accent" style={{ width: `${progressPercent}%` }} />
            </div>

            <div className="absolute top-2 right-2 flex flex-col gap-2 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity">
              {onToggleFav && (
                <button
                  onClick={handleFavoriteClick}
                  disabled={isTogglingFav}
                  className="p-2 bg-black/60 backdrop-blur-md rounded-lg text-white hover:text-red-400 hover:bg-black/80 transition-all"
                  title={isFav ? 'Remove from favorites' : 'Add to favorites'}
                  aria-label={isFav ? 'Remove from favorites' : 'Add to favorites'}
                >
                  {isTogglingFav ? (
                    <Loader2 size={16} className="animate-spin text-neutral-400" />
                  ) : (
                    <Heart size={16} className={`${isFav ? 'text-red-500 fill-red-500' : ''}`} />
                  )}
                </button>
              )}
              <button
                onClick={handleEnrich}
                disabled={enrichment.isPending}
                className="hidden md:flex p-2 bg-black/60 backdrop-blur-md rounded-lg text-white hover:text-comet-accent hover:bg-black/80 transition-all"
                title="Fetch metadata"
              >
                {enrichment.isPending ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <Sparkles size={16} />
                )}
              </button>
              {comic.isLocallyAvailable && comic.syncStatus !== 'SYNCED' && onSyncToCloud && (
                <button
                  onClick={handleSyncClick}
                  className="hidden md:flex p-2 bg-black/60 backdrop-blur-md rounded-lg text-white hover:text-green-400 hover:bg-black/80 transition-all"
                  title={comic.syncStatus === 'ERROR' ? 'Retry cloud sync' : 'Sync to Cloud'}
                  aria-label={comic.syncStatus === 'ERROR' ? 'Retry cloud sync' : 'Sync to Cloud'}
                >
                  <Cloud size={16} />
                </button>
              )}
              <button
                onClick={handleMetadataClick}
                className="hidden md:flex p-2 bg-black/60 backdrop-blur-md rounded-lg text-white hover:text-comet-accent hover:bg-black/80 transition-all"
                title="Edit details"
              >
                <Edit3 size={16} />
              </button>
              <button
                onClick={handleDelete}
                className="hidden md:flex p-2 bg-black/60 backdrop-blur-md rounded-lg text-white hover:text-red-400 hover:bg-black/80 transition-all"
                title="Delete comic"
              >
                <Trash2 size={16} />
              </button>
            </div>
          </div>

          <div className={paddingClass}>
            <h3
              className={`${titleSizeClass} text-white font-medium line-clamp-2 group-hover:text-comet-accent transition-colors`}
            >
              {comic.title}
            </h3>

            {(showPageCount || showYear || showProgress) && (
              <div className="flex justify-between items-center mt-1 text-[10px] font-bold text-comet-muted uppercase tracking-tighter">
                {showPageCount && <span>{comic.pageCount} pgs</span>}
                {showYear && comic.year && <span>{comic.year}</span>}
                {showProgress && progressPercent > 0 && (
                  <span className="text-comet-accent font-black">
                    {progressPercent === 100 ? 'Done' : `${progressPercent}%`}
                  </span>
                )}
              </div>
            )}
          </div>
        </Link>

        <MetadataModal
          comic={comic}
          isOpen={isMetadataOpen}
          onClose={() => setIsMetadataOpen(false)}
        />

        <PremiumModal
          isOpen={isPremiumModalOpen}
          onClose={() => setIsPremiumModalOpen(false)}
          featureName="Automatic Metadata Enrichment"
        />
      </motion.div>
    );
  }

  // Variant: Dashboard (Original white style)
  return (
    <div
      ref={setNodeRef}
      style={style}
      role={isEditMode ? 'button' : 'region'}
      tabIndex={isEditMode ? 0 : undefined}
      className={`group relative flex flex-col bg-comet-surface overflow-hidden shadow-lg border transition-all cursor-pointer ${cardRadius} ${
        isDragging ? 'opacity-50 scale-105 z-50' : 'hover:shadow-xl hover:-translate-y-1'
      } ${
        isSelected
          ? 'border-comet-accent ring-2 ring-comet-accent/20'
          : 'border-comet-border hover:border-comet-accent/60'
      }`}
      onClick={handleClick}
      onKeyDown={(e) => {
        if (isEditMode && (e.key === 'Enter' || e.key === ' ')) {
          handleClick();
        }
      }}
    >
      {isEditMode && (
        <div className="absolute top-2 left-2 z-30">
          {isSelected ? (
            <CheckCircle2 size={24} className="text-comet-accent fill-comet-surface" />
          ) : (
            <Circle size={24} className="text-comet-muted fill-comet-surface" />
          )}
        </div>
      )}

      {renderSyncBadge()}

      {!isEditMode && (
        <div className="absolute top-2 right-2 z-20 flex flex-col gap-2 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity">
          {onToggleFav && (
            <button
              onClick={handleFavoriteClick}
              disabled={isTogglingFav}
              className="p-1.5 touch-target bg-white/90 rounded-xl shadow-lg hover:bg-white text-neutral-600 transition-all disabled:opacity-50"
              title={isFav ? 'Remove from favorites' : 'Add to favorites'}
              aria-label={isFav ? 'Remove from favorites' : 'Add to favorites'}
            >
              {isTogglingFav ? (
                <Loader2 size={16} className="animate-spin text-neutral-600" />
              ) : (
                <Heart size={16} className={`${isFav ? 'text-red-500 fill-red-500' : ''}`} />
              )}
            </button>
          )}

          <button
            onClick={handleEnrich}
            disabled={enrichment.isPending}
            className="hidden md:flex p-1.5 touch-target bg-white/90 rounded-xl shadow-lg hover:bg-white text-blue-500 transition-all disabled:opacity-50"
            title="Enrich metadata"
            aria-label="Enrich metadata"
          >
            {enrichment.isPending ? (
              <Loader2 size={16} className="animate-spin" />
            ) : (
              <Sparkles size={16} />
            )}
          </button>

          {comic.isLocallyAvailable && comic.syncStatus !== 'SYNCED' && onSyncToCloud && (
            <button
              onClick={handleSyncClick}
              className="hidden md:flex p-1.5 touch-target bg-white/90 rounded-xl shadow-lg hover:bg-white text-comet-success transition-all"
              title={comic.syncStatus === 'ERROR' ? 'Retry cloud sync' : 'Sync to Cloud'}
              aria-label={comic.syncStatus === 'ERROR' ? 'Retry cloud sync' : 'Sync to Cloud'}
            >
              <Cloud size={16} />
            </button>
          )}

          <button
            onClick={handleMetadataClick}
            className="hidden md:flex p-1.5 touch-target bg-white/90 rounded-xl shadow-lg hover:bg-white text-neutral-600 transition-all"
            title="Edit details"
            aria-label="Edit details"
          >
            <Edit3 size={16} />
          </button>

          {comic.syncStatus === 'SYNCED' && !comic.isLocallyAvailable && (
            <button
              onClick={handleRestoreClick}
              className="p-1.5 touch-target bg-comet-accent rounded-xl shadow-lg hover:bg-comet-accent-hover text-white transition-all animate-pulse"
              title="Restore from Cloud"
              aria-label="Restore from Cloud"
            >
              <CloudDownload size={16} />
            </button>
          )}
        </div>
      )}

      {comic.syncStatus === 'SYNCED' && !comic.isLocallyAvailable && (
        <div className="absolute inset-0 z-10 bg-slate-900/60 backdrop-blur-[2px] flex flex-col items-center justify-center p-6 text-center gap-4">
          <CloudOff size={40} className="text-white/40" />
          <p className="text-[10px] font-black text-white uppercase tracking-widest leading-tight">
            Missing Locally
            <br />
            <span className="text-comet-accent">Cloud Sync Available</span>
          </p>
          <button
            onClick={handleRestoreClick}
            className="bg-comet-accent text-white px-4 py-2 rounded-xl font-black text-[9px] uppercase tracking-widest hover:bg-comet-accent-hover transition-all shadow-xl shadow-comet-accent/20"
          >
            Download Now
          </button>
        </div>
      )}

      <div className="block relative aspect-[2/3] bg-comet-surface-2 w-full overflow-hidden">
        {comic.coverUrl ? (
          <Image
            src={comic.coverUrl}
            alt={comic.title}
            fill
            sizes="(max-width: 768px) 50vw, (max-width: 1200px) 25vw, 15vw"
            className="object-cover transition-transform duration-500 group-hover:scale-105"
            unoptimized
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center text-comet-muted">
            <LayoutGrid size={48} strokeWidth={1} />
          </div>
        )}
        <div className="absolute bottom-0 left-0 w-full h-1 bg-comet-surface-2">
          <div
            className="h-full bg-comet-accent rounded-r-full"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
        {!isEditMode && (
          <Link
            href={`/reader/${comic.id}`}
            className="absolute inset-0 z-10"
            onClick={(e) => e.stopPropagation()}
            aria-label={`Read ${comic.title}`}
          />
        )}
      </div>

      <div className={`${paddingClass} flex flex-col ${gapClass}`}>
        <h3 className={`${titleSizeClass} font-bold text-comet-text line-clamp-2 mb-0.5`}>
          {comic.title}
        </h3>
        <p className={`${authorSizeClass} text-comet-muted font-medium line-clamp-1`}>
          {comic.author || 'Unknown Artist'}
        </p>

        {/* Dynamic Detail Toggles */}
        {(showPageCount || showYear || showProgress) && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1 text-[10px] font-bold text-comet-muted uppercase tracking-wider">
            {showPageCount && <span>{comic.pageCount} Pages</span>}
            {showPageCount && showYear && comic.year && <span className="text-comet-muted">•</span>}
            {showYear && comic.year && <span>{comic.year}</span>}
            {showProgress && progressPercent > 0 && (
              <>
                {(showPageCount || (showYear && comic.year)) && (
                  <span className="text-comet-muted">•</span>
                )}
                <span className="text-comet-accent font-black">
                  {progressPercent === 100 ? 'Read' : `${progressPercent}%`}
                </span>
              </>
            )}
          </div>
        )}
      </div>

      <MetadataModal
        comic={comic}
        isOpen={isMetadataOpen}
        onClose={() => setIsMetadataOpen(false)}
      />

      <PremiumModal
        isOpen={isPremiumModalOpen}
        onClose={() => setIsPremiumModalOpen(false)}
        featureName="Automatic Metadata Enrichment"
      />
    </div>
  );
}

/**
 * Loading skeleton for the Comic Card.
 */
export function ComicCardSkeleton({
  variant = 'dashboard',
}: {
  variant?: 'dashboard' | 'standard';
}) {
  if (variant === 'standard') {
    return (
      <div className="bg-neutral-900 rounded-xl overflow-hidden border border-neutral-800 shadow-lg animate-pulse">
        <div className="aspect-[2/3] bg-neutral-800" />
        <div className="p-4 space-y-2">
          <div className="h-4 bg-neutral-800 rounded-md w-3/4" />
          <div className="flex justify-between items-center">
            <div className="h-3 bg-neutral-800 rounded-md w-1/3" />
            <div className="h-3 bg-neutral-800 rounded-md w-1/4" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-comet-surface rounded-3xl overflow-hidden shadow-lg border border-comet-border animate-pulse">
      <div className="aspect-[2/3] bg-comet-surface-2" />
      <div className="p-4 space-y-2">
        <div className="h-4 bg-comet-surface-2 rounded-md w-3/4" />
        <div className="h-3 bg-comet-surface-2/70 rounded-md w-1/2" />
      </div>
    </div>
  );
}
