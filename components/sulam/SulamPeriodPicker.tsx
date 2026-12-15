'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Calendar, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { SulamPeriodRange } from '@/lib/sulamClassOptions';
import { useMobileDropdownStyle } from '@/lib/useMobileDropdownStyle';

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

interface SulamPeriodPickerProps {
  value: SulamPeriodRange | null;
  onChange: (next: SulamPeriodRange | null) => void;
  variant?: 'banner' | 'surface';
  align?: 'left' | 'right';
  emptyLabel?: string;
}

/**
 * Filter Periode Tahun & Rentang Bulan (default non-aktif/null).
 * Footer kiri: Reset | Footer kanan: Terapkan.
 */
export default function SulamPeriodPicker({
  value,
  onChange,
  variant = 'surface',
  align = 'right',
  emptyLabel = 'Semua Bulan',
}: SulamPeriodPickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [displayYear, setDisplayYear] = useState<number>(() => value?.year || new Date().getFullYear());
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const mobileStyle = useMobileDropdownStyle(isOpen, triggerRef, { widthPx: 288, align });

  useEffect(() => {
    if (value?.year) setDisplayYear(value.year);
  }, [value?.year]);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [isOpen]);

  const formatTriggerLabel = () => {
    if (!value) return emptyLabel;
    const s = Math.min(value.startMonth, value.endMonth);
    const e = Math.max(value.startMonth, value.endMonth);
    if (s === e) {
      return `${SHORT_MONTHS[s]} ${value.year}`;
    }
    return `${SHORT_MONTHS[s]} – ${SHORT_MONTHS[e]} ${value.year}`;
  };

  const handleMonthClick = (monthIdx: number) => {
    if (!value || value.startMonth !== value.endMonth || value.year !== displayYear) {
      onChange({ year: displayYear, startMonth: monthIdx, endMonth: monthIdx });
    } else {
      const first = value.startMonth;
      onChange({
        year: displayYear,
        startMonth: Math.min(first, monthIdx),
        endMonth: Math.max(first, monthIdx),
      });
    }
  };

  const handleReset = () => {
    onChange(null);
    setIsOpen(false);
  };

  const handleTerapkan = () => {
    setIsOpen(false);
  };

  const triggerClasses =
    variant === 'banner'
      ? 'inline-flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl text-xs font-bold bg-white/10 hover:bg-white/20 text-white backdrop-blur-xs transition-colors border border-white/20 cursor-pointer whitespace-nowrap'
      : `inline-flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl text-xs font-bold transition-colors border cursor-pointer whitespace-nowrap ${
          value
            ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-400 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200'
            : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
        }`;

  return (
    <div ref={containerRef} className={`relative ${isOpen ? 'z-50' : 'z-20'}`}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className={triggerClasses}
        aria-expanded={isOpen}
        title="Filter Periode Tahun & Rentang Bulan"
      >
        <span className="inline-flex items-center gap-1.5">
          <Calendar className="w-3.5 h-3.5 shrink-0 opacity-90" />
          <span>{formatTriggerLabel()}</span>
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 transition-transform duration-200 ${
            isOpen ? 'rotate-180' : 'rotate-0'
          }`}
        />
      </button>

      {isOpen && (
        <div
          style={mobileStyle}
          className={`absolute top-full mt-1.5 w-72 p-3.5 rounded-2xl bg-[#1e2330] text-white border border-slate-700/80 shadow-2xl z-[80] animate-in fade-in zoom-in-95 duration-100 ${
            align === 'left' ? 'left-0' : 'right-0'
          }`}
        >
          {/* Navigasi Tahun */}
          <div className="flex items-center justify-between px-2 mb-2">
            <button
              type="button"
              onClick={() => setDisplayYear((y) => y - 1)}
              className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
              title="Tahun Sebelumnya"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-sm font-bold tracking-tight text-white">{displayYear}</span>
            <button
              type="button"
              onClick={() => setDisplayYear((y) => y + 1)}
              className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
              title="Tahun Berikutnya"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Grid 12 Bulan */}
          <div className="grid grid-cols-3 gap-1.5 my-2">
            {SHORT_MONTHS.map((label, mIdx) => {
              const isSelectedYear = value && value.year === displayYear;
              const s = isSelectedYear ? Math.min(value.startMonth, value.endMonth) : -1;
              const e = isSelectedYear ? Math.max(value.startMonth, value.endMonth) : -1;
              const isStart = Boolean(isSelectedYear && mIdx === s);
              const isEnd = Boolean(isSelectedYear && mIdx === e);
              const inRange = Boolean(isSelectedYear && mIdx >= s && mIdx <= e);

              let btnClass = 'text-slate-300 hover:bg-slate-800/80 hover:text-white';
              if (isStart || isEnd) {
                btnClass = 'bg-emerald-600 text-white font-black shadow-xs';
              } else if (inRange) {
                btnClass = 'bg-emerald-600/30 text-emerald-300 font-bold';
              }

              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => handleMonthClick(mIdx)}
                  className={`py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${btnClass}`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {/* Footer: Kiri Reset | Kanan Terapkan */}
          <div className="pt-2 border-t border-slate-700/60 flex items-center justify-between text-xs">
            <button
              type="button"
              onClick={handleReset}
              className="text-rose-400 hover:text-rose-300 font-semibold cursor-pointer"
            >
              Reset
            </button>
            <button
              type="button"
              onClick={handleTerapkan}
              className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer"
            >
              Terapkan
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
