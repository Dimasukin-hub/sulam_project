'use client';

import React, { useRef, useCallback } from 'react';

interface UmurForcingSliderProps {
  minVal: number;
  maxVal: number;
  onChange: (nextMin: number, nextMax: number) => void;
}

const MIN_AGE = -12;
const MAX_AGE = 0;
const TOTAL_SPAN = MAX_AGE - MIN_AGE; // 12

/**
 * Dual-handle range volume slider untuk Filter Umur Forcing (-12 s.d. 0).
 * Menggunakan pointer drag handler & `.range-slider-thumb` bergaya Dashboard Labita
 * agar klik/geser di titik mana pun terasa mulus.
 */
export default function UmurForcingSlider({ minVal, maxVal, onChange }: UmurForcingSliderProps) {
  const rangeRef = useRef<[number, number]>([minVal, maxVal]);
  rangeRef.current = [minVal, maxVal];

  const leftPct = ((minVal - MIN_AGE) / TOTAL_SPAN) * 100;
  const widthPct = ((maxVal - minVal) / TOTAL_SPAN) * 100;
  const isDefaultInactive = minVal <= MIN_AGE && maxVal >= MAX_AGE;

  const handleTrackPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0) return;
      if ((e.target as HTMLElement).tagName === 'INPUT') return;
      e.preventDefault();

      const rect = e.currentTarget.getBoundingClientRect();
      if (!rect.width) return;

      const calcValueFromX = (clientX: number) => {
        const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
        return Math.round(MIN_AGE + ratio * TOTAL_SPAN);
      };

      const initialVal = calcValueFromX(e.clientX);
      const current = rangeRef.current;

      let targetHandle: 'start' | 'end';
      if (initialVal < current[0]) {
        targetHandle = 'start';
      } else if (initialVal > current[1]) {
        targetHandle = 'end';
      } else {
        const distStart = Math.abs(initialVal - current[0]);
        const distEnd = Math.abs(current[1] - initialVal);
        targetHandle = distStart <= distEnd ? 'start' : 'end';
      }

      const applyVal = (rawVal: number) => {
        const [curMin, curMax] = rangeRef.current;
        if (targetHandle === 'start') {
          const nextMin = Math.max(MIN_AGE, Math.min(rawVal, curMax));
          if (nextMin !== curMin) onChange(nextMin, curMax);
        } else {
          const nextMax = Math.min(MAX_AGE, Math.max(rawVal, curMin));
          if (nextMax !== curMax) onChange(curMin, nextMax);
        }
      };

      applyVal(initialVal);

      const onPointerMove = (moveEvent: PointerEvent) => {
        applyVal(calcValueFromX(moveEvent.clientX));
      };

      const onPointerUp = () => {
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        window.removeEventListener('pointercancel', onPointerUp);
      };

      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
      window.addEventListener('pointercancel', onPointerUp);
    },
    [onChange]
  );

  return (
    <div className="flex flex-col gap-1 min-w-[215px] sm:min-w-[240px]">
      <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
        <span className="text-slate-600 dark:text-slate-300">Umur Forcing</span>
        <span
          className={`px-2 py-0.5 rounded-md font-mono text-[10.5px] transition-colors ${
            isDefaultInactive
              ? 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
              : 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-300/60 dark:border-emerald-700/60'
          }`}
        >
          {isDefaultInactive ? 'Semua' : minVal === maxVal ? `${minVal}` : `${minVal} s.d. ${maxVal}`}
        </span>
      </div>

      <div
        onPointerDown={handleTrackPointerDown}
        className="relative flex items-center w-full h-7 select-none cursor-pointer group touch-none"
      >
        {/* Base Track */}
        <div className="absolute left-0 right-0 h-2 group-hover:h-2.5 transition-all bg-slate-200 dark:bg-slate-700 rounded-full" />

        {/* Active Highlighted Range Bar */}
        <div
          className={`absolute h-2 group-hover:h-2.5 transition-all rounded-full shadow-xs pointer-events-none ${
            isDefaultInactive
              ? 'bg-slate-400/70 dark:bg-slate-500/70'
              : 'bg-gradient-to-r from-emerald-500 via-[#00873D] to-teal-500'
          }`}
          style={{
            left: `${leftPct}%`,
            width: `${widthPct}%`,
          }}
        />

        {/* Min Thumb */}
        <input
          type="range"
          aria-label="Minimum Umur Forcing"
          min={MIN_AGE}
          max={MAX_AGE}
          step={1}
          value={minVal}
          onChange={(e) => {
            const v = Math.max(MIN_AGE, Math.min(Number(e.target.value), maxVal));
            if (v !== minVal) onChange(v, maxVal);
          }}
          className={`range-slider-thumb absolute left-0 right-0 w-full appearance-none bg-transparent pointer-events-none focus:outline-none ${
            minVal > -6 ? 'z-30' : 'z-20'
          }`}
        />

        {/* Max Thumb */}
        <input
          type="range"
          aria-label="Maksimum Umur Forcing"
          min={MIN_AGE}
          max={MAX_AGE}
          step={1}
          value={maxVal}
          onChange={(e) => {
            const v = Math.min(MAX_AGE, Math.max(Number(e.target.value), minVal));
            if (v !== maxVal) onChange(minVal, v);
          }}
          className={`range-slider-thumb absolute left-0 right-0 w-full appearance-none bg-transparent pointer-events-none focus:outline-none ${
            minVal > -6 ? 'z-20' : 'z-30'
          }`}
        />
      </div>

      <div className="flex items-center justify-between text-[9.5px] font-mono text-slate-400 px-0.5">
        <span>-12</span>
        <span>-6</span>
        <span>0</span>
      </div>
    </div>
  );
}
