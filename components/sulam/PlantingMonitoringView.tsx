'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
} from 'recharts';
import {
  BarChart3,
  Check,
  ChevronDown,
  ClipboardList,
  Filter,
  MapPin,
  PieChart as PieChartIcon,
  Sprout,
  Truck,
} from 'lucide-react';
import { useTheme } from '@/components/ThemeProvider';
import { SulamPeriodRange } from '@/lib/sulamClassOptions';
import SulamPeriodPicker from '@/components/sulam/SulamPeriodPicker';
import SulamSelectDropdown from '@/components/sulam/SulamSelectDropdown';
import UmurForcingSlider from '@/components/sulam/UmurForcingSlider';

const WILAYAH_LIST = ['AW01', 'AW02', 'AW03', 'AW04', 'AW05', 'AW06', 'AW07'];

interface ProgressRegionMetrics {
  sulamRit: number;
  dropRit: number;
  orderRit: number;
  pctSulam: number;
  pctDrop: number;
  pctOrder: number;
}

interface DonutSlice {
  name: string;
  rit: number;
  pct: number;
  color: string;
}

interface OrderListItem {
  id: number;
  lokasi: string;
  wilayah: string;
  tglOrder: string;
  jenisBB: string;
  jmlOrder: number;
  real: number | null;
  pct: number | null;
  umurForcing: number | null;
}

interface LokasiWilayahRow {
  id: number;
  lokasi: string;
  drop: number;
  umurForcing: number | null;
  jmlBtg: number | null;
  realSulamBtg: number | null;
  sisaSaldoBtg: number | null;
}

interface WilayahTableGroup {
  kode: string;
  wilayah: string;
  rows: LokasiWilayahRow[];
}

function formatNumId(val: number | null | undefined, maxDecimals = 1): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '-';
  return Number(val).toLocaleString('id-ID', {
    maximumFractionDigits: maxDecimals,
  });
}

function formatIntOrDecimalBtg(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '-';
  return Number(val).toLocaleString('id-ID', {
    maximumFractionDigits: 1,
  });
}

function formatUmurForcingVal(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '-';
  return String(Math.round(val));
}

function formatUiDateDDMMYYYY(val: string | null | undefined): string {
  const s = String(val ?? '').trim();
  if (!s || s === '-') return s;
  if (/^\d{2}-\d{2}-\d{4}$/.test(s)) return s;
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
    const [y, m, d] = s.slice(0, 10).split('-');
    return `${d}-${m}-${y}`;
  }
  const dt = new Date(s);
  if (!isNaN(dt.getTime())) {
    const d = String(dt.getUTCDate()).padStart(2, '0');
    const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const y = dt.getUTCFullYear();
    return `${d}-${m}-${y}`;
  }
  return s;
}

const DailyDropDonutTooltip = ({ active, payload }: any) => {
  if (!active || !payload || !payload.length) return null;
  const item = payload[0]?.payload || {};
  return (
    <div className="bg-slate-900 text-white px-3 py-2 rounded-xl shadow-xl border border-slate-700 text-[11px] pointer-events-none z-50 min-w-[165px]">
      <div className="flex items-center gap-1.5 font-extrabold text-slate-100 pb-1 border-b border-slate-700/80">
        <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: item.color || '#3b82f6' }} />
        <span className="truncate max-w-[160px]">{item.name || '-'}</span>
      </div>
      <div className="flex items-center justify-between gap-3 pt-1 font-bold">
        <span className="text-slate-400">Drop:</span>
        <span className="font-mono text-sky-400">
          {Number(item.rit || 0).toLocaleString('id-ID', { maximumFractionDigits: 2 })} Rit (
          {Number(item.pct || 0).toLocaleString('id-ID', { maximumFractionDigits: 1 })}%)
        </span>
      </div>
      <div className="flex items-center justify-between gap-3 font-bold">
        <span className="text-slate-400">Batang:</span>
        <span className="font-mono text-emerald-400">
          {Number(item.btg || 0).toLocaleString('id-ID')} Btg
        </span>
      </div>
    </div>
  );
};

const CustomDonutBibitTooltip = ({ active, payload }: any) => {
  if (!active || !payload || !payload.length) return null;
  const item = payload[0]?.payload as DonutSlice | undefined;
  if (!item) return null;
  return (
    <div className="bg-slate-900/95 backdrop-blur-md text-white px-3 py-2 rounded-xl shadow-xl border border-slate-700/80 text-xs max-w-[230px]">
      <div className="flex items-center gap-1.5 font-extrabold text-slate-100 mb-0.5">
        <span
          className="w-2.5 h-2.5 rounded-full shrink-0"
          style={{ backgroundColor: item.color }}
        />
        <span className="break-words">{item.name}</span>
      </div>
      <div className="font-mono font-bold text-emerald-300">
        {formatNumId(item.rit, 2)} Rit ({formatNumId(item.pct, 1)}%)
      </div>
    </div>
  );
};

function RegionProgressBlock({
  title,
  subtitle,
  metrics,
}: {
  title: string;
  subtitle: string;
  metrics: ProgressRegionMetrics;
}) {
  const sulamVal = Math.max(0, Number(metrics.pctSulam || 0));
  const dropVal = Math.max(0, Number(metrics.pctDrop || 0));
  const orderVal = Math.max(0, Number(metrics.pctOrder || 0));
  const totalWeight = sulamVal + dropVal + orderVal;

  const sulamWidth = totalWeight > 0 ? (sulamVal / totalWeight) * 100 : 33.33;
  const dropWidth = totalWeight > 0 ? (dropVal / totalWeight) * 100 : 33.33;
  const orderWidth = totalWeight > 0 ? (orderVal / totalWeight) * 100 : 33.34;

  return (
    <div className="p-4 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-black text-slate-900 dark:text-white">{title}</h4>
          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">{subtitle}</p>
        </div>
      </div>

      {/* 3 Kotak Metrik: Sulam | Drop | Order */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="p-2.5 rounded-xl bg-emerald-50/90 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/60 text-center">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
            Sulam
          </div>
          <div className="text-sm sm:text-base font-black font-mono text-emerald-800 dark:text-emerald-200 mt-0.5">
            {formatNumId(metrics.sulamRit, 2)}{' '}
            <span className="text-[10px] font-sans font-semibold text-emerald-600/80 dark:text-emerald-400">
              Rit
            </span>
          </div>
        </div>

        <div className="p-2.5 rounded-xl bg-amber-50/90 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/60 text-center">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-amber-700 dark:text-amber-300">
            Drop
          </div>
          <div className="text-sm sm:text-base font-black font-mono text-amber-800 dark:text-amber-200 mt-0.5">
            {formatNumId(metrics.dropRit, 2)}{' '}
            <span className="text-[10px] font-sans font-semibold text-amber-600/80 dark:text-amber-400">
              Rit
            </span>
          </div>
        </div>

        <div className="p-2.5 rounded-xl bg-blue-50/90 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-800/60 text-center">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-blue-700 dark:text-blue-300">
            Order
          </div>
          <div className="text-sm sm:text-base font-black font-mono text-blue-800 dark:text-blue-200 mt-0.5">
            {formatNumId(metrics.orderRit, 2)}{' '}
            <span className="text-[10px] font-sans font-semibold text-blue-600/80 dark:text-blue-400">
              Rit
            </span>
          </div>
        </div>
      </div>

      {/* Stacked Horizontal Bar Pilihan 2: Sulam % | Drop % | Order 100% */}
      <div className="space-y-1.5">
        <div className="w-full h-9 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 flex bg-slate-100 dark:bg-slate-800 shadow-2xs">
          <div
            style={{ width: `${sulamWidth}%` }}
            title={`Sulam: ${formatNumId(metrics.pctSulam, 1)}%`}
            className="h-full bg-emerald-500 text-white flex flex-col items-center justify-center px-1 text-[10px] font-extrabold leading-tight transition-all duration-300 min-w-[46px]"
          >
            <span className="truncate">Sulam</span>
            <span className="font-mono">{formatNumId(metrics.pctSulam, 1)}%</span>
          </div>
          <div
            style={{ width: `${dropWidth}%` }}
            title={`Drop: ${formatNumId(metrics.pctDrop, 1)}%`}
            className="h-full bg-amber-400 text-slate-900 flex flex-col items-center justify-center px-1 text-[10px] font-extrabold leading-tight transition-all duration-300 min-w-[46px] border-x border-white/30"
          >
            <span className="truncate">Drop</span>
            <span className="font-mono">{formatNumId(metrics.pctDrop, 1)}%</span>
          </div>
          <div
            style={{ width: `${orderWidth}%` }}
            title={`Order: ${formatNumId(metrics.pctOrder, 0)}%`}
            className="h-full bg-blue-500 text-white flex flex-col items-center justify-center px-1 text-[10px] font-extrabold leading-tight transition-all duration-300 min-w-[46px]"
          >
            <span className="truncate">Order</span>
            <span className="font-mono">{formatNumId(metrics.pctOrder, 0)}%</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function RegionDonutCard({
  title,
  subtitle,
  totalRit,
  items,
}: {
  title: string;
  subtitle: string;
  totalRit: number;
  items: DonutSlice[];
}) {
  return (
    <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col justify-between space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">{title}</h4>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">{subtitle}</p>
        </div>
        <span className="px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-[11px] font-extrabold font-mono text-emerald-700 dark:text-emerald-300">
          {formatNumId(totalRit, 2)} Rit
        </span>
      </div>

      {items.length === 0 ? (
        <div className="h-[220px] flex flex-col items-center justify-center text-slate-400 text-xs">
          <PieChartIcon className="w-8 h-8 opacity-30 mb-1.5" />
          <span>Tidak ada sisa kebutuhan bibit pada kriteria ini.</span>
        </div>
      ) : (
        <div className="relative h-[230px] w-full flex items-center justify-center">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={items}
                dataKey="rit"
                nameKey="name"
                cx="50%"
                cy="50%"
                innerRadius={58}
                outerRadius={94}
                paddingAngle={2}
                stroke="none"
              >
                {items.map((entry, idx) => (
                  <Cell key={`cell-${idx}`} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip
                content={<CustomDonutBibitTooltip />}
                allowEscapeViewBox={{ x: false, y: true }}
                wrapperStyle={{ zIndex: 30, pointerEvents: 'none', maxWidth: 'calc(100vw - 48px)' }}
              />
            </PieChart>
          </ResponsiveContainer>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-3">
            <span className="text-lg font-black font-mono text-slate-800 dark:text-slate-100 leading-none">
              {formatNumId(totalRit, 1)}
            </span>
            <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400 mt-1">
              Sisa Rit
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

function RegionOrderTableCard({
  title,
  subtitle,
  rows,
}: {
  title: string;
  subtitle: string;
  rows: OrderListItem[];
}) {
  return (
    <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">{title}</h4>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">{subtitle}</p>
        </div>
        <span className="px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-[11px] font-bold text-slate-600 dark:text-slate-300">
          {rows.length} Baris
        </span>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-auto max-h-[340px]">
        <table className="w-full text-center text-[11px] border-separate border-spacing-0 whitespace-nowrap">
          <thead className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold">
            <tr>
              <th className="py-2 px-2.5 border-b border-r border-slate-200 dark:border-slate-700">Lokasi</th>
              <th className="py-2 px-2.5 border-b border-r border-slate-200 dark:border-slate-700">Tgl Order</th>
              <th className="py-2 px-2.5 border-b border-r border-slate-200 dark:border-slate-700">Jenis BB</th>
              <th className="py-2 px-2.5 border-b border-r border-slate-200 dark:border-slate-700">Jml Order</th>
              <th className="py-2 px-2.5 border-b border-r border-slate-200 dark:border-slate-700">Real</th>
              <th className="py-2 px-2.5 border-b border-slate-200 dark:border-slate-700">Umur Forcing</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-slate-400 font-medium">
                  Belum ada data order pada wilayah ini.
                </td>
              </tr>
            ) : (
              rows.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-1.5 px-2.5 font-extrabold text-emerald-700 dark:text-emerald-400 border-r border-slate-100 dark:border-slate-800">
                    {r.lokasi}
                  </td>
                  <td className="py-1.5 px-2.5 font-mono text-slate-600 dark:text-slate-300 border-r border-slate-100 dark:border-slate-800">
                    {r.tglOrder}
                  </td>
                  <td className="py-1.5 px-2.5 text-left text-slate-700 dark:text-slate-200 font-semibold border-r border-slate-100 dark:border-slate-800">
                    {r.jenisBB}
                  </td>
                  <td className="py-1.5 px-2.5 font-mono font-bold text-blue-700 dark:text-blue-300 border-r border-slate-100 dark:border-slate-800">
                    {formatNumId(r.jmlOrder, 2)}
                  </td>
                  <td className="py-1.5 px-2.5 font-mono font-bold text-amber-700 dark:text-amber-300 border-r border-slate-100 dark:border-slate-800">
                    {formatNumId(r.real, 2)}
                  </td>
                  <td className="py-1.5 px-2.5 font-mono font-bold text-slate-800 dark:text-slate-100">
                    {formatUmurForcingVal(r.umurForcing)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function WilayahLokasiCard({ group }: { group: WilayahTableGroup }) {
  return (
    <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xs overflow-hidden flex flex-col">
      <div className="px-3.5 py-2.5 bg-slate-100/90 dark:bg-slate-800/90 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="px-2 py-0.5 rounded-md bg-emerald-600 text-white text-[11px] font-black">
            {group.kode}
          </span>
          <span className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
            {group.wilayah}
          </span>
        </div>
        <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
          {group.rows.length} Lokasi
        </span>
      </div>

      <div className="overflow-auto max-h-[280px]">
        <table className="w-full text-center text-[10.5px] border-separate border-spacing-0 whitespace-nowrap">
          <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold">
            <tr>
              <th className="py-1.5 px-2 border-b border-r border-slate-200 dark:border-slate-700">Lokasi</th>
              <th className="py-1.5 px-2 border-b border-r border-slate-200 dark:border-slate-700">Drop</th>
              <th className="py-1.5 px-2 border-b border-r border-slate-200 dark:border-slate-700">Umur Forcing</th>
              <th className="py-1.5 px-2 border-b border-r border-slate-200 dark:border-slate-700">Jml Btg</th>
              <th className="py-1.5 px-2 border-b border-r border-slate-200 dark:border-slate-700">Real Sulam (Btg)</th>
              <th className="py-1.5 px-2 border-b border-slate-200 dark:border-slate-700">Sisa Saldo (Btg)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {group.rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-6 text-slate-400 font-medium">
                  Belum ada data.
                </td>
              </tr>
            ) : (
              group.rows.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-1.5 px-2 font-extrabold text-slate-800 dark:text-slate-100 border-r border-slate-100 dark:border-slate-800">
                    {r.lokasi}
                  </td>
                  <td className="py-1.5 px-2 font-mono font-bold text-amber-700 dark:text-amber-300 border-r border-slate-100 dark:border-slate-800">
                    {formatNumId(r.drop, 2)}
                  </td>
                  <td className="py-1.5 px-2 font-mono font-bold text-emerald-700 dark:text-emerald-300 border-r border-slate-100 dark:border-slate-800">
                    {formatUmurForcingVal(r.umurForcing)}
                  </td>
                  <td className="py-1.5 px-2 font-mono font-semibold text-slate-700 dark:text-slate-200 border-r border-slate-100 dark:border-slate-800">
                    {formatIntOrDecimalBtg(r.jmlBtg)}
                  </td>
                  <td className="py-1.5 px-2 font-mono font-bold text-emerald-700 dark:text-emerald-300 border-r border-slate-100 dark:border-slate-800">
                    {formatIntOrDecimalBtg(r.realSulamBtg)}
                  </td>
                  <td className="py-1.5 px-2 font-mono font-bold text-blue-700 dark:text-blue-300">
                    {formatIntOrDecimalBtg(r.sisaSaldoBtg)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function PlantingMonitoringView() {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const [selectedProses, setSelectedProses] = useState<string>('Proses');
  const [selectedWilayah, setSelectedWilayah] = useState<string[]>([]);
  const [isWilayahOpen, setIsWilayahOpen] = useState(false);
  const wilayahDropdownRef = useRef<HTMLDivElement>(null);
  const [umurMin, setUmurMin] = useState<number>(-17);
  const [umurMax, setUmurMax] = useState<number>(0);

  // Panel Drop Sulam Harian (Default Hari Ini + H-1 + Rentang Periode)
  const [dailyDropMode, setDailyDropMode] = useState<'both' | 'today' | 'yesterday'>('both');
  const [dailyDropPeriod, setDailyDropPeriod] = useState<SulamPeriodRange | null>(null);
  const [isHoveringDailyDropDonut, setIsHoveringDailyDropDonut] = useState<boolean>(false);
  const [dailyDropData, setDailyDropData] = useState<{
    meta: { todayYmd: string; yesterdayYmd: string; activeDates: string[] };
    donutSummary: { totalRit: number; totalBtg: number; chartData: any[] };
    wilayahBarData: any[];
    transactions: any[];
  }>({
    meta: { todayYmd: '', yesterdayYmd: '', activeDates: [] },
    donutSummary: { totalRit: 0, totalBtg: 0, chartData: [] },
    wilayahBarData: [],
    transactions: [],
  });
  const [prosesList, setProsesList] = useState<string[]>(['Proses', 'Selesai']);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [progress, setProgress] = useState<{
    timur: ProgressRegionMetrics;
    barat: ProgressRegionMetrics;
  }>({
    timur: { sulamRit: 0, dropRit: 0, orderRit: 0, pctSulam: 0, pctDrop: 0, pctOrder: 0 },
    barat: { sulamRit: 0, dropRit: 0, orderRit: 0, pctSulam: 0, pctDrop: 0, pctOrder: 0 },
  });
  const [donut, setDonut] = useState<{
    timur: { totalRit: number; items: DonutSlice[] };
    barat: { totalRit: number; items: DonutSlice[] };
  }>({
    timur: { totalRit: 0, items: [] },
    barat: { totalRit: 0, items: [] },
  });
  const [orderList, setOrderList] = useState<{
    timur: OrderListItem[];
    barat: OrderListItem[];
  }>({
    timur: [],
    barat: [],
  });
  const [wilayahGroups, setWilayahGroups] = useState<WilayahTableGroup[]>([]);

  const fetchData = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      else setRefreshing(true);

      const params = new URLSearchParams();
      if (selectedProses) params.set('proses', selectedProses);
      if (selectedWilayah.length > 0) params.set('wilayah', selectedWilayah.join(','));
      if (umurMin > -17 || umurMax < 0) {
        params.set('umurMin', String(umurMin));
        params.set('umurMax', String(umurMax));
      }
      const res = await fetch(`/api/sulam/planting-monitoring?${params.toString()}`);
      const json = await res.json();
      if (json.success) {
        if (Array.isArray(json.prosesList) && json.prosesList.length > 0) {
          setProsesList(json.prosesList);
        }
        if (json.progressDropSulam) setProgress(json.progressDropSulam);
        if (json.distribusiKebutuhanBibit) setDonut(json.distribusiKebutuhanBibit);
        if (json.listOrderBibitSulam) setOrderList(json.listOrderBibitSulam);
        if (Array.isArray(json.listLokasiSulam)) setWilayahGroups(json.listLokasiSulam);
      }
    } catch (err) {
      console.error('Error fetching Planting Monitoring:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [selectedProses, selectedWilayah, umurMin, umurMax]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (isWilayahOpen && wilayahDropdownRef.current && !wilayahDropdownRef.current.contains(target)) {
        setIsWilayahOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isWilayahOpen]);

  const handleToggleWilayah = (wil: string) => {
    setSelectedWilayah((prev) =>
      prev.includes(wil) ? prev.filter((w) => w !== wil) : [...prev, wil]
    );
  };

  const handleSelectAllWilayah = () => {
    setSelectedWilayah((prev) =>
      prev.length === WILAYAH_LIST.length || prev.length === 0 ? [] : [...WILAYAH_LIST]
    );
  };

  const fetchDailyDropData = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (dailyDropPeriod) {
        params.set('year', String(dailyDropPeriod.year));
        params.set('startMonth', String(dailyDropPeriod.startMonth));
        params.set('endMonth', String(dailyDropPeriod.endMonth));
      } else {
        params.set('mode', dailyDropMode);
      }
      const res = await fetch(`/api/sulam/daily-drop?${params.toString()}`, { cache: 'no-store' });
      const json = await res.json();
      if (json.success && json.data) {
        setDailyDropData(json.data);
      }
    } catch (err) {
      console.error('Error fetching daily drop sulam:', err);
    }
  }, [dailyDropMode, dailyDropPeriod]);

  useEffect(() => {
    fetchData(false);
  }, [fetchData]);

  useEffect(() => {
    fetchDailyDropData();
  }, [fetchDailyDropData]);

  useEffect(() => {
    const handleSync = () => {
      fetchData(true);
      fetchDailyDropData();
    };
    window.addEventListener('sulam_updated', handleSync);
    window.addEventListener('master_data_updated', handleSync);
    return () => {
      window.removeEventListener('sulam_updated', handleSync);
      window.removeEventListener('master_data_updated', handleSync);
    };
  }, [fetchData, fetchDailyDropData]);

  const prosesDropdownOptions = useMemo(() => {
    const uniq = Array.from(new Set(['Proses', 'Selesai', ...prosesList].filter(Boolean)));
    return [
      { value: 'ALL', label: 'Semua Proses' },
      ...uniq.map((p) => ({ value: p, label: p })),
    ];
  }, [prosesList]);

  const topWilayahGroups = useMemo(() => wilayahGroups.slice(0, 4), [wilayahGroups]);
  const bottomWilayahGroups = useMemo(() => wilayahGroups.slice(4, 7), [wilayahGroups]);

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Header Banner + Filter Status Proses */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-emerald-600/10 text-emerald-700 dark:text-emerald-400">
            <Sprout className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight">
              Planting Monitoring
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
              Ringkasan progres drop, kebutuhan bibit, dan realisasi sulam dari tabel ListSulam (Timur &amp; Barat + W01–W07)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {/* Filter Wilayah */}
          <div className="relative" ref={wilayahDropdownRef}>
            <button
              type="button"
              onClick={() => setIsWilayahOpen((prev) => !prev)}
              className="inline-flex items-center justify-between gap-2 px-3.5 py-2.5 min-h-[40px] min-w-[155px] rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/70 transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5 leading-none">
                <Filter className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>
                  {selectedWilayah.length === 0 || selectedWilayah.length === WILAYAH_LIST.length
                    ? 'Semua Wilayah'
                    : selectedWilayah.join(', ')}
                </span>
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform duration-150 ${
                  isWilayahOpen ? 'rotate-180 text-emerald-600' : ''
                }`}
              />
            </button>

            {isWilayahOpen && (
              <div className="absolute left-0 sm:right-0 sm:left-auto top-full mt-1.5 w-52 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl z-40 py-1 divide-y divide-slate-100 dark:divide-slate-800">
                <button
                  type="button"
                  onClick={handleSelectAllWilayah}
                  className="w-full px-3.5 py-2 text-left text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-between cursor-pointer"
                >
                  <span>Semua Wilayah</span>
                  {(selectedWilayah.length === 0 || selectedWilayah.length === WILAYAH_LIST.length) && (
                    <Check className="w-3.5 h-3.5 shrink-0" />
                  )}
                </button>
                <div className="py-1">
                  {WILAYAH_LIST.map((w) => {
                    const checked = selectedWilayah.includes(w);
                    return (
                      <button
                        key={w}
                        type="button"
                        onClick={() => handleToggleWilayah(w)}
                        className="w-full px-3.5 py-1.5 text-left text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 flex items-center justify-between cursor-pointer"
                      >
                        <span>{w}</span>
                        {checked && <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Filter Status Proses */}
          <SulamSelectDropdown
            value={selectedProses}
            options={prosesDropdownOptions}
            onChange={(val) => setSelectedProses(val)}
            triggerClassName="py-2.5 min-h-[40px] bg-slate-50 dark:bg-slate-800 border min-w-[165px] leading-normal"
          />
        </div>
      </div>

      {/* 1. Progress Drop & Sulam (Timur di kiri, Barat di kanan) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-2xs space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <BarChart3 className="w-4 h-4" />
            </span>
            <h3 className="text-sm font-black text-slate-900 dark:text-white">
              Progress Drop &amp; Sulam
            </h3>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <RegionProgressBlock
            title="Timur"
            subtitle="Lokasi 1 – 65"
            metrics={progress.timur}
          />
          <RegionProgressBlock
            title="Barat"
            subtitle="Lokasi 66 – 100"
            metrics={progress.barat}
          />
        </div>
      </div>

      {/* 2. Distribusi Kebutuhan Bibit (Donat Timur kiri & Barat kanan) */}
      <div className="space-y-3">
        <div className="flex items-center gap-2 px-1">
          <span className="p-1.5 rounded-lg bg-violet-500/10 text-violet-600 dark:text-violet-400">
            <PieChartIcon className="w-4 h-4" />
          </span>
          <h3 className="text-sm font-black text-slate-900 dark:text-white">
            Distribusi Kebutuhan Bibit
          </h3>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <RegionDonutCard
            title="Timur"
            subtitle="Sisa kebutuhan ritase bibit per spek (Lokasi 1–65)"
            totalRit={donut.timur.totalRit}
            items={donut.timur.items}
          />
          <RegionDonutCard
            title="Barat"
            subtitle="Sisa kebutuhan ritase bibit per spek (Lokasi 66–100)"
            totalRit={donut.barat.totalRit}
            items={donut.barat.items}
          />
        </div>
      </div>

      {/* 2.5 Realisasi Drop Sulam Harian (Di bawah Donat Distribusi Kebutuhan Bibit) */}
      <div className="space-y-3">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 sm:px-4 sm:py-3 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="p-1.5 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400">
              <Truck className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-xs sm:text-sm font-extrabold text-slate-800 dark:text-slate-100">
                Realisasi Drop Sulam Harian
              </h3>
              <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
                {dailyDropPeriod
                  ? (() => {
                      const monthsShort = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
                      const s = Math.min(dailyDropPeriod.startMonth, dailyDropPeriod.endMonth);
                      const e = Math.max(dailyDropPeriod.startMonth, dailyDropPeriod.endMonth);
                      const label = s === e
                        ? `${monthsShort[s]} ${dailyDropPeriod.year}`
                        : `${monthsShort[s]} – ${monthsShort[e]} ${dailyDropPeriod.year}`;
                      return `Rentang Periode: ${label}`;
                    })()
                  : dailyDropMode === 'today'
                  ? `Hari Ini (${formatUiDateDDMMYYYY(dailyDropData.meta.todayYmd)})`
                  : dailyDropMode === 'yesterday'
                  ? `H-1 (${formatUiDateDDMMYYYY(dailyDropData.meta.yesterdayYmd)})`
                  : `Gabungan Hari Ini & H-1 (${formatUiDateDDMMYYYY(dailyDropData.meta.yesterdayYmd)} – ${formatUiDateDDMMYYYY(dailyDropData.meta.todayYmd)})`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Kotak Klik Filter Hari Ini & H-1 (Default aktif keduanya / gabungan) */}
            <button
              type="button"
              onClick={() => {
                setDailyDropPeriod(null);
                setDailyDropMode((prev) => (prev === 'today' ? 'both' : 'today'));
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border transition-all cursor-pointer ${
                !dailyDropPeriod && (dailyDropMode === 'both' || dailyDropMode === 'today')
                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                  : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
              }`}
            >
              Hari Ini
            </button>
            <button
              type="button"
              onClick={() => {
                setDailyDropPeriod(null);
                setDailyDropMode((prev) => (prev === 'yesterday' ? 'both' : 'yesterday'));
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border transition-all cursor-pointer ${
                !dailyDropPeriod && (dailyDropMode === 'both' || dailyDropMode === 'yesterday')
                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                  : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
              }`}
            >
              H-1
            </button>

            {/* Filter Rentang Periode (Month Range Picker) */}
            <SulamPeriodPicker
              value={dailyDropPeriod}
              onChange={(next) => setDailyDropPeriod(next)}
              emptyLabel="Rentang Periode"
              variant="surface"
              align="right"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-10 gap-4 items-stretch">
          {/* KOLOM KIRI (30% -> col-span-3): DONAT PROPORSI DROP SULAM */}
          <div className="lg:col-span-3 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2 mb-2">
              <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-blue-500" />
                <span>Proporsi Drop Bibit</span>
              </h4>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500">
                {dailyDropPeriod
                  ? (() => {
                      const monthsShort = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
                      const s = Math.min(dailyDropPeriod.startMonth, dailyDropPeriod.endMonth);
                      const e = Math.max(dailyDropPeriod.startMonth, dailyDropPeriod.endMonth);
                      return s === e
                        ? `${monthsShort[s]} ${dailyDropPeriod.year}`
                        : `${monthsShort[s]} – ${monthsShort[e]} ${dailyDropPeriod.year}`;
                    })()
                  : dailyDropMode === 'today'
                  ? 'Hari Ini'
                  : dailyDropMode === 'yesterday'
                  ? 'H-1'
                  : 'Hari Ini + H-1'}
              </span>
            </div>

            <div className="flex flex-col items-center justify-center p-2.5 rounded-xl bg-blue-500/5 border border-blue-500/10 flex-1">
              <div className="relative w-[132px] h-[132px]">
                {dailyDropData.donutSummary.totalRit > 0 && (
                  <div
                    className={`absolute inset-0 flex flex-col items-center justify-center pointer-events-none transition-opacity duration-200 z-0 ${
                      isHoveringDailyDropDonut ? 'opacity-0' : 'opacity-100'
                    }`}
                  >
                    <span className="text-base font-black font-mono text-slate-900 dark:text-white leading-tight">
                      {dailyDropData.donutSummary.totalRit.toLocaleString('id-ID', {
                        maximumFractionDigits: 2,
                      })}
                    </span>
                    <span className="text-[9px] font-bold text-slate-400 uppercase">Rit</span>
                  </div>
                )}
                {dailyDropData.donutSummary.chartData.length === 0 ? (
                  <div className="w-full h-full flex items-center justify-center text-[11px] text-slate-400 text-center font-medium">
                    Belum ada data
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%" className="relative z-10">
                    <PieChart
                      onMouseEnter={() => setIsHoveringDailyDropDonut(true)}
                      onMouseLeave={() => setIsHoveringDailyDropDonut(false)}
                    >
                      <Pie
                        data={dailyDropData.donutSummary.chartData}
                        dataKey="rit"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={36}
                        outerRadius={56}
                        paddingAngle={2}
                        stroke="none"
                      >
                        {dailyDropData.donutSummary.chartData.map((entry: any, index: number) => (
                          <Cell key={`daily-drop-cell-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip content={<DailyDropDonutTooltip />} />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </div>
              <div className="text-[11px] font-bold text-slate-600 dark:text-slate-400 mt-1.5 text-center">
                Total:{' '}
                <span className="font-extrabold font-mono text-blue-600 dark:text-blue-400">
                  {dailyDropData.donutSummary.totalRit.toLocaleString('id-ID', {
                    maximumFractionDigits: 2,
                  })}{' '}
                  Rit
                </span>{' '}
                •{' '}
                <span className="font-extrabold font-mono text-emerald-600 dark:text-emerald-400">
                  {dailyDropData.donutSummary.totalBtg.toLocaleString('id-ID')} Btg
                </span>
              </div>
            </div>
          </div>

          {/* KOLOM TENGAH (40% -> col-span-4): GRAFIK BATANG DROP SULAM PER WILAYAH */}
          <div className="lg:col-span-4 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2 mb-2">
              <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#00873D]" />
                <span>Realisasi Drop per Wilayah</span>
              </h4>
              <span className="inline-flex items-center gap-1.5 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                <span className="w-2.5 h-2.5 rounded-xs bg-blue-600" />
                <span>Drop (Rit)</span>
              </span>
            </div>

            <div className="w-full h-[180px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dailyDropData.wilayahBarData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke={isDark ? '#334155' : '#cbd5e1'}
                    opacity={isDark ? 0.25 : 0.8}
                    vertical={false}
                  />
                  <XAxis
                    dataKey="wilayah"
                    tick={{ fontSize: 10, fill: isDark ? '#94a3b8' : '#1e293b', fontWeight: 700 }}
                    axisLine={{ stroke: isDark ? '#475569' : '#94a3b8' }}
                    tickLine={{ stroke: isDark ? '#475569' : '#94a3b8' }}
                  />
                  <YAxis
                    tick={{ fontSize: 10, fill: isDark ? '#94a3b8' : '#1e293b', fontWeight: 600 }}
                    axisLine={{ stroke: isDark ? '#475569' : '#94a3b8' }}
                    tickLine={{ stroke: isDark ? '#475569' : '#94a3b8' }}
                  />
                  <Tooltip
                    formatter={(val: any, _name: any, props: any) => [
                      `${Number(val).toLocaleString('id-ID', { maximumFractionDigits: 2 })} Rit (${Number(
                        props?.payload?.dropBtg || 0
                      ).toLocaleString('id-ID')} Btg)`,
                      'Drop Sulam',
                    ]}
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      borderColor: '#334155',
                      borderRadius: '0.75rem',
                      color: '#fff',
                      fontSize: '11px',
                      fontWeight: 'bold',
                    }}
                  />
                  <Bar dataKey="dropRit" name="dropRit" fill={isDark ? '#3B82F6' : '#2563EB'} radius={[4, 4, 0, 0]} maxBarSize={22} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* KOLOM KANAN (30% -> col-span-3): LIST TRANSAKSI DROP SULAM */}
          <div className="lg:col-span-3 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2 mb-2">
              <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate" title="List Transaksi Drop Sulam">
                List Transaksi Drop Sulam
              </h4>
              <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">
                {dailyDropData.transactions.length} Data
              </span>
            </div>

            <div className="w-full flex-1 h-[180px] max-h-[180px] overflow-y-auto overflow-x-auto scrollbar-thin border border-slate-200/80 dark:border-slate-800 rounded-xl flex flex-col">
              <table className={`w-full text-[10px] border-collapse whitespace-nowrap ${dailyDropData.transactions.length > 0 && dailyDropData.transactions.length <= 4 ? 'h-full flex-1' : ''}`}>
                <thead className="sticky top-0 z-20 bg-slate-100 dark:bg-slate-800">
                  <tr className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-b border-slate-200 dark:border-slate-700 font-bold">
                    <th className="py-1.5 px-1.5 text-center bg-slate-100 dark:bg-slate-800">No</th>
                    <th className="py-1.5 px-1.5 text-center bg-slate-100 dark:bg-slate-800">Tanggal</th>
                    <th className="py-1.5 px-1.5 text-center bg-slate-100 dark:bg-slate-800">Lokasi</th>
                    <th className="py-1.5 px-1.5 text-center bg-slate-100 dark:bg-slate-800">Wil</th>
                    <th className="py-1.5 px-1.5 text-left bg-slate-100 dark:bg-slate-800">Jenis BB</th>
                    <th className="py-1.5 px-1.5 text-center bg-slate-100 dark:bg-slate-800">Rit</th>
                    <th className="py-1.5 px-1.5 text-center bg-slate-100 dark:bg-slate-800">Penginput</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {dailyDropData.transactions.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-400 font-medium">
                        Belum ada transaksi drop pada periode ini
                      </td>
                    </tr>
                  ) : (
                    dailyDropData.transactions.map((trx, idx) => (
                      <tr key={`daily-drop-trx-${trx.id || idx}`} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                        <td className="py-1 px-1.5 text-center font-mono text-slate-400">{idx + 1}</td>
                        <td className="py-1 px-1.5 text-center font-mono text-slate-600 dark:text-slate-300">{trx.tanggal}</td>
                        <td className="py-1 px-1.5 text-center font-bold text-emerald-700 dark:text-emerald-400">{trx.lokasi}</td>
                        <td className="py-1 px-1.5 text-center text-slate-600 dark:text-slate-400">{trx.wilayah}</td>
                        <td className="py-1 px-1.5 text-left text-slate-700 dark:text-slate-200 max-w-[95px] truncate" title={trx.bibitOrdered}>
                          {trx.bibitOrdered}
                        </td>
                        <td className="py-1 px-1.5 text-center font-mono font-bold text-blue-600 dark:text-blue-400">
                          {Number(trx.jumlahRit || 0).toLocaleString('id-ID', { maximumFractionDigits: 2 })}
                        </td>
                        <td className="py-1 px-1.5 text-center text-slate-600 dark:text-slate-400 truncate max-w-[75px]" title={trx.namaPenginput}>
                          {trx.namaPenginput}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {/* 3. List Order Bibit Sulam (Timur kiri & Barat kanan) */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3 px-1">
          <div className="flex items-center gap-2">
            <span className="p-1.5 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400">
              <ClipboardList className="w-4 h-4" />
            </span>
            <h3 className="text-sm font-black text-slate-900 dark:text-white">
              List Order Bibit Sulam
            </h3>
          </div>

          {/* Filter Umur Forcing (-17 s.d. 0) sejajar judul List Order Bibit Sulam */}
          <div className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xs">
            <UmurForcingSlider
              minVal={umurMin}
              maxVal={umurMax}
              onChange={(nextMin, nextMax) => {
                setUmurMin(nextMin);
                setUmurMax(nextMax);
              }}
            />
          </div>
        </div>
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          <RegionOrderTableCard
            title="Timur"
            subtitle="Daftar order bibit sulam wilayah Timur (Lokasi 1–65)"
            rows={orderList.timur}
          />
          <RegionOrderTableCard
            title="Barat"
            subtitle="Daftar order bibit sulam wilayah Barat (Lokasi 66–100)"
            rows={orderList.barat}
          />
        </div>
      </div>

      {/* 4. List Lokasi Sulam (W01-W04 di atas, W05-W07 di bawah) */}
      <div className="space-y-3">
        <div className="flex items-center gap-2 px-1">
          <span className="p-1.5 rounded-lg bg-teal-500/10 text-teal-600 dark:text-teal-400">
            <MapPin className="w-4 h-4" />
          </span>
          <h3 className="text-sm font-black text-slate-900 dark:text-white">
            List Lokasi Sulam
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-4 gap-4">
          {topWilayahGroups.map((grp) => (
            <WilayahLokasiCard key={grp.kode} group={grp} />
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {bottomWilayahGroups.map((grp) => (
            <WilayahLokasiCard key={grp.kode} group={grp} />
          ))}
        </div>
      </div>
    </div>
  );
}
