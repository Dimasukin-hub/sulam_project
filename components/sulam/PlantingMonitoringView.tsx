'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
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
} from 'lucide-react';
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
  const [selectedProses, setSelectedProses] = useState<string>('Proses');
  const [selectedWilayah, setSelectedWilayah] = useState<string[]>([]);
  const [isWilayahOpen, setIsWilayahOpen] = useState(false);
  const wilayahDropdownRef = useRef<HTMLDivElement>(null);
  const [umurMin, setUmurMin] = useState<number>(-12);
  const [umurMax, setUmurMax] = useState<number>(0);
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
      if (umurMin > -12 || umurMax < 0) {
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

  useEffect(() => {
    fetchData(false);
  }, [fetchData]);

  useEffect(() => {
    const handleSync = () => fetchData(true);
    window.addEventListener('sulam_updated', handleSync);
    window.addEventListener('master_data_updated', handleSync);
    return () => {
      window.removeEventListener('sulam_updated', handleSync);
      window.removeEventListener('master_data_updated', handleSync);
    };
  }, [fetchData]);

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
          {/* Filter Umur Forcing (Volume slider sama seperti ListSulam) */}
          <div className="px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            <UmurForcingSlider
              minVal={umurMin}
              maxVal={umurMax}
              onChange={(nextMin, nextMax) => {
                setUmurMin(nextMin);
                setUmurMax(nextMax);
              }}
            />
          </div>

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

      {/* 3. List Order Bibit Sulam (Timur kiri & Barat kanan) */}
      <div className="space-y-3">
        <div className="flex items-center gap-2 px-1">
          <span className="p-1.5 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400">
            <ClipboardList className="w-4 h-4" />
          </span>
          <h3 className="text-sm font-black text-slate-900 dark:text-white">
            List Order Bibit Sulam
          </h3>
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
