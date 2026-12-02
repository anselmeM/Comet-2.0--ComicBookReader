'use client';

import { useEffect, useRef } from 'react';

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])';

/**
 * Shared modal/drawer focus management.
 *
 * Overlays that merely render on top of the page are invisible to keyboard and
 * screen-reader users: focus stays on the trigger behind the overlay, Tab walks
 * the page underneath it, and Escape does nothing. This hook gives every
 * overlay the same behaviour PremiumModal proved out:
 *
 *   - moves focus into the container when it opens,
 *   - wraps Tab / Shift+Tab within it,
 *   - closes on Escape,
 *   - restores focus to the trigger on close,
 *   - optionally locks body scroll while open.
 *
 * Attach the returned ref to the panel and give it `tabIndex={-1}`.
 */
export function useFocusTrap<T extends HTMLElement = HTMLDivElement>(
  isOpen: boolean,
  onClose: () => void,
  { lockScroll = true }: { lockScroll?: boolean } = {},
) {
  const containerRef = useRef<T>(null);
  const lastFocusedRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    lastFocusedRef.current = document.activeElement as HTMLElement | null;
    const id = requestAnimationFrame(() => containerRef.current?.focus());
    return () => {
      cancelAnimationFrame(id);
      lastFocusedRef.current?.focus?.();
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !lockScroll) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [isOpen, lockScroll]);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (e.key !== 'Tab') return;

      const focusables = containerRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR);
      if (!focusables || focusables.length === 0) return;

      const first = focusables[0];
      const last = focusables[focusables.length - 1];

      if (
        e.shiftKey &&
        (document.activeElement === first || document.activeElement === containerRef.current)
      ) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  return containerRef;
}
