'use client';

import React, { useState, useMemo } from 'react';

import { useSession } from 'next-auth/react';

import { useRouter } from 'next/navigation';

import { motion, AnimatePresence } from 'framer-motion';

import { KeyboardSensor, PointerSensor, useSensor, useSensors } from '@dnd-kit/core';

import { sortableKeyboardCoordinates } from '@dnd-kit/sortable';

import { useNotification } from '@/components/atoms/Toast';

import { useFavorites } from '@/hooks/useFavorites';

import { ErrorBoundary } from '@/components/atoms/ErrorBoundary';

import { Plus } from 'lucide-react';

// Modular Imports

import { DashboardComic } from '@/components/molecules/DashboardComicCard';

import { buildFavouriteHeroes } from '@/lib/dashboard';

import { globalSearch } from '@/lib/search';

import dynamic from 'next/dynamic';

import { DashboardView } from './views/DashboardView';

// Only the dashboard view is needed for the first paint. Split the rest so the
// initial /library client chunk does not carry every view (History, Collections,
// Friends, …), which delayed first interaction on a cold load.
const CollectionsView = dynamic(
  () => import('./views/CollectionsView').then((m) => m.CollectionsView),
  { ssr: false },
);

const HistoryView = dynamic(() => import('./views/HistoryView').then((m) => m.HistoryView), {
  ssr: false,
});

const FavouritesView = dynamic(
  () => import('./views/FavouritesView').then((m) => m.FavouritesView),
  { ssr: false },
);

const FavouriteHeroesView = dynamic(
  () => import('./views/FavouriteHeroesView').then((m) => m.FavouriteHeroesView),
  { ssr: false },
);

const FriendsView = dynamic(() => import('./views/FriendsView').then((m) => m.FriendsView), {
  ssr: false,
});

import { useCollections } from '@/hooks/useCollections';

import { useNotifications } from '@/hooks/useNotifications';

import { useSubscription } from '@/hooks/useSubscription';

// Sub-components

import { DashboardSidebar } from './components/DashboardSidebar';

import { DashboardHeader } from './components/DashboardHeader';

const SearchResultsView = dynamic(
  () => import('./components/SearchResultsView').then((m) => m.SearchResultsView),
  { ssr: false },
);

import { MobileBottomNav } from './components/MobileBottomNav';

interface DashboardLayoutProps {
  comics: DashboardComic[];

  onComicUpload?: (comic: DashboardComic) => void;

  onFileSelect?: (file: File) => Promise<void>;

  onRestoreFromCloud?: (id: string, title: string) => Promise<void>;
  onSyncToCloud?: (id: string) => Promise<void>;
  onBulkDelete?: (ids: string[]) => Promise<void>;

  pagination?: {
    page: number;

    limit: number;

    total: number;

    totalPages: number;
  };

  onPageChange?: (page: number) => void;

  searchQuery?: string;

  onSearchChange?: (query: string) => void;

  sortBy?: string;

  onSortChange?: (sort: string) => void;

  yearStart?: number | null;

  onYearStartChange?: (year: number | null) => void;

  yearEnd?: number | null;

  onYearEndChange?: (year: number | null) => void;

  readStatus?: string;

  onReadStatusChange?: (status: string) => void;

  isOfflineOnly?: boolean;

  onOfflineOnlyChange?: (val: boolean) => void;
}

export function DashboardLayout(props: DashboardLayoutProps) {
  const {
    comics,
    onFileSelect,
    onRestoreFromCloud,
    onSyncToCloud,
    onBulkDelete,

    pagination,

    onPageChange,

    searchQuery,

    onSearchChange,

    sortBy,

    onSortChange,

    yearStart,

    onYearStartChange,

    yearEnd,

    onYearEndChange,

    readStatus,

    onReadStatusChange,

    isOfflineOnly,

    onOfflineOnlyChange,
  } = props;

  const [isSidebarOpen, setIsSidebarOpen] = useState(true);

  const [activeView, setActiveView] = useState('dashboard');

  const [isEditMode, setIsEditMode] = useState(false);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const [showFilters, setShowFilters] = useState(false);

  const [isMoveMenuOpen, setIsMoveMenuOpen] = useState(false);

  const [showNotifications, setShowNotifications] = useState(false);

  const { toggleFavorite } = useFavorites();

  const { collections, addItem } = useCollections();

  const { handleCheckout, handlePortal, isLoading: isSubscriptionLoading } = useSubscription();

  const { data: notificationData } = useNotifications();

  const { triggerNotification } = useNotification();

  const { data: session } = useSession();

  const router = useRouter();

  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const unreadCount = notificationData?.unreadCount || 0;

  const searchResults = useMemo(() => {
    if (!searchQuery || searchQuery.length < 2) return null;

    return globalSearch(searchQuery, {
      comics: comics,

      collections: collections,
    });
  }, [searchQuery, comics, collections]);

  // Derive the "Favourite Heroes" section from the user's real library so no

  // hardcoded placeholder characters ship in the production bundle.

  const favouriteHeroes = useMemo(() => buildFavouriteHeroes(comics), [comics]);

  const topRated = useMemo(() => {
    return (
      [...comics]

        .filter((c) => (c.rating || 0) > 0)

        .sort((a, b) => (b.rating || 0) - (a.rating || 0))

        .slice(0, 6) || comics.slice(0, 6)
    );
  }, [comics]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),

    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const handleNavClick = (viewId: string) => {
    if (viewId === 'settings') {
      router.push('/settings');

      return;
    }

    setActiveView(viewId);
  };

  const handleResetFilters = () => {
    onYearStartChange?.(null);

    onYearEndChange?.(null);

    onReadStatusChange?.('all');

    onSortChange?.('recent');

    onSearchChange?.('');
  };

  const viewProps = {
    comics,
    toggleFavorite,
    onRestoreFromCloud,
    onSyncToCloud,
    setActiveView,

    isEditMode,

    setIsEditMode,

    selectedIds,

    setSelectedIds,

    triggerNotification,

    sensors,

    pagination,

    onPageChange,

    favouriteHeroes,

    topRatedComics: topRated,
  };

  const renderActiveView = () => {
    switch (activeView) {
      case 'dashboard':
        return <DashboardView {...viewProps} />;

      case 'collections':
        return <CollectionsView {...viewProps} />;

      case 'favourites':
        return <FavouritesView {...viewProps} />;

      case 'history':
        return <HistoryView comics={comics} setActiveView={setActiveView} />;

      case 'favourite-heroes':
        return (
          <FavouriteHeroesView favouriteHeroes={favouriteHeroes} setActiveView={setActiveView} />
        );

      case 'friends':
        return <FriendsView setActiveView={setActiveView} />;

      default:
        return null;
    }
  };

  return (
    <div className="h-screen w-screen flex bg-comet-bg font-sans text-comet-text selection:bg-comet-accent/100 selection:text-white overflow-hidden">
      <DashboardSidebar
        isOpen={isSidebarOpen}
        activeView={activeView}
        onNavClick={handleNavClick}
        onToggle={() => setIsSidebarOpen(!isSidebarOpen)}
      />

      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 flex flex-col bg-comet-bg overflow-hidden relative outline-none"
      >
        <DashboardHeader
          searchQuery={searchQuery || ''}
          onSearchChange={onSearchChange || (() => {})}
          showFilters={showFilters}
          setShowFilters={setShowFilters}
          onUploadClick={() => fileInputRef.current?.click()}
          unreadCount={unreadCount}
          showNotifications={showNotifications}
          setShowNotifications={setShowNotifications}
          session={session}
          handlePortal={handlePortal}
          handleCheckout={handleCheckout}
          isSubscriptionLoading={isSubscriptionLoading}
          sortBy={sortBy}
          onSortChange={onSortChange || (() => {})}
          readStatus={readStatus}
          onReadStatusChange={onReadStatusChange || (() => {})}
          yearStart={yearStart}
          onYearStartChange={onYearStartChange || (() => {})}
          yearEnd={yearEnd}
          onYearEndChange={onYearEndChange || (() => {})}
          isOfflineOnly={isOfflineOnly}
          onOfflineOnlyChange={onOfflineOnlyChange}
          onResetFilters={handleResetFilters}
        />

        <input
          ref={fileInputRef}
          type="file"
          accept=".cbz,.cbr"
          className="hidden"
          onChange={async (e) => {
            if (e.target.files?.[0]) await onFileSelect?.(e.target.files[0]);
          }}
        />

        <div className="flex-1 overflow-y-auto no-scrollbar relative z-0 p-4 md:p-12 pb-24 md:pb-0 bg-comet-bg">
          <AnimatePresence mode="wait">
            {searchResults ? (
              <SearchResultsView
                results={searchResults}
                onClearSearch={() => onSearchChange?.('')}
                onSearchChange={onSearchChange || (() => {})}
                setActiveView={setActiveView}
                isEditMode={isEditMode}
                selectedIds={selectedIds}
                onToggleSelect={(id) =>
                  setSelectedIds((prev) =>
                    prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
                  )
                }
                onToggleFavorite={toggleFavorite}
              />
            ) : (
              <motion.div
                key={activeView}
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -30 }}
                transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
              >
                <ErrorBoundary key={activeView} name={activeView}>
                  {renderActiveView()}
                </ErrorBoundary>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>

      {/* Floating Action Button (Mobile Only) */}

      <button
        onClick={() => fileInputRef.current?.click()}
        className="md:hidden fixed bottom-24 right-6 z-50 w-14 h-14 bg-comet-accent text-white rounded-full shadow-lg flex items-center justify-center hover:bg-comet-accent-hover hover:scale-105 active:scale-95 transition-all"
        aria-label="Upload Comic"
      >
        <Plus size={24} />
      </button>

      <MobileBottomNav activeView={activeView} onNavClick={handleNavClick} />
    </div>
  );
}

export default DashboardLayout;
