'use client';

import React, { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { formatOrderDateIndoLong, normalizeOrderDateYmd } from '@/lib/sulamClassOptions';

const MONTH_NAMES = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

interface SulamDatePickerProps {
  value: string;
  onChange: (nextYmd: string) => void;
  disabled?: boolean;
  triggerClassName?: string;
  textAlign?: 'left' | 'center';
}

/**
 * Portal-based white calendar datepicker matching FormDropSulamView and FormRealisasiSulamView,
 * safe inside overflow-scrolling containers and modals.
 */
export default function SulamDatePicker({
  value,
  onChange,
  disabled = false,
  triggerClassName = '',
  textAlign = 'left',
}: SulamDatePickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const triggerRef = useRef<HTMLDivElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const [popupPos, setPopupPos] = useState<{ top: number; left: number; width: number } | null>(
    null
  );

  const normalizedValue = normalizeOrderDateYmd(value) || '';
  const initialDate = normalizedValue ? normalizedValue.split('-').map(Number) : null;
  const now = new Date();
  const [calYear, setCalYear] = useState<number>(initialDate?.[0] || now.getFullYear());
  const [calMonth, setCalMonth] = useState<number>(
    initialDate?.[1] ? initialDate[1] - 1 : now.getMonth()
  );

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (normalizedValue) {
      const [y, m] = normalizedValue.split('-').map(Number);
      if (y && m) {
        setCalYear(y);
        setCalMonth(m - 1);
      }
    }
  }, [normalizedValue]);

  const computePosition = useCallback(() => {
    if (!triggerRef.current || typeof window === 'undefined') return null;
    const rect = triggerRef.current.getBoundingClientRect();
    const calWidth = 256;
    const vw = window.innerWidth;
    return {
      top: rect.bottom + 6,
      left: Math.max(12, Math.min(rect.left, vw - calWidth - 12)),
      width: calWidth,
    };
  }, []);

  const updatePosition = useCallback(() => {
    const pos = computePosition();
    if (pos) setPopupPos(pos);
  }, [computePosition]);

  useLayoutEffect(() => {
    if (!isOpen) return;
    updatePosition();
  }, [isOpen, updatePosition]);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || popupRef.current?.contains(target)) {
        return;
      }
      setIsOpen(false);
    };
    const handleReposition = () => updatePosition();
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [isOpen, updatePosition]);

  const getDaysInMonth = (year: number, month: number) => new Date(year, month + 1, 0).getDate();
  const getFirstDayOfWeek = (year: number, month: number) => new Date(year, month, 1).getDay();

  const displayStr = formatOrderDateIndoLong(normalizedValue);

  const calendarPopup =
    isOpen && mounted && popupPos
      ? createPortal(
          <div
            ref={popupRef}
            style={{ top: popupPos.top, left: popupPos.left, width: popupPos.width }}
            onClick={(e) => e.stopPropagation()}
            className="fixed z-[120] p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl"
          >
            <div className="flex items-center justify-between mb-2">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (calMonth === 0) {
                    setCalMonth(11);
                    setCalYear((y) => y - 1);
                  } else {
                    setCalMonth((m) => m - 1);
                  }
                }}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4 text-slate-600 dark:text-slate-300" />
              </button>
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                {MONTH_NAMES[calMonth]} {calYear}
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (calMonth === 11) {
                    setCalMonth(0);
                    setCalYear((y) => y + 1);
                  } else {
                    setCalMonth((m) => m + 1);
                  }
                }}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4 text-slate-600 dark:text-slate-300" />
              </button>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-slate-400 mb-1">
              <span>Min</span>
              <span>Sen</span>
              <span>Sel</span>
              <span>Rab</span>
              <span>Kam</span>
              <span>Jum</span>
              <span>Sab</span>
            </div>

            <div className="grid grid-cols-7 gap-1">
              {Array.from({ length: getFirstDayOfWeek(calYear, calMonth) }).map((_, i) => (
                <div key={`empty-${i}`} />
              ))}
              {Array.from({ length: getDaysInMonth(calYear, calMonth) }).map((_, i) => {
                const dayNum = i + 1;
                const dateStr = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
                const isSelected = normalizedValue === dateStr;
                return (
                  <button
                    key={dayNum}
                    type="button"
                    onClick={() => {
                      onChange(dateStr);
                      setIsOpen(false);
                    }}
                    className={`h-7 w-7 mx-auto rounded-lg text-xs font-semibold flex items-center justify-center transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-600 text-white font-bold'
                        : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {dayNum}
                  </button>
                );
              })}
            </div>

            <div className="mt-2.5 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] font-bold">
              <button
                type="button"
                onClick={() => {
                  onChange('');
                  setIsOpen(false);
                }}
                className="text-rose-500 hover:text-rose-600 dark:text-rose-400 cursor-pointer"
              >
                Kosongkan
              </button>
              <button
                type="button"
                onClick={() => {
                  const today = new Date();
                  const y = today.getFullYear();
                  const m = String(today.getMonth() + 1).padStart(2, '0');
                  const d = String(today.getDate()).padStart(2, '0');
                  onChange(`${y}-${m}-${d}`);
                  setCalYear(y);
                  setCalMonth(today.getMonth());
                  setIsOpen(false);
                }}
                className="text-emerald-600 hover:text-emerald-700 dark:text-emerald-400 cursor-pointer"
              >
                Hari ini
              </button>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <div
        ref={triggerRef}
        onClick={() => {
          if (disabled) return;
          if (isOpen) {
            setIsOpen(false);
          } else {
            const pos = computePosition();
            if (pos) setPopupPos(pos);
            setIsOpen(true);
          }
        }}
        className={`w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border-2 border-slate-300 dark:border-slate-600 text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center justify-between shadow-2xs transition-colors ${
          disabled
            ? 'opacity-60 cursor-not-allowed'
            : 'cursor-pointer hover:border-emerald-600'
        } ${triggerClassName}`}
      >
        <span
          className={`min-h-[16px] truncate ${
            textAlign === 'center' ? 'flex-1 text-center pl-4' : ''
          }`}
        >
          {displayStr}
        </span>
        <Calendar className="w-4 h-4 text-slate-400 shrink-0 ml-2" />
      </div>
      {calendarPopup}
    </>
  );
}

