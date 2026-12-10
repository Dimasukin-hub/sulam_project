'use client';

import { useEffect, useState, CSSProperties, RefObject } from 'react';

interface UseMobileDropdownStyleOptions {
  widthPx: number;
  align?: 'left' | 'right';
  maxHeightPx?: number;
}

/**
 * Compute a viewport-clamped `position: fixed` style on mobile viewports (< 640px)
 * so dropdown popovers and month pickers never clip off the left or right screen edges.
 * Returns `undefined` on desktop (`>= 640px`) so Tailwind `sm:` classes take over.
 */
export function useMobileDropdownStyle(
  isOpen: boolean,
  triggerRef: RefObject<HTMLElement | null>,
  { widthPx, align = 'left', maxHeightPx = 340 }: UseMobileDropdownStyleOptions
): CSSProperties | undefined {
  const [style, setStyle] = useState<CSSProperties | undefined>(undefined);

  useEffect(() => {
    if (!isOpen) {
      setStyle(undefined);
      return;
    }

    const update = () => {
      if (typeof window === 'undefined' || window.innerWidth >= 640) {
        setStyle(undefined);
        return;
      }
      const el = triggerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const clampedW = Math.min(widthPx, vw - 24);
      const rawLeft = align === 'right' ? rect.right - clampedW : rect.left;
      const clampedLeft = Math.max(12, Math.min(rawLeft, vw - clampedW - 12));
      const availableBelow = vh - rect.bottom - 16;
      const top =
        availableBelow >= 180
          ? rect.bottom + 6
          : Math.max(12, Math.min(rect.bottom + 6, vh - Math.min(maxHeightPx, vh - 24) - 12));

      setStyle({
        position: 'fixed',
        top,
        left: clampedLeft,
        right: 'auto',
        width: clampedW,
        maxHeight: Math.max(180, vh - top - 12),
        overflowY: 'auto',
        zIndex: 90,
      });
    };

    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update);
    };
  }, [isOpen, triggerRef, widthPx, align, maxHeightPx]);

  return style;
}

