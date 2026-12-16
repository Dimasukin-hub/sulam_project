'use client';

import React, { useState, useRef } from 'react';
import { User, ChevronDown } from 'lucide-react';
import { useMobileDropdownStyle } from '@/lib/useMobileDropdownStyle';

interface SulamPenginputFilterProps {
  options: string[];
  selected: string[];
  onChange: (next: string[]) => void;
}

/**
 * Multi-select checklist dropdown for filtering Master Sulam tables by `Nama Penginput`,
 * placed directly to the right of the Wilayah filter button.
 */
export default function SulamPenginputFilter({
  options,
  selected,
  onChange,
}: SulamPenginputFilterProps) {
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const mobileStyle = useMobileDropdownStyle(isOpen, triggerRef, {
    widthPx: 224,
    align: 'right',
  });

  const allOptions = Array.from(new Set([...options, ...selected]))
    .map((v) => v.trim())
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b, 'id'));

  const handleToggle = (name: string) => {
    if (selected.includes(name)) {
      onChange(selected.filter((item) => item !== name));
    } else {
      onChange([...selected, name]);
    }
  };

  const getButtonLabel = () => {
    if (selected.length === 0) return 'Nama Penginput';
    if (selected.length === 1) return selected[0];
    return `${selected.length} Penginput Dipilih`;
  };

  return (
    <div className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors shadow-2xs cursor-pointer"
      >
        <User className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
        <span className="max-w-[140px] truncate">{getButtonLabel()}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 transition-transform duration-200 shrink-0 ${
            isOpen ? 'rotate-180 text-emerald-600' : 'text-slate-400'
          }`}
        />
      </button>

      {isOpen && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setIsOpen(false)} />
          <div
            style={mobileStyle}
            className="absolute left-0 sm:left-auto sm:right-0 mt-2 w-56 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-xl p-2 z-50 animate-in fade-in zoom-in-95 duration-150"
          >
            <button
              type="button"
              onClick={() => onChange([])}
              className="w-full flex items-center justify-between px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-700/50 rounded-lg transition-colors cursor-pointer"
            >
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Semua Penginput
              </span>
              <span
                className={`w-2.5 h-2.5 rounded-full transition-all ${
                  selected.length === 0
                    ? 'bg-emerald-500 ring-2 ring-emerald-200 dark:ring-emerald-900/50 scale-110'
                    : 'bg-slate-200 dark:bg-slate-600'
                }`}
              />
            </button>
            <div className="my-1 border-t border-slate-100 dark:border-slate-700" />
            <div className="max-h-56 overflow-y-auto space-y-0.5">
              {allOptions.length === 0 ? (
                <div className="px-3 py-2 text-[11px] text-slate-400 text-center">
                  Belum ada data penginput
                </div>
              ) : (
                allOptions.map((name) => {
                  const isSelected = selected.includes(name);
                  return (
                    <button
                      key={name}
                      type="button"
                      onClick={() => handleToggle(name)}
                      className="w-full flex items-center justify-between gap-2 px-3 py-1.5 text-left hover:bg-slate-50 dark:hover:bg-slate-700/50 rounded-lg transition-colors cursor-pointer"
                    >
                      <span className="text-xs text-slate-700 dark:text-slate-300 font-medium truncate">
                        {name}
                      </span>
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 transition-all ${
                          isSelected
                            ? 'bg-emerald-500 ring-2 ring-emerald-200 dark:ring-emerald-900/50 scale-110'
                            : 'bg-slate-200 dark:bg-slate-600'
                        }`}
                      />
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
