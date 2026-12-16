'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Check, Search } from 'lucide-react';

export interface SulamSelectBadge {
  text: string;
  tone?: 'emerald' | 'teal';
}

export type SulamSelectOption =
  | string
  | { value: string; label: string; badge?: string; badges?: SulamSelectBadge[] };

interface SulamSelectDropdownProps {
  value: string;
  options: SulamSelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
  accent?: 'emerald' | 'teal';
  disabled?: boolean;
  triggerClassName?: string;
}

/**
 * Custom select dropdown with aligned rotating ChevronDown, click-outside auto-close,
 * and optional search filter for long option lists such as Lokasi.
 */
export default function SulamSelectDropdown({
  value,
  options,
  onChange,
  placeholder = 'Pilih...',
  searchable = false,
  searchPlaceholder = 'Cari...',
  accent = 'emerald',
  disabled = false,
  triggerClassName,
}: SulamSelectDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [menuStyle, setMenuStyle] = useState<{
    top: number;
    left: number;
    width: number;
    openUpward: boolean;
  } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const updateMenuPosition = useCallback(() => {
    if (!triggerRef.current || typeof window === 'undefined') return;
    const rect = triggerRef.current.getBoundingClientRect();
    const estHeight = searchable ? 260 : 216;
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const openUpward = spaceBelow < estHeight && spaceAbove > spaceBelow;
    setMenuStyle({
      top: openUpward ? rect.top - 6 : rect.bottom + 6,
      left: rect.left,
      width: rect.width,
      openUpward,
    });
  }, [searchable]);

  useEffect(() => {
    if (!isOpen) {
      setQuery('');
      setMenuStyle(null);
      return;
    }
    updateMenuPosition();
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        (!menuRef.current || !menuRef.current.contains(target))
      ) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    const handleReposition = () => updateMenuPosition();
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [isOpen, updateMenuPosition]);

  const normalizedOptions = options.map((opt) => {
    if (typeof opt === 'string') {
      return { value: opt, label: opt, badgeList: [] as SulamSelectBadge[] };
    }
    const badgeList: SulamSelectBadge[] = [];
    if (opt.badges && opt.badges.length > 0) {
      badgeList.push(...opt.badges);
    } else if (opt.badge) {
      badgeList.push({ text: opt.badge, tone: accent });
    }
    return { value: opt.value, label: opt.label, badgeList };
  });

  const selectedOption = normalizedOptions.find((opt) => opt.value === value);

  const filteredOptions =
    searchable && query.trim()
      ? normalizedOptions.filter((opt) =>
          opt.label.toLowerCase().includes(query.trim().toLowerCase())
        )
      : normalizedOptions;

  const focusRing =
    accent === 'teal'
      ? 'focus:ring-teal-500 border-teal-500/70'
      : 'focus:ring-emerald-500 border-emerald-500/70';
  const activeText =
    accent === 'teal'
      ? 'text-teal-700 dark:text-teal-400'
      : 'text-emerald-700 dark:text-emerald-400';
  const activeRow =
    accent === 'teal'
      ? 'bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 font-bold'
      : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-bold';
  const hoverRow =
    accent === 'teal'
      ? 'hover:bg-teal-50/70 dark:hover:bg-teal-950/30'
      : 'hover:bg-emerald-50/70 dark:hover:bg-emerald-950/30';

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setIsOpen((prev) => !prev)}
        className={`relative w-full pl-3.5 pr-9 rounded-xl text-xs text-left flex items-center justify-between transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 ${
          triggerClassName || 'py-2 bg-slate-50 dark:bg-slate-800 border'
        } ${
          isOpen
            ? focusRing
            : 'border-slate-200 dark:border-slate-700 focus:ring-emerald-500'
        }`}
      >
        <span
          className={`truncate min-h-[16px] ${
            selectedOption
              ? 'font-bold text-slate-900 dark:text-slate-100'
              : 'text-slate-400 font-normal'
          }`}
        >
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown
          className={`w-4 h-4 shrink-0 absolute right-3 top-1/2 -translate-y-1/2 transition-transform duration-200 ${
            isOpen ? `rotate-180 ${activeText}` : 'text-slate-400'
          }`}
        />
      </button>

      {isOpen &&
        menuStyle &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            style={{
              position: 'fixed',
              top: menuStyle.top,
              left: menuStyle.left,
              width: menuStyle.width,
              transform: menuStyle.openUpward ? 'translateY(-100%)' : undefined,
            }}
            className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl z-[120] overflow-hidden animate-in fade-in zoom-in-95 duration-100"
          >
            {searchable && (
              <div className="p-2 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={searchPlaceholder}
                    autoFocus
                    className="w-full pl-8 pr-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
              </div>
            )}

            <div className="max-h-52 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {filteredOptions.length === 0 ? (
                <div className="px-3 py-3 text-center text-xs text-slate-400">
                  Data tidak ditemukan
                </div>
              ) : (
                filteredOptions.map((opt) => {
                  const isSelected = opt.value === value;
                  return (
                    <button
                      key={opt.value || '__empty__'}
                      type="button"
                      onClick={() => {
                        onChange(opt.value);
                        setIsOpen(false);
                      }}
                      className={`w-full px-3.5 py-2 text-left text-xs flex items-center justify-between transition-colors cursor-pointer ${
                        isSelected
                          ? activeRow
                          : `text-slate-700 dark:text-slate-300 ${hoverRow}`
                      }`}
                    >
                      <span className="truncate">{opt.label}</span>
                      <span className="flex items-center gap-1.5 shrink-0">
                        {opt.badgeList.map((b, bIdx) => (
                          <span
                            key={`${b.text}-${bIdx}`}
                            className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold border ${
                              b.tone === 'teal'
                                ? 'bg-teal-100 dark:bg-teal-950/70 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-800'
                                : 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                            }`}
                          >
                            {b.text}
                          </span>
                        ))}
                        {isSelected && <Check className={`w-3.5 h-3.5 shrink-0 ${activeText}`} />}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
