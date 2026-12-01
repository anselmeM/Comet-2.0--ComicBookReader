'use client';

import React from 'react';

import { motion } from 'framer-motion';

import { SortAsc, ChevronDown, BookOpen, Calendar, Hash, X, CloudOff } from 'lucide-react';

interface SearchFilterBarProps {
  sortBy: string | undefined;

  onSortChange: (sort: string) => void;

  readStatus: string | undefined;

  onReadStatusChange: (status: string) => void;

  yearStart: number | null | undefined;

  onYearStartChange: (year: number | null) => void;

  yearEnd: number | null | undefined;

  onYearEndChange: (year: number | null) => void;

  isOfflineOnly?: boolean;

  onOfflineOnlyChange?: (val: boolean) => void;

  onReset: () => void;

  className?: string;
}

export function SearchFilterBar({
  sortBy,

  onSortChange,

  readStatus,

  onReadStatusChange,

  yearStart,

  onYearStartChange,

  yearEnd,

  onYearEndChange,

  isOfflineOnly,

  onOfflineOnlyChange,

  onReset,

  className,
}: SearchFilterBarProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      className={`bg-comet-surface/95 backdrop-blur-2xl border border-comet-border rounded-3xl shadow-[0_25px_60px_-15px_rgba(0,0,0,0.35)] shrink-0 z-50 p-6 md:p-8 text-comet-text ${className || ''}`}
    >
      <div className="flex flex-col gap-6 w-full">
        {/* Sort By */}

        <div className="space-y-2">
          <label
            htmlFor="sort-by"
            className="text-[11px] font-black uppercase tracking-[0.15em] text-comet-muted flex items-center gap-1.5"
          >
            <SortAsc size={12} className="text-comet-accent" aria-hidden="true" /> Sort By
          </label>

          <div className="relative group">
            <select
              id="sort-by"
              value={sortBy || 'recent'}
              onChange={(e) => onSortChange(e.target.value)}
              className="w-full bg-comet-surface-2 group-hover:bg-comet-surface-2 hover:border-comet-accent/40 focus:bg-comet-surface border border-comet-border rounded-2xl py-3.5 pl-4 pr-10 text-sm font-bold text-comet-text outline-none focus:ring-4 focus:ring-comet-accent/10 focus:border-comet-accent/60 appearance-none cursor-pointer transition-all duration-300"
            >
              <option value="recent">Recently Read</option>

              <option value="added">Recently Added</option>

              <option value="title_asc">Title (A-Z)</option>

              <option value="title_desc">Title (Z-A)</option>

              <option value="year_desc">Year (Newest)</option>

              <option value="year_asc">Year (Oldest)</option>

              <option value="pages_desc">Pages (Most)</option>

              <option value="pages_asc">Pages (Least)</option>

              <option value="rating_desc">Rating (High to Low)</option>

              <option value="rating_asc">Rating (Low to High)</option>
            </select>

            <ChevronDown
              className="absolute right-4 top-1/2 -translate-y-1/2 text-comet-muted group-hover:text-comet-muted transition-colors pointer-events-none"
              size={16}
            />
          </div>
        </div>

        {/* Read Status */}

        <div className="space-y-2">
          <span className="text-[11px] font-black uppercase tracking-[0.15em] text-comet-muted flex items-center gap-1.5">
            <BookOpen size={12} className="text-comet-accent" aria-hidden="true" /> Status
          </span>

          <div
            role="group"
            aria-label="Read status"
            className="flex gap-1 bg-comet-surface-2/60 p-1 rounded-2xl border border-comet-border"
          >
            {['all', 'unread', 'reading', 'completed'].map((status) => (
              <button
                key={status}
                onClick={() => onReadStatusChange(status)}
                aria-pressed={(readStatus || 'all') === status}
                className={`flex-1 py-2.5 text-[10px] md:text-xs font-black uppercase tracking-wider rounded-xl transition-all duration-300 ${
                  (readStatus || 'all') === status
                    ? 'bg-comet-surface text-comet-accent shadow-md border border-comet-border font-extrabold scale-100'
                    : 'text-comet-muted hover:text-comet-text hover:scale-[1.02]'
                }`}
              >
                {status}
              </button>
            ))}
          </div>
        </div>

        {/* Year Range */}

        <div className="space-y-2.5 pt-2 border-t border-comet-border">
          <span className="text-[11px] font-black uppercase tracking-[0.15em] text-comet-muted flex items-center gap-1.5">
            <Calendar size={12} className="text-comet-accent" aria-hidden="true" /> Release Period
          </span>

          <div className="flex flex-col sm:flex-row items-center gap-4">
            <div className="relative flex-1 w-full">
              <Hash
                className="absolute left-4 top-1/2 -translate-y-1/2 text-comet-muted"
                size={14}
              />

              <input
                type="number"
                placeholder="From Year (e.g. 1999)"
                aria-label="Release year from"
                value={yearStart || ''}
                onChange={(e) =>
                  onYearStartChange(e.target.value ? parseInt(e.target.value) : null)
                }
                className="w-full bg-comet-surface-2 hover:bg-comet-surface-2/80 hover:border-comet-accent/40 focus:bg-comet-surface border border-comet-border rounded-2xl py-3.5 pl-11 pr-4 text-sm font-bold text-comet-text outline-none focus:ring-4 focus:ring-comet-accent/10 focus:border-comet-accent/60 transition-all duration-300"
              />
            </div>

            <div className="hidden sm:block w-4 h-px bg-comet-border" />

            <div className="relative flex-1 w-full">
              <Hash
                className="absolute left-4 top-1/2 -translate-y-1/2 text-comet-muted"
                size={14}
              />

              <input
                type="number"
                placeholder="To Year (e.g. 2026)"
                aria-label="Release year to"
                value={yearEnd || ''}
                onChange={(e) => onYearEndChange(e.target.value ? parseInt(e.target.value) : null)}
                className="w-full bg-comet-surface-2 hover:bg-comet-surface-2/80 hover:border-comet-accent/40 focus:bg-comet-surface border border-comet-border rounded-2xl py-3.5 pl-11 pr-4 text-sm font-bold text-comet-text outline-none focus:ring-4 focus:ring-comet-accent/10 focus:border-comet-accent/60 transition-all duration-300"
              />
            </div>

            <div className="flex gap-3 w-full sm:w-auto justify-end">
              {onOfflineOnlyChange && (
                <button
                  onClick={() => onOfflineOnlyChange(!isOfflineOnly)}
                  className={`p-3.5 rounded-2xl transition-all duration-300 border flex items-center justify-center ${
                    isOfflineOnly
                      ? 'bg-comet-accent/10 text-comet-accent border-comet-accent/40 shadow-md shadow-comet-accent/5 hover:bg-comet-accent/10'
                      : 'bg-comet-surface-2 text-comet-muted border-comet-border hover:bg-comet-surface-2/80 hover:border-comet-accent/40'
                  }`}
                  title={
                    isOfflineOnly ? 'Showing offline comics only' : 'Filter by offline availability'
                  }
                  aria-pressed={Boolean(isOfflineOnly)}
                  aria-label="Filter by offline availability"
                >
                  <CloudOff size={18} strokeWidth={2.5} aria-hidden="true" />
                </button>
              )}

              <button
                onClick={onReset}
                className="p-3.5 bg-comet-surface-2 hover:bg-comet-surface-2/70 text-comet-muted hover:text-comet-text rounded-2xl transition-all duration-300 hover:rotate-12 active:scale-95"
                title="Reset all filters"
                aria-label="Reset all filters"
              >
                <X size={18} strokeWidth={2.5} aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
