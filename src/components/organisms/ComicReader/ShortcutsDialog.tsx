'use client';

import { X, Keyboard } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useFocusTrap } from '@/hooks/useFocusTrap';

interface ShortcutsDialogProps {
  isOpen: boolean;
  onClose: () => void;
}

type ShortcutGroup = { heading: string; items: { keys: string[]; action: string }[] };

/**
 * Every binding handled by ComicReader's keydown listener. Keep this in sync
 * with the switch statement there — the sheet is the only place a reader can
 * discover these without reading source.
 */
const GROUPS: ShortcutGroup[] = [
  {
    heading: 'Navigate',
    items: [
      { keys: ['→', 'Space', 'D'], action: 'Next page (reversed in Manga RTL)' },
      { keys: ['←', 'A'], action: 'Previous page (reversed in Manga RTL)' },
      { keys: ['PageDown'], action: 'Forward 5 pages' },
      { keys: ['PageUp'], action: 'Back 5 pages' },
      { keys: ['Home'], action: 'First page' },
      { keys: ['End'], action: 'Last page' },
    ],
  },
  {
    heading: 'View',
    items: [
      { keys: ['F'], action: 'Toggle fullscreen' },
      { keys: ['+', '='], action: 'Zoom in' },
      { keys: ['-'], action: 'Zoom out' },
      { keys: ['0'], action: 'Reset zoom' },
    ],
  },
  {
    heading: 'Bookmarks',
    items: [{ keys: ['B'], action: 'Bookmark or unbookmark current page' }],
  },
];

export function ShortcutsDialog({ isOpen, onClose }: ShortcutsDialogProps) {
  const dialogRef = useFocusTrap<HTMLDivElement>(isOpen, onClose);

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="shortcuts-dialog-title"
            tabIndex={-1}
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ duration: 0.15 }}
            onClick={(e) => e.stopPropagation()}
            className="bg-comet-surface border border-comet-border rounded-2xl p-5 shadow-2xl max-w-md w-full text-comet-text flex flex-col gap-4 outline-none"
          >
            <div className="flex items-center justify-between">
              <h3
                id="shortcuts-dialog-title"
                className="text-sm font-semibold flex items-center gap-2"
              >
                <Keyboard size={16} className="text-comet-accent" aria-hidden="true" />
                Keyboard shortcuts
              </h3>
              <button
                type="button"
                onClick={onClose}
                className="p-1 touch-target text-comet-muted hover:text-comet-text rounded-lg transition-colors cursor-pointer"
                aria-label="Close"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <div className="flex flex-col gap-4 max-h-[70vh] overflow-y-auto">
              {GROUPS.map((group) => (
                <section key={group.heading} aria-labelledby={`shortcuts-${group.heading}`}>
                  <h4
                    id={`shortcuts-${group.heading}`}
                    className="text-[10px] font-black uppercase tracking-widest text-comet-muted mb-2"
                  >
                    {group.heading}
                  </h4>
                  <dl className="flex flex-col gap-1.5">
                    {group.items.map((item) => (
                      <div
                        key={item.action}
                        className="flex items-center justify-between gap-3 text-xs"
                      >
                        <dt className="text-comet-muted">{item.action}</dt>
                        <dd className="flex gap-1 shrink-0">
                          {item.keys.map((key) => (
                            <kbd
                              key={key}
                              className="px-1.5 py-0.5 rounded border border-comet-border bg-comet-surface-2 font-mono text-[10px] text-comet-text"
                            >
                              {key}
                            </kbd>
                          ))}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </section>
              ))}
            </div>

            <p className="text-[10px] text-comet-muted border-t border-comet-border pt-3">
              Press <kbd className="font-mono">?</kbd> any time to show this list.
            </p>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
