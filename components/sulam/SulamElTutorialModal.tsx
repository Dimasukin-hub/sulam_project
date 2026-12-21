'use client';

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BookOpen, ChevronLeft, ChevronRight, X } from 'lucide-react';

export interface AnchoredTourStep {
  id: string;
  targetSelector: string;
  badge: string;
  title: string;
  description: string;
  preferredPlacement?: 'top' | 'bottom';
}

interface SulamAnchoredTourProps {
  isOpen: boolean;
  paused?: boolean;
  steps: AnchoredTourStep[];
  onClose: () => void;
  resetKey?: string | number;
}

interface TargetBox {
  top: number;
  left: number;
  width: number;
  height: number;
}

export default function SulamAnchoredTour({
  isOpen,
  paused = false,
  steps,
  onClose,
  resetKey,
}: SulamAnchoredTourProps) {
  const [mounted, setMounted] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [targetBox, setTargetBox] = useState<TargetBox | null>(null);
  const [popoverSize, setPopoverSize] = useState<{ width: number; height: number }>({
    width: 340,
    height: 210,
  });
  const popoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (isOpen) {
      setStepIndex(0);
    }
  }, [isOpen, resetKey]);

  const safeIndex = Math.min(stepIndex, Math.max(0, steps.length - 1));
  const currentStep = steps[safeIndex];

  const measureTarget = useCallback(() => {
    if (!isOpen || paused || !currentStep) {
      setTargetBox(null);
      return;
    }
    const el = document.querySelector(currentStep.targetSelector) as HTMLElement | null;
    if (!el) {
      setTargetBox(null);
      return;
    }
    const rect = el.getBoundingClientRect();
    setTargetBox({
      top: rect.top,
      left: rect.left,
      width: rect.width,
      height: rect.height,
    });
  }, [isOpen, currentStep]);

  useEffect(() => {
    if (!isOpen || paused || !currentStep) return;
    const el = document.querySelector(currentStep.targetSelector) as HTMLElement | null;
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
    }
    const rafId = requestAnimationFrame(measureTarget);
    const t1 = window.setTimeout(measureTarget, 180);
    const t2 = window.setTimeout(measureTarget, 380);
    return () => {
      cancelAnimationFrame(rafId);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [isOpen, paused, currentStep, safeIndex, measureTarget]);

  useEffect(() => {
    if (!isOpen || paused) return;
    window.addEventListener('resize', measureTarget);
    window.addEventListener('scroll', measureTarget, true);
    return () => {
      window.removeEventListener('resize', measureTarget);
      window.removeEventListener('scroll', measureTarget, true);
    };
  }, [isOpen, paused, measureTarget]);

  useLayoutEffect(() => {
    if (!isOpen || paused || !popoverRef.current) return;
    const rect = popoverRef.current.getBoundingClientRect();
    if (
      Math.abs(rect.width - popoverSize.width) > 2 ||
      Math.abs(rect.height - popoverSize.height) > 2
    ) {
      setPopoverSize({ width: rect.width, height: rect.height });
    }
  }, [isOpen, paused, safeIndex, currentStep?.description, popoverSize.width, popoverSize.height]);

  if (!mounted || !isOpen || paused || !currentStep || typeof document === 'undefined') {
    return null;
  }

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const pad = 12;
  const gap = 14;
  const boxWidth = Math.min(360, vw - pad * 2);
  const boxHeight = popoverSize.height || 200;

  let placement: 'top' | 'bottom' = currentStep.preferredPlacement || 'top';
  let topPos = Math.max(pad, (vh - boxHeight) / 2);
  let leftPos = Math.max(pad, (vw - boxWidth) / 2);
  let arrowLeft = boxWidth / 2;

  if (targetBox) {
    const spaceAbove = targetBox.top - pad;
    const spaceBelow = vh - (targetBox.top + targetBox.height) - pad;

    if (placement === 'top' && spaceAbove < boxHeight + gap && spaceBelow > spaceAbove) {
      placement = 'bottom';
    } else if (placement === 'bottom' && spaceBelow < boxHeight + gap && spaceAbove > spaceBelow) {
      placement = 'top';
    }

    const rawTop =
      placement === 'top'
        ? targetBox.top - boxHeight - gap
        : targetBox.top + targetBox.height + gap;

    topPos = Math.min(Math.max(pad, rawTop), Math.max(pad, vh - boxHeight - pad));

    const targetCenterX = targetBox.left + targetBox.width / 2;
    const rawLeft = targetCenterX - boxWidth / 2;
    leftPos = Math.min(Math.max(pad, rawLeft), Math.max(pad, vw - boxWidth - pad));
    arrowLeft = Math.min(Math.max(22, targetCenterX - leftPos), boxWidth - 22);
  }

  const isFirst = safeIndex === 0;
  const isLast = safeIndex === steps.length - 1;

  return createPortal(
    <>
      {/* Non-blocking target highlight ring (Mode Bebas / Interaktif) */}
      {targetBox && targetBox.width > 0 && targetBox.height > 0 && (
        <div
          aria-hidden="true"
          className="fixed pointer-events-none z-[155] rounded-xl ring-2 ring-emerald-500 dark:ring-emerald-400 shadow-[0_0_0_4px_rgba(16,185,129,0.22)] transition-all duration-200"
          style={{
            top: targetBox.top - 3,
            left: targetBox.left - 3,
            width: targetBox.width + 6,
            height: targetBox.height + 6,
          }}
        />
      )}

      {/* Anchored Popover Tooltip */}
      <div
        ref={popoverRef}
        role="dialog"
        aria-label={currentStep.title}
        onClick={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
        style={{
          top: topPos,
          left: leftPos,
          width: boxWidth,
        }}
        className="fixed z-[160] pointer-events-auto rounded-2xl bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border border-slate-200/90 dark:border-slate-700 shadow-2xl p-4 transition-all duration-200 animate-in fade-in zoom-in-95"
      >
        {/* Caret / Arrow pointing to target */}
        {targetBox && (
          <div
            aria-hidden="true"
            style={{ left: arrowLeft - 6 }}
            className={`absolute w-3 h-3 rotate-45 bg-white dark:bg-slate-900 ${
              placement === 'top'
                ? '-bottom-[7px] border-r border-b border-slate-200/90 dark:border-slate-700'
                : '-top-[7px] border-l border-t border-slate-200/90 dark:border-slate-700'
            }`}
          />
        )}

        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
              <BookOpen className="w-3 h-3" />
              {currentStep.badge}
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 leading-none">
                {safeIndex + 1}/{steps.length}
              </span>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup tutorial"
                title="Tutup tutorial"
                className="inline-flex items-center justify-center w-6 h-6 rounded-lg text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <h4 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white leading-snug">
            {currentStep.title}
          </h4>

          <p className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-300 leading-relaxed text-justify">
            {currentStep.description}
          </p>

          {/* Footer: step dots + Prev / Next or Close at bottom-right */}
          <div className="pt-1.5 flex items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-1.5">
              {steps.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setStepIndex(idx)}
                  aria-label={`Tahap ${idx + 1}`}
                  className="p-0 m-0 border-0 bg-transparent inline-flex items-center justify-center leading-none shrink-0 cursor-pointer"
                >
                  <span
                    className={`block h-1.5 rounded-full transition-all ${
                      idx === safeIndex
                        ? 'w-4 bg-emerald-600 dark:bg-emerald-400'
                        : idx < safeIndex
                        ? 'w-1.5 bg-emerald-400/70 dark:bg-emerald-700'
                        : 'w-1.5 bg-slate-200 dark:bg-slate-700 hover:bg-slate-300'
                    }`}
                  />
                </button>
              ))}
            </div>

            <div className="flex items-center justify-end gap-1.5 ml-auto">
              <button
                type="button"
                disabled={isFirst}
                onClick={() => setStepIndex((p) => Math.max(0, p - 1))}
                className="inline-flex items-center gap-0.5 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-bold hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-3 h-3" />
                <span>Prev</span>
              </button>

              {!isLast ? (
                <button
                  type="button"
                  onClick={() => setStepIndex((p) => Math.min(steps.length - 1, p + 1))}
                  className="inline-flex items-center gap-0.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold shadow-xs transition-colors cursor-pointer"
                >
                  <span>Next</span>
                  <ChevronRight className="w-3 h-3" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex items-center px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold shadow-xs transition-colors cursor-pointer"
                >
                  Close
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </>,
    document.body
  );
}
