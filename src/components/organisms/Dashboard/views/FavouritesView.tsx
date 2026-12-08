import React, { useMemo } from 'react';

import { Heart, ChevronLeft } from 'lucide-react';

import { DashboardComic, DashboardComicCard } from '@/components/molecules/DashboardComicCard';

import { DndContext, closestCenter, SensorDescriptor, SensorOptions } from '@dnd-kit/core';

import { SortableContext, rectSortingStrategy } from '@dnd-kit/sortable';

interface FavouritesViewProps {
  comics: DashboardComic[];

  toggleFavorite: (id: string, currentStatus: boolean) => void;

  onRestoreFromCloud?: (id: string, title: string) => Promise<void>;
  onSyncToCloud?: (id: string) => Promise<void>;
  setActiveView: (view: string) => void;
  isEditMode: boolean;
  selectedIds: string[];
  setSelectedIds: (ids: string[] | ((prev: string[]) => string[])) => void;
  triggerNotification: (msg: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
  sensors: SensorDescriptor<SensorOptions>[];
}

export const FavouritesView = ({
  comics,
  toggleFavorite,
  onRestoreFromCloud,
  onSyncToCloud,

  setActiveView,

  isEditMode,

  selectedIds,

  setSelectedIds,

  triggerNotification,

  sensors,
}: FavouritesViewProps) => {
  const favouritedComics = useMemo(() => comics.filter((c) => !!c.isFavorite), [comics]);

  return (
    <div className="space-y-12 animate-in fade-in duration-500 pb-20">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-6">
          <button
            onClick={() => setActiveView('dashboard')}
            className="p-4 bg-comet-surface border border-comet-border rounded-2xl hover:bg-comet-surface-2 transition-all text-comet-muted hover:text-comet-accent shadow-sm"
          >
            <ChevronLeft size={24} />
          </button>

          <div>
            <h2 className="text-3xl md:text-4xl font-black text-comet-text tracking-tighter italic">
              Favourites
            </h2>

            <p className="text-sm font-bold text-comet-muted uppercase tracking-widest mt-1">
              Your curated collection of stories
            </p>
          </div>
        </div>
      </div>

      {favouritedComics.length > 0 ? (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={() => {}}>
          <SortableContext items={favouritedComics.map((c) => c.id)} strategy={rectSortingStrategy}>
            <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-4 md:gap-8">
              {favouritedComics.map((comic) => (
                <DashboardComicCard
                  key={comic.id}
                  comic={comic}
                  onNotification={triggerNotification}
                  onRestoreFromCloud={onRestoreFromCloud}
                  onSyncToCloud={onSyncToCloud}
                  isFav={true}
                  onToggleFav={() => toggleFavorite(comic.id, true)}
                  isEditMode={isEditMode}
                  isSelected={selectedIds.includes(comic.id)}
                  onToggleSelect={(id) =>
                    setSelectedIds((prev) =>
                      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id],
                    )
                  }
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      ) : (
        <div className="text-center py-40 bg-comet-surface/50 rounded-[3rem] border-2 border-dashed border-comet-border">
          <Heart size={80} className="mx-auto mb-6 text-comet-muted/40" strokeWidth={1} />

          <h4 className="text-2xl font-black text-comet-muted uppercase tracking-tighter italic">
            No favourites yet
          </h4>

          <p className="text-comet-muted mt-2">
            Start adding comics to your favourites to see them here!
          </p>

          <button
            onClick={() => setActiveView('dashboard')}
            className="mt-8 bg-comet-accent/100 text-white px-8 py-4 rounded-full font-black text-xs uppercase tracking-widest hover:scale-105 transition-all shadow-xl shadow-comet-accent/20"
          >
            Explore Library
          </button>
        </div>
      )}
    </div>
  );
};
