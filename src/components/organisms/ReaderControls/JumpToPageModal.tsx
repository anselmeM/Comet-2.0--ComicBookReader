'use client';

import React from 'react';

import { AnimatePresence, motion } from 'framer-motion';
import { Hash, X } from 'lucide-react';

interface JumpToPageModalProps {
  isOpen: boolean;
  totalPages: number;
  inputValue: string;
  onInputChange: (value: string) => void;
  onSubmit: React.FormEventHandler<HTMLFormElement>;
  onClose: () => void;
  onJumpToStart: () => void;
  onJumpToMiddle: () => void;
  onJumpToEnd: () => void;
}

export function JumpToPageModal({
  isOpen,
  totalPages,
  inputValue,
  onInputChange,
  onSubmit,
  onClose,
  onJumpToStart,
  onJumpToMiddle,
  onJumpToEnd,
}: JumpToPageModalProps) {
  return (
    <>
      <AnimatePresence>
        {isOpen && (
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
            onClick={onClose}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              transition={{ duration: 0.15 }}
              onClick={(event) => event.stopPropagation()}
              className="bg-comet-surface border border-comet-border rounded-2xl p-5 shadow-2xl max-w-xs w-full text-comet-text flex flex-col gap-4 pointer-events-auto"
              role="dialog"
              aria-modal="true"
              aria-labelledby="jump-modal-title"
            >
              <div className="flex items-center justify-between">
                <h3 id="jump-modal-title" className="text-sm font-semibold flex items-center gap-2">
                  <Hash size={16} className="text-comet-accent" />
                  Jump to Page
                </h3>
                <button
                  type="button"
                  onClick={onClose}
                  className="p-1 touch-target text-comet-muted hover:text-comet-text rounded-lg transition-colors cursor-pointer"
                  aria-label="Close"
                >
                  <X size={16} />
                </button>
              </div>

              <form onSubmit={onSubmit} className="flex flex-col gap-3">
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    max={Math.max(1, totalPages)}
                    value={inputValue}
                    onChange={(event) => onInputChange(event.target.value)}
                    autoFocus
                    placeholder={`1 - ${totalPages}`}
                    className="w-full bg-comet-surface-2 border border-comet-border rounded-xl px-3 py-2 text-comet-text focus:outline-none focus:border-comet-accent focus:ring-1 focus:ring-comet-accent text-center font-mono font-bold text-lg"
                  />
                </div>

                <div className="flex items-center justify-between gap-1 text-xs">
                  <button
                    type="button"
                    onClick={onJumpToStart}
                    className="px-2 py-1 bg-comet-surface-2 hover:bg-comet-surface-3 rounded-lg text-comet-muted hover:text-comet-text transition-colors flex-1 text-center font-mono cursor-pointer"
                  >
                    Start (1)
                  </button>
                  <button
                    type="button"
                    onClick={onJumpToMiddle}
                    className="px-2 py-1 bg-comet-surface-2 hover:bg-comet-surface-3 rounded-lg text-comet-muted hover:text-comet-text transition-colors flex-1 text-center font-mono cursor-pointer"
                  >
                    Mid ({Math.floor(totalPages / 2) + 1})
                  </button>
                  <button
                    type="button"
                    onClick={onJumpToEnd}
                    className="px-2 py-1 bg-comet-surface-2 hover:bg-comet-surface-3 rounded-lg text-comet-muted hover:text-comet-text transition-colors flex-1 text-center font-mono cursor-pointer"
                  >
                    End ({totalPages})
                  </button>
                </div>

                <div className="flex items-center gap-2 mt-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="flex-1 px-3 py-2 rounded-xl text-xs font-medium text-comet-muted hover:text-comet-text hover:bg-comet-surface-2 transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="flex-1 px-3 py-2 rounded-xl text-xs font-medium bg-comet-accent text-white hover:bg-comet-accent/90 transition-colors shadow-md shadow-comet-accent/20 cursor-pointer font-semibold"
                  >
                    Go
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
