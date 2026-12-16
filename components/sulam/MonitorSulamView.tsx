'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useAuth } from '@/components/AuthProvider';
import { useTheme } from '@/components/ThemeProvider';
import {
  ALASAN_SULAM_OPTIONS,
  SPEK_BIBIT_STANDARD_OPTIONS,
  SulamPeriodRange,
} from '@/lib/sulamClassOptions';
import {
  getDefaultSulamPrioritySettings,
  SULAM_PRIORITY_ALASAN_OPTIONS,
  SULAM_PRIORITY_LEVELS,
  SULAM_PRIORITY_SPEK_OPTIONS,
  SULAM_PRIORITY_UMUR_OPTIONS,
  SulamPriorityLevel,
  SulamPrioritySettings,
  SulamPriorityTierRule,
  SulamSortDirection,
} from '@/lib/sulamPriorityConfig';
import SulamPeriodPicker from '@/components/sulam/SulamPeriodPicker';
import SulamSelectDropdown from '@/components/sulam/SulamSelectDropdown';
import SulamLokasiDetailDrawer from '@/components/sulam/SulamLokasiDetailDrawer';
import UmurForcingSlider from '@/components/sulam/UmurForcingSlider';
import { useMobileDropdownStyle } from '@/lib/useMobileDropdownStyle';
import {
  Sprout,
  Search,
  Filter,
  Download,
  RefreshCw,
  ChevronUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Check,
  Plus,
  TrendingUp,
  Truck,
  CheckCircle2,
  Clock,
  Layers,
  XCircle,
  Package,
  PieChart as LucidePieChart,
  BarChart3,
  Percent,
  SlidersHorizontal,
  RotateCcw,
  ArrowUp,
  ArrowDown,
  X,
  MapPin,
} from 'lucide-react';
import {
  ResponsiveContainer,
  ComposedChart,
  BarChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from 'recharts';

const WILAYAH_LIST = ['AW01', 'AW02', 'AW03', 'AW04', 'AW05', 'AW06', 'AW07'];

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

// Custom Tooltip Donut Sebaran Kebutuhan Bibit / Kelas (kelas bibit, kebutuhan rit & persentase)
const CustomSebaranBibitTooltip = ({ active, payload }: any) => {
  if (!active || !payload || !payload.length) return null;
  const data = payload[0];
  const item = data?.payload || {};
  const label = item.name || '-';
  const rit = Number(item.value ?? data.value ?? 0);
  const pct = Number(item.pct ?? 0);
  const color = item.color || data.fill || '#10b981';

  return (
    <div className="bg-[#0f172a] text-white p-2.5 sm:p-3 rounded-xl border border-slate-700 shadow-2xl text-[11px] sm:text-xs space-y-1.5 w-max min-w-[185px] sm:min-w-[210px] max-w-[calc(100vw-2rem)] z-50 pointer-events-none">
      <div className="flex items-center gap-2 font-bold pb-1 border-b border-slate-700/80">
        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
        <span className="text-xs sm:text-sm font-black text-slate-100 whitespace-nowrap truncate">{label}</span>
      </div>
      <div className="flex items-center justify-between gap-3 sm:gap-4 pt-0.5 font-bold whitespace-nowrap">
        <span className="text-slate-400 font-medium shrink-0">Sisa Kebutuhan:</span>
        <span className="font-mono text-emerald-400 font-black text-[11px] sm:text-sm shrink-0">
          {rit.toLocaleString('id-ID', { maximumFractionDigits: 2 })} Rit
        </span>
      </div>
      <div className="flex items-center justify-between gap-3 sm:gap-4 font-bold whitespace-nowrap">
        <span className="text-slate-400 font-medium shrink-0">Persentase:</span>
        <span className="font-mono text-sky-400 font-black text-[11px] sm:text-sm shrink-0">
          {pct.toLocaleString('id-ID', { maximumFractionDigits: 1 })}%
        </span>
      </div>
    </div>
  );
};

// Custom Tooltip %Drop vs %Sulam (hanya 3 baris berurutan: Order, Drop, Sulam; tanpa persentase)
const CustomOverallDropVsSulamTooltip = ({ active, payload }: any) => {
  if (!active || !payload || !payload.length) return null;
  const item = payload[0]?.payload || {};
  const orderVal = Number(item.order ?? 0);
  const dropVal = Number(item.drop ?? 0);
  const sulamVal = Number(item.sulam ?? 0);

  return (
    <div className="bg-[#0f172a] text-white p-2.5 rounded-xl border border-slate-700 shadow-2xl text-xs space-y-1.5 min-w-[155px] z-50 pointer-events-none">
      <div className="flex items-center justify-between gap-4 font-bold">
        <span className="flex items-center gap-1.5 text-slate-300 font-medium">
          <span className="w-2 h-2 rounded-xs bg-[#3b82f6]" />
          Order
        </span>
        <span className="font-mono text-blue-400 font-bold">
          {orderVal.toLocaleString('id-ID', { maximumFractionDigits: 2 })} Rit
        </span>
      </div>
      <div className="flex items-center justify-between gap-4 font-bold">
        <span className="flex items-center gap-1.5 text-slate-300 font-medium">
          <span className="w-2 h-2 rounded-xs bg-[#f59e0b]" />
          Drop
        </span>
        <span className="font-mono text-amber-400 font-bold">
          {dropVal.toLocaleString('id-ID', { maximumFractionDigits: 2 })} Rit
        </span>
      </div>
      <div className="flex items-center justify-between gap-4 font-bold">
        <span className="flex items-center gap-1.5 text-slate-300 font-medium">
          <span className="w-2 h-2 rounded-xs bg-[#10b981]" />
          Sulam
        </span>
        <span className="font-mono text-emerald-400 font-bold">
          {sulamVal.toLocaleString('id-ID', { maximumFractionDigits: 2 })} Rit
        </span>
      </div>
    </div>
  );
};

// Custom Tooltip Progres Drop % Sulam Per Wilayah dengan urutan terkunci: % Drop, % Sulam, Order, Drop, Sulam
const CustomWilayahTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload || !payload.length) return null;
  const row = payload[0]?.payload || {};
  const activeKeys = new Set(payload.map((p: any) => p.dataKey));

  const orderedItems = [
    { key: 'pctDrop', name: '% Drop', val: `${Number(row.pctDrop ?? 0).toLocaleString('id-ID', { maximumFractionDigits: 1 })}%`, color: '#06b6d4' },
    { key: 'pctSulam', name: '% Sulam', val: `${Number(row.pctSulam ?? 0).toLocaleString('id-ID', { maximumFractionDigits: 1 })}%`, color: '#8b5cf6' },
    { key: 'order', name: 'Order', val: `${Number(row.order ?? 0).toLocaleString('id-ID', { maximumFractionDigits: 2 })} Rit`, color: '#3b82f6' },
    { key: 'drop', name: 'Drop', val: `${Number(row.drop ?? 0).toLocaleString('id-ID', { maximumFractionDigits: 2 })} Rit`, color: '#f59e0b' },
    { key: 'sulam', name: 'Sulam', val: `${Number(row.sulam ?? 0).toLocaleString('id-ID', { maximumFractionDigits: 2 })} Rit`, color: '#10b981' },
  ].filter((item) => activeKeys.has(item.key));

  return (
    <div className="bg-[#0f172a] text-white p-2.5 rounded-xl border border-slate-700 shadow-2xl text-xs space-y-1.5 min-w-[170px] z-50 pointer-events-none">
      <div className="font-black text-slate-100 pb-1 border-b border-slate-700/80">{label}</div>
      {orderedItems.map((item) => (
        <div key={item.key} className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-slate-300 font-medium">
            <span className="w-2 h-2 rounded-xs shrink-0" style={{ backgroundColor: item.color }} />
            {item.name}
          </span>
          <span className="font-mono font-bold text-slate-100">{item.val}</span>
        </div>
      ))}
    </div>
  );
};

// Custom Tooltip Grafik Distribusi Kebutuhan Bibit Sulam (Jenis Bibit & Btg)
const CustomDistribusiBibitTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload || !payload.length) return null;
  const item = payload[0]?.payload || {};
  const btgVal = item.btg;
  const displayBtg =
    btgVal !== null && btgVal !== undefined && Number.isFinite(Number(btgVal))
      ? Number(btgVal).toLocaleString('id-ID', { maximumFractionDigits: 6 })
      : '';

  return (
    <div className="bg-[#0f172a] text-white p-2.5 rounded-xl border border-slate-700 shadow-2xl text-xs space-y-1.5 min-w-[175px] z-50 pointer-events-none">
      <div className="font-bold text-slate-100 pb-1 border-b border-slate-700/80">
        {item.jenisBibit || label || '-'}
      </div>
      <div className="flex items-center justify-between gap-3 pt-0.5 font-bold">
        <span className="text-slate-400 font-medium">Btg:</span>
        <span className="font-mono text-emerald-400 font-black text-sm">{displayBtg}</span>
      </div>
    </div>
  );
};

// Custom Tooltip Grafik Distribusi/Umur Tanaman (%Drop & %Sulam, tampil '-' jika tidak ada data)
const CustomUmurTanamanTooltip = ({ active, payload, label, data = [], showDrop = true, showSulam = true }: any) => {
  if (!active) return null;
  const row =
    payload?.[0]?.payload ||
    (Array.isArray(data) ? data.find((d: any) => String(d.kategori) === String(label)) : null);
  if (!row) return null;

  const formatPctOrDash = (val: any) =>
    val !== null && val !== undefined && Number.isFinite(Number(val)) ? `${val}%` : '-';

  return (
    <div className="bg-[#0f172a] text-white p-2.5 rounded-xl border border-slate-700 shadow-2xl text-xs space-y-1.5 min-w-[155px] z-50 pointer-events-none">
      <div className="font-black text-slate-100 pb-1 border-b border-slate-700/80">
        Umur Forcing: {row.kategori ?? label}
      </div>
      {showDrop && (
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-slate-300 font-medium">
            <span className="w-2 h-2 rounded-xs shrink-0 bg-[#0ea5e9]" />
            % Drop
          </span>
          <span className="font-mono font-bold text-slate-100">{formatPctOrDash(row.pctDrop)}</span>
        </div>
      )}
      {showSulam && (
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-slate-300 font-medium">
            <span className="w-2 h-0.5 rounded-full shrink-0 bg-[#10b981]" />
            % Sulam
          </span>
          <span className="font-mono font-bold text-slate-100">{formatPctOrDash(row.pctSulam)}</span>
        </div>
      )}
    </div>
  );
};

// Custom Tooltip Donut Panel Depan Drop Sulam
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
          {Number(item.rit || 0).toLocaleString('id-ID', { maximumFractionDigits: 2 })} Rit ({Number(item.pct || 0).toLocaleString('id-ID', { maximumFractionDigits: 1 })}%)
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

// Label angka Btg di atas setiap batang Distribusi Kebutuhan Bibit Sulam
const renderCustomBtgBarVal = (props: any, isDark: boolean) => {
  const { x, y, width, value } = props;
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return null;
  const numVal = Number(value);
  return (
    <text
      x={x + width / 2}
      y={y - 6}
      fill={isDark ? '#34d399' : '#059669'}
      stroke={isDark ? '#0f172a' : '#ffffff'}
      strokeWidth={2.5}
      strokeLinejoin="round"
      paintOrder="stroke fill"
      textAnchor="middle"
      fontSize={10}
      fontWeight="700"
      className="select-none pointer-events-none"
    >
      {numVal.toLocaleString('id-ID', { maximumFractionDigits: 6 })}
    </text>
  );
};

// Custom Label untuk Nilai Bar: tanpa badge, ketebalan sedang (600), kontras di mode terang & gelap
const renderCustomBarVal = (props: any, isDark: boolean) => {
  const { x, y, width, value } = props;
  if (!value || value === 0) return null;
  return (
    <text
      x={x + width / 2}
      y={y - 6}
      fill={isDark ? '#38bdf8' : '#0284c7'}
      stroke={isDark ? '#0f172a' : '#ffffff'}
      strokeWidth={2.5}
      strokeLinejoin="round"
      paintOrder="stroke fill"
      textAnchor="middle"
      fontSize={10.5}
      fontWeight="700"
      className="select-none pointer-events-none"
    >
      {value}
    </text>
  );
};

// Custom Label untuk Persentase Line: tanpa badge, ketebalan sedang (700), kontras di mode terang & gelap
const renderCustomLineVal = (props: any, isDark: boolean) => {
  const { x, y, value } = props;
  if (value === undefined || value === null) return null;
  return (
    <text
      x={x}
      y={y - 8}
      fill={isDark ? '#10b981' : '#059669'}
      stroke={isDark ? '#0f172a' : '#ffffff'}
      strokeWidth={2.5}
      strokeLinejoin="round"
      paintOrder="stroke fill"
      textAnchor="middle"
      fontSize={10.5}
      fontWeight="700"
      className="select-none pointer-events-none"
    >
      {value}%
    </text>
  );
};

export default function MonitorSulamView() {
  const { canEditMenuAccess, isMenuViewOnlyAccess } = useAuth();
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const canEditMonitor = canEditMenuAccess('sulam', 'monitor_sulam') && !isMenuViewOnlyAccess('sulam', 'monitor_sulam');
  const [priorityConfig, setPriorityConfig] = useState<SulamPrioritySettings>(() =>
    getDefaultSulamPrioritySettings()
  );
  const [isPriorityModalOpen, setIsPriorityModalOpen] = useState(false);
  const [draftPriorityConfig, setDraftPriorityConfig] = useState<SulamPrioritySettings>(() =>
    getDefaultSulamPrioritySettings()
  );
  const [activePriorityTab, setActivePriorityTab] = useState<SulamPriorityLevel>('1');
  const [isSavingPriorityConfig, setIsSavingPriorityConfig] = useState(false);
  const [priorityConfigFeedback, setPriorityConfigFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [dataRows, setDataRows] = useState<any[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [openRowProsesLokasi, setOpenRowProsesLokasi] = useState<string | null>(null);
  const [updatingProsesLokasi, setUpdatingProsesLokasi] = useState<string | null>(null);
  const [selectedDetailRow, setSelectedDetailRow] = useState<any | null>(null);

  // Summary & Charts State
  const [summaryCards, setSummaryCards] = useState<any>({
    order: 0,
    drop: 0,
    deviasi: 0,
    sulam: 0,
    pctDrop: 0,
    pctSulam: 0,
    bibitPerTk: 0,
  });
  const [wilayahSummary, setWilayahSummary] = useState<any[]>([]);
  const [umurForcingChart, setUmurForcingChart] = useState<any[]>([]);
  const [overallDropVsSulam, setOverallDropVsSulam] = useState<any[]>([]);
  const [sebaranBibitChart, setSebaranBibitChart] = useState<any[]>([]);
  const [distribusiKebutuhanBibitChart, setDistribusiKebutuhanBibitChart] = useState<any[]>([]);
  const [prosesList, setProsesList] = useState<string[]>([]);

  // Panel Drop Sulam Harian (Default Hari Ini + H-1 + Rentang Periode)
  const [dailyDropMode, setDailyDropMode] = useState<'both' | 'today' | 'yesterday'>('both');
  const [dailyDropPeriod, setDailyDropPeriod] = useState<SulamPeriodRange | null>(null);
  const [isHoveringDailyDropDonut, setIsHoveringDailyDropDonut] = useState<boolean>(false);
  const [hoveredTglRawatTooltip, setHoveredTglRawatTooltip] = useState<{
    text: string;
    x: number;
    y: number;
  } | null>(null);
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

  // Legend Toggles untuk 4 Grafik (Tombol bersih tanpa badge, redup saat hidden tanpa coret silang)
  const [showWilayahPctDrop, setShowWilayahPctDrop] = useState(true);
  const [showWilayahPctSulam, setShowWilayahPctSulam] = useState(true);
  const [showWilayahDrop, setShowWilayahDrop] = useState(true);
  const [showWilayahOrder, setShowWilayahOrder] = useState(true);
  const [showWilayahSulam, setShowWilayahSulam] = useState(true);

  const [showForcingDrop, setShowForcingDrop] = useState(true);
  const [showForcingSulam, setShowForcingSulam] = useState(true);

  const [showOverallDrop, setShowOverallDrop] = useState(true);
  const [showOverallSulam, setShowOverallSulam] = useState(true);

  // Filter Bar & Multi-Search & Sort
  const [search, setSearch] = useState('');
  const [selectedSearchLocations, setSelectedSearchLocations] = useState<string[]>([]);
  const [isSearchDropdownOpen, setIsSearchDropdownOpen] = useState(false);
  const [availableLocations, setAvailableLocations] = useState<string[]>([]);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [selectedWilayah, setSelectedWilayah] = useState<string[]>([]);
  const [selectedProses, setSelectedProses] = useState<string>('Proses');
  const [periodRange, setPeriodRange] = useState<SulamPeriodRange | null>(null);
  const [umurMin, setUmurMin] = useState<number>(-12);
  const [umurMax, setUmurMax] = useState<number>(0);
  const [selectedSpekFilter, setSelectedSpekFilter] = useState<string>('ALL');
  const [selectedAlasanFilter, setSelectedAlasanFilter] = useState<string>('ALL');
  const [selectedPrioritasFilter, setSelectedPrioritasFilter] = useState<string>('ALL');
  const [isWilayahOpen, setIsWilayahOpen] = useState(false);
  const wilayahTriggerRef = useRef<HTMLButtonElement>(null);
  const wilayahMobileStyle = useMobileDropdownStyle(isWilayahOpen, wilayahTriggerRef, {
    widthPx: 224,
    align: 'right',
  });
  const [isProsesOpen, setIsProsesOpen] = useState(false);
  const prosesDropdownRef = useRef<HTMLDivElement>(null);
  const [sortBy, setSortBy] = useState<string>('');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const pageSize = 50;

  useEffect(() => {
    const handleGlobalOutsideClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (isSearchDropdownOpen && !target.closest('.multisearch-container')) {
        setIsSearchDropdownOpen(false);
      }
      if (isWilayahOpen && !target.closest('.wilayah-dropdown-container')) {
        setIsWilayahOpen(false);
      }
    };
    document.addEventListener('mousedown', handleGlobalOutsideClick);
    return () => document.removeEventListener('mousedown', handleGlobalOutsideClick);
  }, [isSearchDropdownOpen, isWilayahOpen]);

  const searchSuggestions = useMemo(() => {
    const q = search.toUpperCase().trim();
    if (!q) {
      return availableLocations.filter((loc) => !selectedSearchLocations.includes(loc)).slice(0, 30);
    }
    if (!q.startsWith('0')) {
      return [];
    }
    return availableLocations
      .filter((loc) => loc.toUpperCase().startsWith(q) && !selectedSearchLocations.includes(loc))
      .slice(0, 30);
  }, [availableLocations, search, selectedSearchLocations]);

  const handleSort = (field: string, direction?: 'asc' | 'desc') => {
    if (direction) {
      setSortBy(field);
      setSortOrder(direction);
    } else if (sortBy === field) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortOrder('asc');
    }
    setPage(1);
  };

  const renderSortArrows = (field: string) => {
    const isFieldActive = sortBy === field;
    return (
      <span className="inline-flex flex-col ml-0.5 shrink-0 align-middle">
        <span
          role="button"
          tabIndex={0}
          title="Urutkan Naik (A-Z / Kecil-Besar / Terlama)"
          onClick={(e) => {
            e.stopPropagation();
            handleSort(field, 'asc');
          }}
          className="p-0 cursor-pointer leading-none"
        >
          <ChevronUp
            className={`w-2.5 h-2.5 -mb-0.5 transition-colors ${
              isFieldActive && sortOrder === 'asc'
                ? 'text-[#00873D] dark:text-emerald-400 stroke-[2.5]'
                : 'text-slate-500 dark:text-slate-400 stroke-[2.25] hover:text-emerald-600 dark:hover:text-emerald-400'
            }`}
          />
        </span>
        <span
          role="button"
          tabIndex={0}
          title="Urutkan Turun (Z-A / Besar-Kecil / Terbaru)"
          onClick={(e) => {
            e.stopPropagation();
            handleSort(field, 'desc');
          }}
          className="p-0 cursor-pointer leading-none"
        >
          <ChevronDown
            className={`w-2.5 h-2.5 transition-colors ${
              isFieldActive && sortOrder === 'desc'
                ? 'text-[#00873D] dark:text-emerald-400 stroke-[2.5]'
                : 'text-slate-500 dark:text-slate-400 stroke-[2.25] hover:text-emerald-600 dark:hover:text-emerald-400'
            }`}
          />
        </span>
      </span>
    );
  };

  useEffect(() => {
    if (!isProsesOpen) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (prosesDropdownRef.current && !prosesDropdownRef.current.contains(e.target as Node)) {
        setIsProsesOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [isProsesOpen]);

  useEffect(() => {
    if (!openRowProsesLokasi) return;
    const handleRowDropdownOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('.row-ketproses-dropdown')) {
        setOpenRowProsesLokasi(null);
      }
    };
    document.addEventListener('mousedown', handleRowDropdownOutside);
    return () => document.removeEventListener('mousedown', handleRowDropdownOutside);
  }, [openRowProsesLokasi]);

  const handleRowProsesChange = async (lokasi: string, nextStatus: 'Proses' | 'Selesai') => {
    try {
      setUpdatingProsesLokasi(lokasi);
      setOpenRowProsesLokasi(null);
      const res = await fetch('/api/sulam/monitoring', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lokasi, keteranganProses: nextStatus }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        alert(json.message || 'Gagal mengubah keterangan proses.');
        return;
      }
      await fetchData(true);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('sulam_updated'));
      }
    } catch {
      alert('Terjadi kesalahan jaringan saat mengubah status proses.');
    } finally {
      setUpdatingProsesLokasi(null);
    }
  };

  const fetchData = async (isSilent = false) => {
    try {
      if (!isSilent && dataRows.length === 0) setLoading(true);
      const wilParam =
        selectedWilayah.length > 0 && selectedWilayah.length < WILAYAH_LIST.length
          ? selectedWilayah.join(',')
          : '';
      const params = new URLSearchParams({
        page: page.toString(),
        limit: pageSize.toString(),
      });
      if (search.trim()) params.set('search', search.trim());
      if (selectedSearchLocations.length > 0) params.set('locations', selectedSearchLocations.join(','));
      if (wilParam) params.set('wilayah', wilParam);
      if (selectedProses && selectedProses !== 'ALL') params.set('proses', selectedProses);
      if (periodRange) {
        params.set('year', String(periodRange.year));
        params.set('startMonth', String(periodRange.startMonth));
        params.set('endMonth', String(periodRange.endMonth));
      }
      if (!(umurMin <= -12 && umurMax >= 0)) {
        params.set('umurMin', String(umurMin));
        params.set('umurMax', String(umurMax));
      }
      if (selectedSpekFilter && selectedSpekFilter !== 'ALL') {
        params.set('spekBibit', selectedSpekFilter);
      }
      if (selectedAlasanFilter && selectedAlasanFilter !== 'ALL') {
        params.set('alasanSulam', selectedAlasanFilter);
      }
      if (selectedPrioritasFilter && selectedPrioritasFilter !== 'ALL') {
        params.set('prioritas', selectedPrioritasFilter);
      }
      if (sortBy) {
        params.set('sortBy', sortBy);
        params.set('sortOrder', sortOrder);
      }

      const res = await fetch(`/api/sulam/monitoring?${params.toString()}`);
      const json = await res.json();
      if (json.success) {
        setDataRows(json.rows || []);
        if (json.summaryCards) setSummaryCards(json.summaryCards);
        if (json.wilayahSummary) setWilayahSummary(json.wilayahSummary);
        if (json.umurForcingChart) setUmurForcingChart(json.umurForcingChart);
        if (json.overallDropVsSulam) setOverallDropVsSulam(json.overallDropVsSulam);
        if (json.sebaranBibitChart) setSebaranBibitChart(json.sebaranBibitChart);
        if (json.distribusiKebutuhanBibitChart) setDistribusiKebutuhanBibitChart(json.distribusiKebutuhanBibitChart);
        if (json.prosesList) setProsesList(json.prosesList);
        if (json.priorityConfig) setPriorityConfig(json.priorityConfig);
        if (Array.isArray(json.availableLocations)) setAvailableLocations(json.availableLocations);
        if (json.pagination) setTotalCount(json.pagination.total);
      }
    } catch (err) {
      console.error('Error fetching sulam monitoring:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchData(dataRows.length > 0);
    }, 120);
    return () => clearTimeout(timer);
  }, [
    page,
    search,
    selectedSearchLocations,
    selectedWilayah,
    selectedProses,
    periodRange,
    umurMin,
    umurMax,
    selectedSpekFilter,
    selectedAlasanFilter,
    selectedPrioritasFilter,
    sortBy,
    sortOrder,
  ]);

  const fetchDailyDropData = async () => {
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
  };

  useEffect(() => {
    fetchDailyDropData();
  }, [dailyDropMode, dailyDropPeriod]);

  // Real-time auto-sync saat ada pembaruan data master sulam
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
  }, [
    page,
    search,
    selectedSearchLocations,
    selectedWilayah,
    selectedProses,
    periodRange,
    umurMin,
    umurMax,
    selectedSpekFilter,
    selectedAlasanFilter,
    selectedPrioritasFilter,
    sortBy,
    sortOrder,
    dailyDropMode,
    dailyDropPeriod,
  ]);

  const handleToggleWilayah = (wil: string) => {
    if (selectedWilayah.includes(wil)) {
      setSelectedWilayah(selectedWilayah.filter((w) => w !== wil));
    } else {
      setSelectedWilayah([...selectedWilayah, wil]);
    }
    setPage(1);
  };

  const handleSelectAllWilayah = () => {
    if (selectedWilayah.length === WILAYAH_LIST.length || selectedWilayah.length === 0) {
      setSelectedWilayah([]);
    } else {
      setSelectedWilayah([...WILAYAH_LIST]);
    }
    setPage(1);
  };

  const getWilayahLabel = () => {
    if (selectedWilayah.length === 0 || selectedWilayah.length === WILAYAH_LIST.length) {
      return 'Semua Wilayah';
    }
    if (selectedWilayah.length === 1) {
      return selectedWilayah[0];
    }
    return `${selectedWilayah.length} Wilayah`;
  };

  const exportHref = useMemo(() => {
    const params = new URLSearchParams();
    if (selectedProses && selectedProses !== 'ALL') params.set('proses', selectedProses);
    else if (selectedProses === 'ALL') params.set('proses', 'ALL');
    const wilParam =
      selectedWilayah.length > 0 && selectedWilayah.length < WILAYAH_LIST.length
        ? selectedWilayah.join(',')
        : '';
    if (wilParam) params.set('wilayah', wilParam);
    if (search.trim()) params.set('search', search.trim());
    if (selectedSearchLocations.length > 0) params.set('locations', selectedSearchLocations.join(','));
    if (periodRange) {
      params.set('year', String(periodRange.year));
      params.set('startMonth', String(periodRange.startMonth));
      params.set('endMonth', String(periodRange.endMonth));
    }
    if (!(umurMin <= -12 && umurMax >= 0)) {
      params.set('umurMin', String(umurMin));
      params.set('umurMax', String(umurMax));
    }
    if (selectedSpekFilter && selectedSpekFilter !== 'ALL') {
      params.set('spekBibit', selectedSpekFilter);
    }
    if (selectedAlasanFilter && selectedAlasanFilter !== 'ALL') {
      params.set('alasanSulam', selectedAlasanFilter);
    }
    if (selectedPrioritasFilter && selectedPrioritasFilter !== 'ALL') {
      params.set('prioritas', selectedPrioritasFilter);
    }
    if (sortBy) {
      params.set('sortBy', sortBy);
      params.set('sortOrder', sortOrder);
    }
    const qs = params.toString();
    return qs ? `/api/sulam/export?${qs}` : '/api/sulam/export';
  }, [
    selectedProses,
    selectedWilayah,
    search,
    selectedSearchLocations,
    periodRange,
    umurMin,
    umurMax,
    selectedSpekFilter,
    selectedAlasanFilter,
    sortBy,
    sortOrder,
  ]);

  const totalPages = Math.ceil(totalCount / pageSize) || 1;

  return (
    <div className="space-y-6">
      {/* 1. Top Banner & Export Excel */}
      <div className="bg-gradient-to-r from-teal-700 via-emerald-600 to-emerald-700 rounded-2xl p-4 sm:p-5 text-white shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="p-1.5 rounded-lg bg-white/20 backdrop-blur-xs">
              <Sprout className="w-4 h-4 text-white" />
            </span>
            <h2 className="text-base sm:text-lg font-black tracking-tight">Monitoring List Sulam</h2>
          </div>
          <p className="text-xs text-white/80 max-w-xl">
            Tabel summary dinamis dan dashboard analitik pemenuhan order, drop ritase, serta realisasi sulam bibit per wilayah.
          </p>
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 w-full sm:w-auto">
          {/* Filter Keterangan Proses (Custom Dropdown dengan Chevron Berputar & Outside Click) */}
          {prosesList.length > 0 && (
            <div className="relative shrink-0" ref={prosesDropdownRef}>
              <button
                type="button"
                onClick={() => setIsProsesOpen((prev) => !prev)}
                className="inline-flex items-center justify-between gap-2 min-w-[136px] sm:min-w-[160px] px-3.5 py-2 rounded-xl text-xs font-bold bg-white/10 hover:bg-white/20 text-white backdrop-blur-xs transition-colors border border-white/20 cursor-pointer focus:outline-hidden whitespace-nowrap"
                aria-expanded={isProsesOpen}
              >
                <span className="whitespace-nowrap">
                  {selectedProses === 'ALL' ? 'Semua Proses' : selectedProses}
                </span>
                <ChevronDown
                  className={`w-4 h-4 shrink-0 text-white/90 transition-transform duration-200 ${
                    isProsesOpen ? 'rotate-180' : 'rotate-0'
                  }`}
                />
              </button>

              {isProsesOpen && (
                <div className="absolute left-0 sm:left-auto sm:right-0 top-full mt-1.5 w-full min-w-[200px] sm:w-56 max-h-64 overflow-y-auto rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl z-50 py-1 divide-y divide-slate-100 dark:divide-slate-800 animate-in fade-in zoom-in-95 duration-100">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedProses('ALL');
                      setPage(1);
                      setIsProsesOpen(false);
                    }}
                    className={`w-full px-3.5 py-2 text-left text-xs flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                      selectedProses === 'ALL'
                        ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 font-bold'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium'
                    }`}
                  >
                    <span>Semua Proses</span>
                    {selectedProses === 'ALL' && <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                  </button>
                  {prosesList
                    .filter((pr) => pr.trim().toLowerCase() !== 'pangkas produksi')
                    .map((pr) => (
                    <button
                      key={pr}
                      type="button"
                      onClick={() => {
                        setSelectedProses(pr);
                        setPage(1);
                        setIsProsesOpen(false);
                      }}
                      className={`w-full px-3.5 py-2 text-left text-xs flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                        selectedProses === pr
                          ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 font-bold'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium'
                      }`}
                    >
                      <span className="truncate">{pr}</span>
                      {selectedProses === pr && <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Filter Periode Tahun / Rentang Bulan (di sebelah kanan Semua Proses) */}
          <SulamPeriodPicker
            value={periodRange}
            onChange={(next) => {
              setPeriodRange(next);
              setPage(1);
            }}
            variant="banner"
            align="right"
          />

          <a
            href={exportHref}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-white text-emerald-800 hover:bg-emerald-50 transition-colors shadow-xs cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Ekspor Excel</span>
          </a>
        </div>
      </div>

      {/* 2. 6 KPI Summary Cards (Order, Drop, Real Sulam, % Drop, % Sulam, Jumlah Bibit/TK) */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {/* Card 1: Order */}
        <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Order</span>
            <span className="p-1 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400">
              <Package className="w-3.5 h-3.5" />
            </span>
          </div>
          <div>
            <div className="text-xl font-black text-slate-800 dark:text-slate-100 font-mono">
              {summaryCards.order} <span className="text-[11px] font-normal text-slate-400 font-sans">Rit</span>
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5">Total permintaan rit</div>
          </div>
        </div>

        {/* Card 2: Drop */}
        <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Drop</span>
            <span className="p-1 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
              <Truck className="w-3.5 h-3.5" />
            </span>
          </div>
          <div>
            <div className="text-xl font-black text-amber-600 dark:text-amber-400 font-mono">
              {summaryCards.drop} <span className="text-[11px] font-normal text-slate-400 font-sans">Rit</span>
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5">Total drop ritase</div>
          </div>
        </div>

        {/* Card 3: Real Sulam */}
        <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Real Sulam</span>
            <span className="p-1 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="w-3.5 h-3.5" />
            </span>
          </div>
          <div>
            <div className="text-xl font-black text-emerald-600 dark:text-emerald-400 font-mono">
              {summaryCards.sulam} <span className="text-[11px] font-normal text-slate-400 font-sans">Rit</span>
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5">Total real sulam</div>
          </div>
        </div>

        {/* Card 4: % Drop */}
        <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">% Drop</span>
            <span className="p-1 rounded-lg bg-cyan-500/10 text-cyan-600 dark:text-cyan-400">
              <Percent className="w-3.5 h-3.5" />
            </span>
          </div>
          <div>
            <div className="text-xl font-black text-cyan-600 dark:text-cyan-400 font-mono">
              {summaryCards.pctDrop}%
            </div>
            <div className="mt-2 w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-cyan-500 to-sky-400 rounded-full transition-all duration-500"
                style={{ width: `${Math.min(100, Math.max(0, Number(summaryCards.pctDrop) || 0))}%` }}
              />
            </div>
            <div className="text-[10px] text-slate-400 mt-1.5">Rata-rata (Total % / 7)</div>
          </div>
        </div>

        {/* Card 5: % Sulam */}
        <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">% Sulam</span>
            <span className="p-1 rounded-lg bg-teal-500/10 text-teal-600 dark:text-teal-400">
              <TrendingUp className="w-3.5 h-3.5" />
            </span>
          </div>
          <div>
            <div className="text-xl font-black text-teal-600 dark:text-teal-400 font-mono">
              {summaryCards.pctSulam}%
            </div>
            <div className="mt-2 w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-teal-500 to-emerald-500 rounded-full transition-all duration-500"
                style={{ width: `${Math.min(100, Math.max(0, Number(summaryCards.pctSulam) || 0))}%` }}
              />
            </div>
            <div className="text-[10px] text-slate-400 mt-1.5">Rata-rata (Total % / 7)</div>
          </div>
        </div>

        {/* Card 6: Jumlah Bibit/TK */}
        <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Jumlah Bibit/TK</span>
            <span className="p-1 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
              <Sprout className="w-3.5 h-3.5" />
            </span>
          </div>
          <div>
            <div className="text-xl font-black text-indigo-600 dark:text-indigo-400 font-mono">
              {Number(summaryCards.bibitPerTk ?? 0).toLocaleString('id-ID', {
                minimumFractionDigits: 1,
                maximumFractionDigits: 1,
              })}{' '}
              <span className="text-[11px] font-normal text-slate-400 font-sans">Btg/TK</span>
            </div>
            <div className="text-[10px] text-slate-400 mt-1.5">Rata-rata (Total / 7)</div>
          </div>
        </div>
      </div>

      {/* 3. GRAFIK MONITOR SULAM: 5 VISUALISASI */}
      <div className="space-y-6">
        {/* BARIS ATAS: Sebaran Kebutuhan Bibit / Kelas (kiri) + Distribusi Kebutuhan Bibit Sulam (tengah) + Distribusi/Umur Tanaman (kanan) */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-[minmax(215px,2.4fr)_minmax(0,5.2fr)_minmax(0,4.4fr)] gap-5 items-stretch">
          {/* Baris Atas Kiri: Donat Sebaran Kebutuhan Bibit / Kelas (ukuran sedikit lebih kecil) */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-2xs flex flex-col justify-between space-y-2">
            <div className="space-y-0.5">
              <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                Sebaran Kebutuhan Bibit / Kelas
              </h4>
              <p className="text-[11px] text-slate-500 leading-snug">
                Proporsi sisa kebutuhan ritase bibit sulam per kelas ({selectedProses === 'ALL' ? 'Semua Proses' : selectedProses})
              </p>
            </div>
            <div className="flex flex-col items-center justify-center flex-1 py-1">
              {sebaranBibitChart.length === 0 ? (
                <div className="py-12 flex items-center justify-center text-xs text-slate-400 italic text-center">
                  Tidak ada sisa kebutuhan bibit untuk ditampilkan.
                </div>
              ) : (
                <div className="w-full flex flex-col items-center justify-center py-1">
                  <div className="relative w-full max-w-[260px] sm:max-w-[220px] h-[185px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={sebaranBibitChart}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={50}
                          outerRadius={80}
                          paddingAngle={3}
                          stroke="none"
                        >
                          {sebaranBibitChart.map((entry, index) => (
                            <Cell key={`donut-${index}`} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip
                          content={<CustomSebaranBibitTooltip />}
                          allowEscapeViewBox={{ x: false, y: true }}
                          wrapperStyle={{ zIndex: 9999, outline: 'none', width: 'max-content', maxWidth: 'calc(100vw - 2rem)' }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none px-3 text-center">
                      <span className="text-lg sm:text-xl font-black text-slate-900 dark:text-white tracking-tight leading-none">
                        {Number(
                          sebaranBibitChart.reduce((acc, d) => acc + Number(d.value || 0), 0).toFixed(2)
                        ).toLocaleString('id-ID', { maximumFractionDigits: 2 })}
                      </span>
                      <span className="text-[7.5px] sm:text-[8px] font-extrabold text-slate-400 uppercase tracking-wide mt-1 text-center leading-tight">
                        Sisa Kebutuhan
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Baris Atas Tengah: Grafik Baru Distribusi Kebutuhan Bibit Sulam */}
          <div className="md:col-span-2 lg:col-span-1 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 shadow-2xs flex flex-col justify-between space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="space-y-0.5">
                <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                  Distribusi Kebutuhan Bibit Sulam
                </h4>
                <p className="text-[11px] text-slate-500">
                  Kebutuhan batang (Btg) berdasarkan Jenis Bibit ({selectedProses === 'ALL' ? 'Semua Proses' : selectedProses})
                </p>
              </div>
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 shrink-0">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#059669] dark:bg-[#10b981]" />
                <span>Btg</span>
              </div>
            </div>
            <div className="h-72 w-full pt-1">
              {distribusiKebutuhanBibitChart.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-slate-400 italic">
                  Tidak ada data spek bibit sulam.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={distribusiKebutuhanBibitChart}
                    margin={{ top: 22, right: 12, bottom: 26, left: 6 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke={isDark ? '#334155' : '#cbd5e1'}
                      opacity={isDark ? 0.25 : 0.8}
                    />
                    <XAxis
                      dataKey="jenisBibit"
                      interval={0}
                      angle={-25}
                      textAnchor="end"
                      height={64}
                      tick={{ fontSize: 10, fill: isDark ? '#94a3b8' : '#1e293b', fontWeight: 700 }}
                      tickLine={false}
                      axisLine={{ stroke: isDark ? '#475569' : '#94a3b8' }}
                    />
                    <YAxis
                      tick={{ fontSize: 10.5, fill: isDark ? '#94a3b8' : '#1e293b', fontWeight: 600 }}
                      tickLine={false}
                      axisLine={false}
                      width={52}
                      tickFormatter={(val: any) => Number(val).toLocaleString('id-ID')}
                    />
                    <Tooltip
                      content={<CustomDistribusiBibitTooltip />}
                      wrapperStyle={{ zIndex: 9999, outline: 'none' }}
                    />
                    <Bar
                      dataKey="btg"
                      name="Btg"
                      fill={isDark ? '#10b981' : '#059669'}
                      radius={[6, 6, 0, 0]}
                      maxBarSize={36}
                      label={(props: any) => renderCustomBtgBarVal(props, isDark)}
                    />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          {/* Baris Atas Kanan: Grafik Distribusi/Umur Tanaman */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 shadow-2xs flex flex-col justify-between space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="space-y-0.5">
                <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                  Distribusi/Umur Tanaman
                </h4>
                <p className="text-[11px] text-slate-500">
                  Batang: %Drop • Garis: %Sulam berdasarkan umur forcing ({selectedProses === 'ALL' ? 'Semua Proses' : selectedProses})
                </p>
              </div>
              {/* Tombol Legenda di Atas */}
              <div className="flex items-center gap-3 pt-1 sm:pt-0 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowForcingDrop((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer transition-opacity duration-150 select-none ${
                    showForcingDrop ? 'opacity-100 text-slate-700 dark:text-slate-300' : 'opacity-35 hover:opacity-70 text-slate-400 dark:text-slate-500'
                  }`}
                  title="Klik untuk tampilkan/sembunyikan % Drop"
                >
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#0284c7] dark:bg-[#0ea5e9]" />
                  <span>% Drop</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowForcingSulam((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer transition-opacity duration-150 select-none ${
                    showForcingSulam ? 'opacity-100 text-slate-700 dark:text-slate-300' : 'opacity-35 hover:opacity-70 text-slate-400 dark:text-slate-500'
                  }`}
                  title="Klik untuk tampilkan/sembunyikan % Sulam"
                >
                  <span className="w-2.5 h-0.5 rounded-full bg-[#059669] dark:bg-[#10b981]" />
                  <span>% Sulam</span>
                </button>
              </div>
            </div>
            <div className="h-72 w-full pt-2">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={umurForcingChart} margin={{ top: 20, right: 12, bottom: 20, left: -4 }}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke={isDark ? '#334155' : '#cbd5e1'}
                    opacity={isDark ? 0.25 : 0.8}
                  />
                  <XAxis
                    dataKey="kategori"
                    interval={0}
                    tick={{ fontSize: 10.5, fill: isDark ? '#94a3b8' : '#1e293b', fontWeight: 700 }}
                    tickLine={false}
                    axisLine={{ stroke: isDark ? '#475569' : '#94a3b8' }}
                  />
                  <YAxis
                    domain={[
                      0,
                      (dataMax: number) =>
                        Math.max(100, Math.ceil((Number.isFinite(dataMax) ? dataMax : 100) / 10) * 10),
                    ]}
                    tick={{ fontSize: 11, fill: isDark ? '#94a3b8' : '#1e293b', fontWeight: 600 }}
                    tickLine={false}
                    axisLine={false}
                    unit="%"
                  />
                  <Tooltip
                    content={
                      <CustomUmurTanamanTooltip
                        data={umurForcingChart}
                        showDrop={showForcingDrop}
                        showSulam={showForcingSulam}
                      />
                    }
                  />
                  {showForcingDrop && (
                    <Bar
                      dataKey="pctDrop"
                      name="% Drop"
                      fill={isDark ? '#0ea5e9' : '#0284c7'}
                      radius={[6, 6, 0, 0]}
                      maxBarSize={28}
                      label={(props: any) => renderCustomBarVal(props, isDark)}
                    />
                  )}
                  {showForcingSulam && (
                    <Line
                      type="linear"
                      dataKey="pctSulam"
                      name="% Sulam"
                      connectNulls={false}
                      stroke={isDark ? '#10b981' : '#059669'}
                      strokeWidth={isDark ? 2.5 : 3}
                      dot={{ r: 4, fill: isDark ? '#10b981' : '#059669', stroke: isDark ? '#0f172a' : '#ffffff', strokeWidth: 1.5 }}
                      label={(props: any) => renderCustomLineVal(props, isDark)}
                    />
                  )}
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* BARIS BAWAH: %Drop vs %Sulam (kiri, ukuran tetap) + Progres Drop % Sulam Per Wilayah (kanan, menyesuaikan sisa lebar) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Baris Bawah Kiri: Batang %Drop vs %Sulam */}
          <div className="lg:col-span-3 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-2xs flex flex-col justify-between space-y-2">
            <div className="space-y-0.5">
              <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                %Drop vs %Sulam
              </h4>
              <p className="text-[11px] text-slate-500 leading-snug">
                Perbandingan rata-rata %Drop dan %Sulam
              </p>
            </div>
            <div className="h-56 flex-1 min-h-[220px] w-full pt-1">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={overallDropVsSulam.filter((d) => {
                    if (d.name === '% Drop') return showOverallDrop;
                    if (d.name === '% Sulam') return showOverallSulam;
                    return true;
                  })}
                  margin={{ top: 20, right: 16, bottom: 6, left: -10 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke={isDark ? '#334155' : '#cbd5e1'}
                    opacity={isDark ? 0.25 : 0.8}
                  />
                  <XAxis
                    dataKey="name"
                    tick={false}
                    tickLine={false}
                    height={6}
                    axisLine={{ stroke: isDark ? '#64748b' : '#94a3b8', opacity: isDark ? 0.3 : 0.7 }}
                  />
                  <YAxis
                    domain={[0, 100]}
                    tick={{ fontSize: 10.5, fill: isDark ? '#94a3b8' : '#1e293b', fontWeight: 700 }}
                    tickLine={false}
                    axisLine={false}
                    unit="%"
                  />
                  <Tooltip
                    content={<CustomOverallDropVsSulamTooltip />}
                    wrapperStyle={{ zIndex: 9999, outline: 'none' }}
                  />
                  <Bar
                    dataKey="value"
                    radius={[8, 8, 0, 0]}
                    maxBarSize={52}
                    label={(props: any) => renderCustomBarVal(props, isDark)}
                  >
                    {overallDropVsSulam
                      .filter((d) => {
                        if (d.name === '% Drop') return showOverallDrop;
                        if (d.name === '% Sulam') return showOverallSulam;
                        return true;
                      })
                      .map((entry, index) => (
                        <Cell
                          key={`cell-${index}`}
                          fill={
                            entry.name === '% Drop'
                              ? (isDark ? '#0ea5e9' : '#0284c7')
                              : entry.name === '% Sulam'
                                ? (isDark ? '#10b981' : '#059669')
                                : entry.fill
                          }
                        />
                      ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            {/* Tombol Legenda di Bawah */}
            <div className="flex items-center justify-center gap-4 pt-1 pb-2.5">
              <button
                type="button"
                onClick={() => setShowOverallDrop((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer transition-opacity duration-150 select-none ${
                  showOverallDrop ? 'opacity-100 text-slate-700 dark:text-slate-300' : 'opacity-35 hover:opacity-70 text-slate-400 dark:text-slate-500'
                }`}
                title="Klik untuk tampilkan/sembunyikan % Drop"
              >
                <span className="w-2.5 h-2.5 rounded-xs shrink-0 bg-[#0284c7] dark:bg-[#0ea5e9]" />
                <span>% Drop</span>
              </button>

              <button
                type="button"
                onClick={() => setShowOverallSulam((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer transition-opacity duration-150 select-none ${
                  showOverallSulam ? 'opacity-100 text-slate-700 dark:text-slate-300' : 'opacity-35 hover:opacity-70 text-slate-400 dark:text-slate-500'
                }`}
                title="Klik untuk tampilkan/sembunyikan % Sulam"
              >
                <span className="w-2.5 h-2.5 rounded-xs shrink-0 bg-[#059669] dark:bg-[#10b981]" />
                <span>% Sulam</span>
              </button>
            </div>
          </div>

          {/* Baris Bawah Kanan: Grafik Progres Drop % Sulam Per Wilayah */}
          <div className="lg:col-span-9 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 shadow-2xs space-y-3">
            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-2.5">
              <div className="space-y-0.5">
                <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                  Progres Drop % Sulam Per Wilayah
                </h4>
                <p className="text-[11px] text-slate-500">
                  Batang: Order, Drop, Sulam (Rit) • Garis: %Drop & %Sulam
                </p>
              </div>
              {/* Tombol Legenda di Atas */}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-1 xl:pt-0">
                <button
                  type="button"
                  onClick={() => setShowWilayahPctDrop((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer transition-opacity duration-150 select-none ${
                    showWilayahPctDrop ? 'opacity-100 text-slate-700 dark:text-slate-300' : 'opacity-35 hover:opacity-70 text-slate-400 dark:text-slate-500'
                  }`}
                  title="Klik untuk tampilkan/sembunyikan % Drop"
                >
                  <span className="w-2.5 h-0.5 rounded-full bg-[#0891b2] dark:bg-[#06b6d4]" />
                  <span>% Drop</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowWilayahPctSulam((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer transition-opacity duration-150 select-none ${
                    showWilayahPctSulam ? 'opacity-100 text-slate-700 dark:text-slate-300' : 'opacity-35 hover:opacity-70 text-slate-400 dark:text-slate-500'
                  }`}
                  title="Klik untuk tampilkan/sembunyikan % Sulam"
                >
                  <span className="w-2.5 h-0.5 rounded-full bg-[#7c3aed] dark:bg-[#8b5cf6]" />
                  <span>% Sulam</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowWilayahDrop((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer transition-opacity duration-150 select-none ${
                    showWilayahDrop ? 'opacity-100 text-slate-700 dark:text-slate-300' : 'opacity-35 hover:opacity-70 text-slate-400 dark:text-slate-500'
                  }`}
                  title="Klik untuk tampilkan/sembunyikan Drop"
                >
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#d97706] dark:bg-[#f59e0b]" />
                  <span>Drop</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowWilayahOrder((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer transition-opacity duration-150 select-none ${
                    showWilayahOrder ? 'opacity-100 text-slate-700 dark:text-slate-300' : 'opacity-35 hover:opacity-70 text-slate-400 dark:text-slate-500'
                  }`}
                  title="Klik untuk tampilkan/sembunyikan Order"
                >
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#2563eb] dark:bg-[#3b82f6]" />
                  <span>Order</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowWilayahSulam((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer transition-opacity duration-150 select-none ${
                    showWilayahSulam ? 'opacity-100 text-slate-700 dark:text-slate-300' : 'opacity-35 hover:opacity-70 text-slate-400 dark:text-slate-500'
                  }`}
                  title="Klik untuk tampilkan/sembunyikan Sulam"
                >
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#059669] dark:bg-[#10b981]" />
                  <span>Sulam</span>
                </button>
              </div>
            </div>
            <div className="h-72 sm:h-80 w-full pt-2">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={wilayahSummary} margin={{ top: 20, right: 15, bottom: 20, left: 5 }}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke={isDark ? '#334155' : '#cbd5e1'}
                    opacity={isDark ? 0.25 : 0.8}
                  />
                  <XAxis
                    dataKey="wilayah"
                    tick={{ fontSize: 11, fill: isDark ? '#94a3b8' : '#1e293b', fontWeight: 700 }}
                    tickLine={false}
                    axisLine={{ stroke: isDark ? '#475569' : '#94a3b8' }}
                  />
                  <YAxis
                    yAxisId="left"
                    tick={{ fontSize: 11, fill: isDark ? '#94a3b8' : '#1e293b', fontWeight: 600 }}
                    tickLine={false}
                    axisLine={false}
                    unit=" Rit"
                  />
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    domain={[0, 100]}
                    tick={{ fontSize: 11, fill: isDark ? '#10b981' : '#059669', fontWeight: 700 }}
                    tickLine={false}
                    axisLine={false}
                    unit="%"
                  />
                  <Tooltip
                    content={<CustomWilayahTooltip />}
                    wrapperStyle={{ zIndex: 9999, outline: 'none' }}
                  />
                  {showWilayahOrder && (
                    <Bar yAxisId="left" dataKey="order" name="Order" fill={isDark ? '#3b82f6' : '#2563eb'} radius={[4, 4, 0, 0]} maxBarSize={28} />
                  )}
                  {showWilayahDrop && (
                    <Bar yAxisId="left" dataKey="drop" name="Drop" fill={isDark ? '#f59e0b' : '#d97706'} radius={[4, 4, 0, 0]} maxBarSize={28} />
                  )}
                  {showWilayahSulam && (
                    <Bar yAxisId="left" dataKey="sulam" name="Sulam" fill={isDark ? '#10b981' : '#059669'} radius={[4, 4, 0, 0]} maxBarSize={28} />
                  )}
                  {showWilayahPctDrop && (
                    <Line
                      yAxisId="right"
                      type="linear"
                      dataKey="pctDrop"
                      name="% Drop"
                      stroke={isDark ? '#06b6d4' : '#0891b2'}
                      strokeWidth={isDark ? 2 : 2.5}
                      dot={{ r: 3.5, fill: isDark ? '#06b6d4' : '#0891b2', stroke: isDark ? '#0f172a' : '#ffffff', strokeWidth: 1.5 }}
                    />
                  )}
                  {showWilayahPctSulam && (
                    <Line
                      yAxisId="right"
                      type="linear"
                      dataKey="pctSulam"
                      name="% Sulam"
                      stroke={isDark ? '#8b5cf6' : '#7c3aed'}
                      strokeWidth={isDark ? 2 : 2.5}
                      dot={{ r: 3.5, fill: isDark ? '#8b5cf6' : '#7c3aed', stroke: isDark ? '#0f172a' : '#ffffff', strokeWidth: 1.5 }}
                    />
                  )}
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>

      {/* 4. Summary Monitor Sulam Per Wilayah Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-2xs space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <BarChart3 className="w-4 h-4" />
            </span>
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
              Summary Monitor Sulam Per Wilayah
            </h3>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-x-auto shadow-2xs">
          <table className="w-full text-center border-separate border-spacing-0 text-xs whitespace-nowrap">
            <thead className="sticky top-0 z-20 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold border-b border-slate-200 dark:border-slate-700">
              <tr className="bg-slate-100 dark:bg-slate-800">
                <th className="py-2.5 px-3 border-r border-b border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-center w-24">Wilayah</th>
                <th className="py-2.5 px-3 border-r border-b border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-center">Order (Rit)</th>
                <th className="py-2.5 px-3 border-r border-b border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-center">Drop (Rit)</th>
                <th className="py-2.5 px-3 border-r border-b border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-center">Real Sulam (Rit)</th>
                <th className="py-2.5 px-3 border-r border-b border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-center">% Drop</th>
                <th className="py-2.5 px-3 border-b border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-center">% Sulam</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono text-slate-800 dark:text-slate-200">
              {wilayahSummary.map((item) => (
                <tr key={item.wilayah} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                  <td className="py-2 px-3 border-r border-slate-200/70 dark:border-slate-800/70 font-bold font-sans">
                    {item.wilayah}
                  </td>
                  <td className="py-2 px-3 border-r border-slate-200/70 dark:border-slate-800/70 text-blue-600 dark:text-blue-400 font-bold">
                    {item.order}
                  </td>
                  <td className="py-2 px-3 border-r border-slate-200/70 dark:border-slate-800/70 text-amber-600 dark:text-amber-400 font-bold">
                    {item.drop}
                  </td>
                  <td className="py-2 px-3 border-r border-slate-200/70 dark:border-slate-800/70 text-emerald-600 dark:text-emerald-400 font-bold">
                    {item.sulam}
                  </td>
                  <td className="py-2 px-3 border-r border-slate-200/70 dark:border-slate-800/70 font-sans">
                    <span className="font-semibold text-cyan-600 dark:text-cyan-400">
                      {item.pctDrop}%
                    </span>
                  </td>
                  <td className="py-2 px-3 font-sans">
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                      {item.pctSulam}%
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
            {/* Total Row */}
            <tfoot className="bg-slate-100/90 dark:bg-slate-800/90 font-bold border-t-2 border-slate-300 dark:border-slate-700 font-mono text-slate-900 dark:text-white">
              <tr>
                <td className="py-2.5 px-3 border-r border-slate-200 dark:border-slate-700 font-sans">
                  Total
                </td>
                <td className="py-2.5 px-3 border-r border-slate-200 dark:border-slate-700 text-blue-600 dark:text-blue-400">
                  {summaryCards.order}
                </td>
                <td className="py-2.5 px-3 border-r border-slate-200 dark:border-slate-700 text-amber-600 dark:text-amber-400">
                  {summaryCards.drop}
                </td>
                <td className="py-2.5 px-3 border-r border-slate-200 dark:border-slate-700 text-emerald-600 dark:text-emerald-400">
                  {summaryCards.sulam}
                </td>
                <td className="py-2.5 px-3 border-r border-slate-200 dark:border-slate-700 text-cyan-600 dark:text-cyan-400">
                  {summaryCards.pctDrop}%
                </td>
                <td className="py-2.5 px-3 text-emerald-600 dark:text-emerald-400">
                  {summaryCards.pctSulam}%
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* 4.5 PANEL DROP SULAM HARIAN (DI ATAS TABEL LISTSULAM) */}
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

      {/* 5. Filter Bar & Controls Untuk Main Table */}
      <div className={`p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-wrap items-center justify-between gap-3 relative ${isSearchDropdownOpen || isWilayahOpen ? 'z-50' : 'z-40'}`}>
        {/* Multi-Search Box Cepat dengan Tags Lokasi & Tombol Silang Lingkaran */}
        <div className={`relative w-full sm:w-80 multisearch-container ${isSearchDropdownOpen ? 'z-50' : 'z-20'}`}>
          <div
            onClick={() => {
              setIsSearchDropdownOpen(true);
              searchInputRef.current?.focus();
            }}
            className="w-full min-h-[38px] px-2.5 py-1 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center gap-1.5 cursor-text focus-within:ring-2 focus-within:ring-emerald-500 focus-within:border-transparent transition-all shadow-2xs"
          >
            <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />

            {/* Tag chips lokasi yang dipilih */}
            {selectedSearchLocations.map((loc) => (
              <span
                key={loc}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700 text-xs font-bold shadow-2xs"
              >
                <span>{loc}</span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedSearchLocations((prev) => prev.filter((item) => item !== loc));
                    setPage(1);
                  }}
                  className="text-emerald-500 hover:text-emerald-700 dark:hover:text-emerald-200 cursor-pointer p-0.5 transition-colors"
                  title={`Hapus filter ${loc}`}
                >
                  <XCircle className="w-3.5 h-3.5" />
                </button>
              </span>
            ))}

            <input
              ref={searchInputRef}
              type="text"
              value={search}
              onClick={(e) => {
                e.stopPropagation();
                setIsSearchDropdownOpen(true);
              }}
              onFocus={() => setIsSearchDropdownOpen(true)}
              onChange={(e) => {
                setSearch(e.target.value);
                setIsSearchDropdownOpen(true);
                setPage(1);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && search.trim()) {
                  e.preventDefault();
                  const val = search.trim().toUpperCase();
                  if (val.startsWith('0') && !selectedSearchLocations.includes(val)) {
                    setSelectedSearchLocations((prev) => [...prev, val]);
                    setSearch('');
                  }
                  setIsSearchDropdownOpen(true);
                  setPage(1);
                } else if (e.key === 'Backspace' && !search && selectedSearchLocations.length > 0) {
                  setSelectedSearchLocations((prev) => prev.slice(0, -1));
                  setPage(1);
                }
              }}
              placeholder="Cari Lokasi"
              className="flex-1 min-w-[100px] bg-transparent text-xs text-slate-900 dark:text-slate-100 outline-none placeholder:text-slate-400 py-1"
            />

            {(selectedSearchLocations.length > 0 || search) && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedSearchLocations([]);
                  setSearch('');
                  setPage(1);
                }}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer p-0.5 shrink-0"
                title="Hapus semua pencarian"
              >
                <XCircle className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Dropdown saran autocomplete lokasi */}
          {isSearchDropdownOpen && (
            <div className="absolute left-0 right-0 top-full mt-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl overflow-hidden z-50">
              <div className="max-h-56 overflow-y-auto py-1.5 divide-y divide-slate-100 dark:divide-slate-800">
                <div className="px-3 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Saran Lokasi ({searchSuggestions.length})
                </div>
                {searchSuggestions.length === 0 ? (
                  <div className="px-3 py-2 text-xs text-slate-400 text-center">
                    Lokasi tidak ditemukan
                  </div>
                ) : (
                  searchSuggestions.map((loc) => (
                    <button
                      key={loc}
                      type="button"
                      onClick={() => {
                        if (!selectedSearchLocations.includes(loc)) {
                          setSelectedSearchLocations((prev) => [...prev, loc]);
                        }
                        setSearch('');
                        setIsSearchDropdownOpen(false);
                        setPage(1);
                        setTimeout(() => searchInputRef.current?.focus(), 50);
                      }}
                      className="w-full px-3 py-1.5 text-left text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 hover:text-emerald-700 dark:hover:text-emerald-300 transition-colors flex items-center justify-between cursor-pointer"
                    >
                      <span>{loc}</span>
                      <Plus className="w-3.5 h-3.5 text-slate-400" />
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full xl:w-auto">
          {/* Filter Umur Forcing (-12 s.d. 0, Model A dual slider tanpa Reset) */}
          <div className="px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            <UmurForcingSlider
              minVal={umurMin}
              maxVal={umurMax}
              onChange={(nextMin, nextMax) => {
                setUmurMin(nextMin);
                setUmurMax(nextMax);
                setPage(1);
              }}
            />
          </div>

          {/* Tombol Atur Prioritas (disembunyikan untuk akun View Only) */}
          {canEditMonitor && (
            <button
              type="button"
              onClick={() => {
                setDraftPriorityConfig(JSON.parse(JSON.stringify(priorityConfig)));
                setActivePriorityTab('1');
                setPriorityConfigFeedback(null);
                setIsPriorityModalOpen(true);
              }}
              className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer whitespace-nowrap shrink-0 shadow-2xs ${
                priorityConfig.isCustomized
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-500 text-[#00873D] dark:text-emerald-300'
                  : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
              }`}
              title="Atur prioritas 1–5 (Umur Forcing, Alasan Sulam, Spek Bibit) dan urutan sort"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#00873D] dark:text-emerald-400 shrink-0" />
              <span>Atur Prioritas</span>
            </button>
          )}

          {/* Filter Prioritas (1-5) */}
          <div className="w-full sm:w-44">
            <SulamSelectDropdown
              value={selectedPrioritasFilter}
              options={[
                { value: 'ALL', label: 'Semua Prioritas' },
                { value: '1', label: 'Prioritas 1' },
                { value: '2', label: 'Prioritas 2' },
                { value: '3', label: 'Prioritas 3' },
                { value: '4', label: 'Prioritas 4' },
                { value: '5', label: 'Prioritas 5' },
                { value: '-', label: 'Non-Prioritas (-)' },
              ]}
              onChange={(val) => {
                setSelectedPrioritasFilter(val);
                setPage(1);
              }}
              triggerClassName="py-2 bg-slate-50 dark:bg-slate-800 border"
            />
          </div>

          {/* Filter Jenis Bibit */}
          <div className="w-full sm:w-48">
            <SulamSelectDropdown
              value={selectedSpekFilter}
              options={[
                { value: 'ALL', label: 'Semua Jenis Bibit' },
                ...SPEK_BIBIT_STANDARD_OPTIONS.map((opt) => ({ value: opt, label: opt })),
              ]}
              onChange={(val) => {
                setSelectedSpekFilter(val);
                setPage(1);
              }}
              triggerClassName="py-2 bg-slate-50 dark:bg-slate-800 border"
            />
          </div>

          {/* Filter Alasan Sulam */}
          <div className="w-full sm:w-52">
            <SulamSelectDropdown
              value={selectedAlasanFilter}
              options={[
                { value: 'ALL', label: 'Semua Alasan Sulam' },
                ...ALASAN_SULAM_OPTIONS.map((opt) => ({ value: opt, label: opt })),
              ]}
              onChange={(val) => {
                setSelectedAlasanFilter(val);
                setPage(1);
              }}
              triggerClassName="py-2 bg-slate-50 dark:bg-slate-800 border"
            />
          </div>

          <div className={`relative wilayah-dropdown-container ${isWilayahOpen ? 'z-50' : 'z-20'}`}>
          <button
            ref={wilayahTriggerRef}
            type="button"
            onClick={() => setIsWilayahOpen(!isWilayahOpen)}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors shadow-2xs cursor-pointer whitespace-nowrap"
          >
            <Filter className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>{getWilayahLabel()}</span>
            <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${isWilayahOpen ? 'rotate-180 text-emerald-600' : 'text-slate-400'}`} />
          </button>

          {isWilayahOpen && (
            <div
              style={wilayahMobileStyle}
              className="absolute left-0 sm:left-auto sm:right-0 mt-2 w-56 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-xl p-2 z-50 animate-in fade-in zoom-in-95 duration-150"
            >
                <button
                  type="button"
                  onClick={handleSelectAllWilayah}
                  className="w-full flex items-center justify-between px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-700/50 rounded-lg transition-colors cursor-pointer"
                >
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">Semua Wilayah</span>
                  <span
                    className={`w-2.5 h-2.5 rounded-full transition-all ${
                      selectedWilayah.length === 0 || selectedWilayah.length === WILAYAH_LIST.length
                        ? 'bg-emerald-500 ring-2 ring-emerald-200 dark:ring-emerald-900/50 scale-110'
                        : 'bg-slate-200 dark:bg-slate-600'
                    }`}
                  />
                </button>
                <div className="my-1 border-t border-slate-100 dark:border-slate-700" />
                <div className="max-h-56 overflow-y-auto space-y-0.5">
                  {WILAYAH_LIST.map((wil) => {
                    const isSelected = selectedWilayah.includes(wil);
                    return (
                      <button
                        key={wil}
                        type="button"
                        onClick={() => handleToggleWilayah(wil)}
                        className="w-full flex items-center justify-between px-3 py-1.5 text-left hover:bg-slate-50 dark:hover:bg-slate-700/50 rounded-lg transition-colors cursor-pointer"
                      >
                        <span className="text-xs text-slate-700 dark:text-slate-300 font-medium">{wil}</span>
                        <span
                          className={`w-2 h-2 rounded-full transition-all ${
                            isSelected
                              ? 'bg-emerald-500 ring-2 ring-emerald-200 dark:ring-emerald-900/50 scale-110'
                              : 'bg-slate-200 dark:bg-slate-600'
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>
            </div>
          )}
        </div>
        </div>
      </div>

      {/* 6. Main Table: Freeze Panes (No s/d Umur Forcing) + Spek Bibit sebelum Permintaan Ritase */}
      <div className="relative z-10 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
        <div className="max-h-[640px] overflow-x-auto overflow-y-auto">
          <table className="w-full text-xs border-separate border-spacing-0">
            <thead className="sticky top-0 z-30 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 uppercase font-bold tracking-wider shadow-xs">
              {/* Baris 1 Header Grup */}
              <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800">
                <th
                  rowSpan={2}
                  onClick={() => handleSort('no')}
                  className="sticky left-0 z-40 py-2 px-1 text-center border-r border-b border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 w-[48px] min-w-[48px] max-w-[48px] cursor-pointer select-none"
                >
                  <div className="inline-flex items-center justify-center gap-0.5">
                    <span>No</span>
                    {renderSortArrows('no')}
                  </div>
                </th>
                <th
                  rowSpan={2}
                  onClick={() => handleSort('wilayah')}
                  className="sticky left-[48px] z-40 py-2 px-1 text-center border-r border-b border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 w-[54px] min-w-[54px] max-w-[54px] cursor-pointer select-none"
                >
                  <div className="inline-flex items-center justify-center gap-0.5">
                    <span>Wil</span>
                    {renderSortArrows('wilayah')}
                  </div>
                </th>
                <th
                  rowSpan={2}
                  onClick={() => handleSort('lokasi')}
                  className="sticky left-[102px] z-40 py-2 px-1 text-center border-r-2 lg:border-r border-b border-slate-300 lg:border-slate-200 dark:border-slate-600 lg:dark:border-slate-700 bg-slate-100 dark:bg-slate-800 w-[68px] min-w-[68px] max-w-[68px] shadow-[4px_0_8px_-4px_rgba(15,23,42,0.18)] lg:shadow-none cursor-pointer select-none"
                >
                  <div className="inline-flex items-center justify-center gap-0.5">
                    <span>Lokasi</span>
                    {renderSortArrows('lokasi')}
                  </div>
                </th>
                <th
                  rowSpan={2}
                  onClick={() => handleSort('stsSaatIni')}
                  className="sticky top-0 left-auto lg:left-[170px] z-30 lg:z-40 py-2 px-1 text-center border-r border-b border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 w-[86px] min-w-[86px] max-w-[86px] cursor-pointer select-none"
                >
                  <div className="inline-flex items-center justify-center gap-0.5">
                    <span>Sts Saat Ini</span>
                    {renderSortArrows('stsSaatIni')}
                  </div>
                </th>
                <th
                  rowSpan={2}
                  onClick={() => handleSort('jenisBibit')}
                  className="sticky top-0 left-auto lg:left-[256px] z-30 lg:z-40 py-2 px-1 text-center border-r border-b border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 w-[62px] min-w-[62px] max-w-[62px] cursor-pointer select-none"
                >
                  <div className="inline-flex items-center justify-center gap-0.5">
                    <span>Jenis Bibit</span>
                    {renderSortArrows('jenisBibit')}
                  </div>
                </th>
                <th
                  rowSpan={2}
                  onClick={() => handleSort('kelasBibit')}
                  className="sticky top-0 left-auto lg:left-[318px] z-30 lg:z-40 py-2 px-1 text-center border-r border-b border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 w-[62px] min-w-[62px] max-w-[62px] cursor-pointer select-none"
                >
                  <div className="inline-flex items-center justify-center gap-0.5">
                    <span>Kelas Bibit</span>
                    {renderSortArrows('kelasBibit')}
                  </div>
                </th>
                <th
                  rowSpan={2}
                  onClick={() => handleSort('tglRawat')}
                  className="sticky top-0 left-auto lg:left-[380px] z-30 lg:z-40 py-2 px-1 text-center border-r border-b border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 w-[88px] min-w-[88px] max-w-[88px] cursor-pointer select-none"
                >
                  <div className="inline-flex items-center justify-center gap-0.5">
                    <span>Tgl Rawat</span>
                    {renderSortArrows('tglRawat')}
                  </div>
                </th>
                <th
                  rowSpan={2}
                  onClick={() => handleSort('tglFMax')}
                  className="sticky top-0 left-auto lg:left-[468px] z-30 lg:z-40 py-2 px-1 text-center border-r border-b border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 w-[88px] min-w-[88px] max-w-[88px] cursor-pointer select-none"
                >
                  <div className="inline-flex items-center justify-center gap-0.5">
                    <span>Tgl F Max</span>
                    {renderSortArrows('tglFMax')}
                  </div>
                </th>
                <th
                  rowSpan={2}
                  onClick={() => handleSort('tglOrder')}
                  className="sticky top-0 left-auto lg:left-[556px] z-30 lg:z-40 py-2 px-1 text-center border-r border-b border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 w-[88px] min-w-[88px] max-w-[88px] cursor-pointer select-none"
                >
                  <div className="inline-flex items-center justify-center gap-0.5">
                    <span>Tgl Order</span>
                    {renderSortArrows('tglOrder')}
                  </div>
                </th>
                <th
                  rowSpan={2}
                  onClick={() => handleSort('umurForcing')}
                  className="sticky top-0 left-auto lg:left-[644px] z-30 lg:z-40 py-2 px-1 text-center border-r lg:border-r-2 border-b border-slate-200 lg:border-slate-300 dark:border-slate-700 lg:dark:border-slate-600 bg-slate-100 dark:bg-slate-800 w-[76px] min-w-[76px] max-w-[76px] lg:shadow-[4px_0_8px_-4px_rgba(15,23,42,0.18)] cursor-pointer select-none"
                >
                  <div className="inline-flex items-center justify-center gap-0.5">
                    <span>Umur Forcing</span>
                    {renderSortArrows('umurForcing')}
                  </div>
                </th>
                <th
                  rowSpan={2}
                  onClick={() => handleSort('prioritas')}
                  title="Urutkan Prioritas 1-5"
                  className="py-2.5 px-2.5 text-center border-r border-b border-slate-200/80 dark:border-slate-700/80 bg-slate-100 dark:bg-slate-800 min-w-[82px] cursor-pointer select-none"
                >
                  <div className="inline-flex items-center justify-center gap-1">
                    <span>Prioritas</span>
                    {renderSortArrows('prioritas')}
                  </div>
                </th>
                <th
                  rowSpan={2}
                  onClick={() => handleSort('spekBibit')}
                  className="py-2.5 px-3 text-center border-r border-b border-slate-200/80 dark:border-slate-700/80 bg-slate-100 dark:bg-slate-800 min-w-[140px] cursor-pointer select-none"
                >
                  <div className="inline-flex items-center justify-center gap-1">
                    <span>Spek Bibit</span>
                    {renderSortArrows('spekBibit')}
                  </div>
                </th>
                <th colSpan={2} className="py-2 px-3 text-center border-r border-b border-slate-200/80 dark:border-slate-700/80 bg-blue-100 dark:bg-blue-950 text-blue-900 dark:text-blue-200 font-extrabold">
                  Permintaan Ritase
                </th>
                <th colSpan={3} className="py-2 px-3 text-center border-r border-b border-slate-200/80 dark:border-slate-700/80 bg-amber-100 dark:bg-amber-950 text-amber-900 dark:text-amber-200 font-extrabold">
                  Monitor Drop
                </th>
                <th colSpan={5} className="py-2 px-3 text-center border-r border-b border-slate-200/80 dark:border-slate-700/80 bg-emerald-100 dark:bg-emerald-950 text-emerald-900 dark:text-emerald-200 font-extrabold">
                  Monitor Sulam
                </th>
                <th
                  rowSpan={2}
                  onClick={() => handleSort('keteranganProses')}
                  className="py-2.5 px-3 text-center border-r border-b border-slate-200/80 dark:border-slate-700/80 bg-slate-100 dark:bg-slate-800 min-w-[130px] cursor-pointer select-none"
                >
                  <div className="inline-flex items-center justify-center gap-1">
                    <span>Ket Proses</span>
                    {renderSortArrows('keteranganProses')}
                  </div>
                </th>
                <th
                  rowSpan={2}
                  onClick={() => handleSort('keteranganMati')}
                  className="py-2.5 px-3 text-center border-r border-b border-slate-200/80 dark:border-slate-700/80 bg-slate-100 dark:bg-slate-800 min-w-[120px] cursor-pointer select-none"
                >
                  <div className="inline-flex items-center justify-center gap-1">
                    <span>Alasan Sulam</span>
                    {renderSortArrows('keteranganMati')}
                  </div>
                </th>
                <th
                  rowSpan={2}
                  onClick={() => handleSort('keteranganRitase')}
                  className="py-2.5 px-3 text-center border-b border-slate-200/80 dark:border-slate-700/80 bg-slate-100 dark:bg-slate-800 min-w-[130px] cursor-pointer select-none"
                >
                  <div className="inline-flex items-center justify-center gap-1">
                    <span>Ket Ritase</span>
                    {renderSortArrows('keteranganRitase')}
                  </div>
                </th>
              </tr>
              {/* Baris 2 Sub Header */}
              <tr className="border-b border-slate-200 dark:border-slate-700 text-[10px] bg-slate-100 dark:bg-slate-800">
                {/* 11. Permintaan Ritase */}
                <th
                  onClick={() => handleSort('permintaanJumlah')}
                  className="py-1.5 px-2 text-center border-r border-b border-slate-200/80 dark:border-slate-700/80 bg-blue-50 dark:bg-blue-900 text-blue-900 dark:text-blue-100 font-bold min-w-[78px] cursor-pointer select-none"
                >
                  <div className="inline-flex items-center justify-center gap-0.5">
                    <span>Jumlah</span>
                    {renderSortArrows('permintaanJumlah')}
                  </div>
                </th>
                <th
                  onClick={() => handleSort('permintaanRit')}
                  className="py-1.5 px-2 text-center border-r border-b border-slate-200/80 dark:border-slate-700/80 bg-blue-50 dark:bg-blue-900 text-blue-900 dark:text-blue-100 font-bold min-w-[68px] cursor-pointer select-none"
                >
                  <div className="inline-flex items-center justify-center gap-0.5">
                    <span>Rit</span>
                    {renderSortArrows('permintaanRit')}
                  </div>
                </th>

                {/* 12. Monitor Drop */}
                <th
                  onClick={() => handleSort('dropReal')}
                  className="py-1.5 px-2 text-center border-r border-b border-slate-200/80 dark:border-slate-700/80 bg-amber-50 dark:bg-amber-900 text-amber-900 dark:text-amber-100 font-bold min-w-[68px] cursor-pointer select-none"
                >
                  <div className="inline-flex items-center justify-center gap-0.5">
                    <span>Real</span>
                    {renderSortArrows('dropReal')}
                  </div>
                </th>
                <th
                  onClick={() => handleSort('dropDev')}
                  className="py-1.5 px-2 text-center border-r border-b border-slate-200/80 dark:border-slate-700/80 bg-amber-50 dark:bg-amber-900 text-amber-900 dark:text-amber-100 font-bold min-w-[68px] cursor-pointer select-none"
                >
                  <div className="inline-flex items-center justify-center gap-0.5">
                    <span>Dev</span>
                    {renderSortArrows('dropDev')}
                  </div>
                </th>
                <th
                  onClick={() => handleSort('dropPct')}
                  className="py-1.5 px-2 text-center border-r border-b border-slate-200/80 dark:border-slate-700/80 bg-amber-50 dark:bg-amber-900 text-amber-900 dark:text-amber-100 font-bold min-w-[74px] cursor-pointer select-none"
                >
                  <div className="inline-flex items-center justify-center gap-0.5">
                    <span>%Drop</span>
                    {renderSortArrows('dropPct')}
                  </div>
                </th>

                {/* 13. Monitor Sulam */}
                <th
                  onClick={() => handleSort('sulamReal')}
                  className="py-1.5 px-2 text-center border-r border-b border-slate-200/80 dark:border-slate-700/80 bg-emerald-50 dark:bg-emerald-900 text-emerald-900 dark:text-emerald-100 font-bold min-w-[68px] cursor-pointer select-none"
                >
                  <div className="inline-flex items-center justify-center gap-0.5">
                    <span>Real</span>
                    {renderSortArrows('sulamReal')}
                  </div>
                </th>
                <th
                  onClick={() => handleSort('sulamSaldo')}
                  className="py-1.5 px-2 text-center border-r border-b border-slate-200/80 dark:border-slate-700/80 bg-emerald-50 dark:bg-emerald-900 text-emerald-900 dark:text-emerald-100 font-bold min-w-[68px] cursor-pointer select-none"
                >
                  <div className="inline-flex items-center justify-center gap-0.5">
                    <span>Saldo</span>
                    {renderSortArrows('sulamSaldo')}
                  </div>
                </th>
                <th
                  onClick={() => handleSort('sulamPct')}
                  className="py-1.5 px-2 text-center border-r border-b border-slate-200/80 dark:border-slate-700/80 bg-emerald-50 dark:bg-emerald-900 text-emerald-900 dark:text-emerald-100 font-bold min-w-[74px] cursor-pointer select-none"
                >
                  <div className="inline-flex items-center justify-center gap-0.5">
                    <span>%Sulam</span>
                    {renderSortArrows('sulamPct')}
                  </div>
                </th>
                <th
                  onClick={() => handleSort('sulamLastDate')}
                  className="py-1.5 px-2 text-center border-r border-b border-slate-200/80 dark:border-slate-700/80 bg-emerald-50 dark:bg-emerald-900 text-emerald-900 dark:text-emerald-100 font-bold min-w-[98px] cursor-pointer select-none"
                >
                  <div className="inline-flex items-center justify-center gap-0.5">
                    <span>Last Sulam</span>
                    {renderSortArrows('sulamLastDate')}
                  </div>
                </th>
                <th
                  onClick={() => handleSort('jumlahBibitPerTk')}
                  className="py-1.5 px-2 text-center border-b border-slate-200/80 dark:border-slate-700/80 bg-emerald-50 dark:bg-emerald-900 text-emerald-900 dark:text-emerald-100 font-bold min-w-[116px] cursor-pointer select-none"
                >
                  <div className="inline-flex items-center justify-center gap-0.5">
                    <span>Jumlah Bibit/TK</span>
                    {renderSortArrows('jumlahBibitPerTk')}
                  </div>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium">
              {loading ? (
                <tr>
                  <td colSpan={24} className="py-16 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <RefreshCw className="w-6 h-6 animate-spin text-emerald-500" />
                      <p className="text-xs font-semibold">Mengkalkulasi summary list sulam...</p>
                    </div>
                  </td>
                </tr>
              ) : dataRows.length === 0 ? (
                <tr>
                  <td colSpan={24} className="py-16 text-center text-slate-400">
                    <p className="text-xs font-semibold">Tidak ada data lokasi yang cocok.</p>
                  </td>
                </tr>
              ) : (
                dataRows.map((row, idx) => {
                  const isDropdownOpen = openRowProsesLokasi === row.lokasi;
                  const isUpdatingRow = updatingProsesLokasi === row.lokasi;
                  const openUpward = dataRows.length > 3 && idx >= dataRows.length - 3;
                  const currentKetProses =
                    row.keteranganProses?.trim().toLowerCase() === 'selesai' ? 'Selesai' : 'Proses';

                  return (
                  <tr
                    key={`${row.lokasi}-${idx}`}
                    className="group hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                  >
                    {/* No */}
                    <td className="sticky left-0 z-20 py-2 px-1 text-center text-slate-500 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 group-hover:bg-slate-50 dark:group-hover:bg-slate-800 font-mono w-[48px] min-w-[48px] max-w-[48px]">
                      {sortBy === 'no' && sortOrder === 'desc'
                        ? Math.max(1, totalCount - ((page - 1) * pageSize + idx))
                        : (page - 1) * pageSize + idx + 1}
                    </td>

                    {/* 1. Wilayah */}
                    <td className="sticky left-[48px] z-20 py-2 px-1 text-center font-bold text-slate-700 dark:text-slate-300 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 group-hover:bg-slate-50 dark:group-hover:bg-slate-800 w-[54px] min-w-[54px] max-w-[54px]">
                      {row.wilayah}
                    </td>

                    {/* 2. Lokasi */}
                    <td className="sticky left-[102px] z-20 py-1.5 px-1 text-center font-black border-r-2 lg:border-r border-slate-300 lg:border-slate-200 dark:border-slate-600 lg:dark:border-slate-800 bg-white dark:bg-slate-900 group-hover:bg-slate-50 dark:group-hover:bg-slate-800 w-[68px] min-w-[68px] max-w-[68px] shadow-[4px_0_8px_-4px_rgba(15,23,42,0.18)] lg:shadow-none">
                      <button
                        type="button"
                        onClick={() => setSelectedDetailRow(row)}
                        className="inline-flex items-center justify-center gap-0.5 w-full py-1 px-0.5 rounded-md text-[#00873D] hover:bg-emerald-50 dark:hover:bg-emerald-950/40 hover:text-emerald-700 dark:hover:text-emerald-400 font-bold transition-all cursor-pointer group/btn"
                        title={`Klik untuk melihat detail lokasi ${row.lokasi}`}
                      >
                        <MapPin className="w-3 h-3 shrink-0 text-[#00873D] group-hover/btn:scale-110 transition-transform" />
                        <span className="underline decoration-dotted underline-offset-2 hover:decoration-solid truncate">
                          {row.lokasi}
                        </span>
                      </button>
                    </td>

                    {/* 3. Sts Saat Ini */}
                    <td className="relative lg:sticky lg:left-[170px] z-10 lg:z-20 py-2 px-1 text-center font-semibold text-emerald-700 dark:text-emerald-300 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 group-hover:bg-slate-50 dark:group-hover:bg-slate-800 font-mono text-[11px] w-[86px] min-w-[86px] max-w-[86px] truncate">
                      {row.stsSaatIni}
                    </td>

                    {/* 4. Jenis Bibit */}
                    <td className="relative lg:sticky lg:left-[256px] z-10 lg:z-20 py-2 px-1 text-center text-slate-700 dark:text-slate-300 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 group-hover:bg-slate-50 dark:group-hover:bg-slate-800 w-[62px] min-w-[62px] max-w-[62px]">
                      {row.jenisBibit}
                    </td>

                    {/* 5. Kelas Bibit */}
                    <td className="relative lg:sticky lg:left-[318px] z-10 lg:z-20 py-2 px-1 text-center text-slate-700 dark:text-slate-300 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 group-hover:bg-slate-50 dark:group-hover:bg-slate-800 w-[62px] min-w-[62px] max-w-[62px]">
                      {row.kelasBibit}
                    </td>

                    {/* 6. Tanggal Rawat (Hover pop-up menampilkan Umur Rawat rata tengah) */}
                    <td
                      onMouseEnter={(e) => {
                        if (
                          row.umurRawat !== null &&
                          row.umurRawat !== undefined &&
                          Number.isFinite(Number(row.umurRawat))
                        ) {
                          const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                          setHoveredTglRawatTooltip({
                            text: `Umur Rawat: ${Math.round(Number(row.umurRawat))} bln`,
                            x: rect.left + rect.width / 2,
                            y: rect.top - 8,
                          });
                        }
                      }}
                      onMouseLeave={() => setHoveredTglRawatTooltip(null)}
                      className={`relative lg:sticky lg:left-[380px] z-10 lg:z-20 py-2 px-1 text-center text-slate-600 dark:text-slate-400 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 group-hover:bg-slate-50 dark:group-hover:bg-slate-800 font-mono text-[11px] w-[88px] min-w-[88px] max-w-[88px] ${
                        row.umurRawat !== null && row.umurRawat !== undefined ? 'cursor-help' : ''
                      }`}
                    >
                      {formatUiDateDDMMYYYY(row.tglRawat)}
                    </td>

                    {/* 7. Tanggal F Max */}
                    <td className="relative lg:sticky lg:left-[468px] z-10 lg:z-20 py-2 px-1 text-center text-slate-700 dark:text-slate-300 font-semibold border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 group-hover:bg-slate-50 dark:group-hover:bg-slate-800 font-mono text-[11px] w-[88px] min-w-[88px] max-w-[88px]">
                      {formatUiDateDDMMYYYY(row.tglFMax)}
                    </td>

                    {/* 8. Tanggal Order */}
                    <td className="relative lg:sticky lg:left-[556px] z-10 lg:z-20 py-2 px-1 text-center text-slate-600 dark:text-slate-400 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 group-hover:bg-slate-50 dark:group-hover:bg-slate-800 font-mono text-[11px] w-[88px] min-w-[88px] max-w-[88px]">
                      {formatUiDateDDMMYYYY(row.tglOrder)}
                    </td>

                    {/* 9. Umur Forcing */}
                    <td
                      className="relative lg:sticky lg:left-[644px] z-10 lg:z-20 py-2 px-1 text-center font-bold text-teal-700 dark:text-teal-400 border-r lg:border-r-2 border-slate-200 lg:border-slate-300 dark:border-slate-800 lg:dark:border-slate-600 bg-white dark:bg-slate-900 group-hover:bg-slate-50 dark:group-hover:bg-slate-800 w-[76px] min-w-[76px] max-w-[76px] lg:shadow-[4px_0_8px_-4px_rgba(15,23,42,0.18)]"
                      title={row.umurForcingNum !== null && row.umurForcingNum !== undefined ? `${Number(row.umurForcingNum).toFixed(4)} bulan` : undefined}
                    >
                      {row.umurForcing !== '' && row.umurForcing !== '-' ? `${row.umurForcing} bln` : ''}
                    </td>

                    {/* 9.5 Prioritas (1-5) */}
                    <td className="py-2 px-2 text-center border-r border-slate-200/70 dark:border-slate-800/70">
                      {(() => {
                        const prio = String(row.prioritas || '-');
                        const badgeClass =
                          prio === '1'
                            ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30'
                            : prio === '2'
                            ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30'
                            : prio === '3'
                            ? 'bg-yellow-500/15 text-yellow-700 dark:text-yellow-400 border border-yellow-500/30'
                            : prio === '4'
                            ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-500/30'
                            : prio === '5'
                            ? 'bg-violet-500/15 text-violet-600 dark:text-violet-400 border border-violet-500/30'
                            : '';
                        return prio === '-' || !badgeClass ? (
                          <span className="text-slate-400 dark:text-slate-600 font-medium">-</span>
                        ) : (
                          <span
                            title={`Prioritas ${prio}`}
                            className={`inline-flex items-center justify-center w-6 h-6 rounded-md text-xs font-black shadow-2xs ${badgeClass}`}
                          >
                            {prio}
                          </span>
                        );
                      })()}
                    </td>

                    {/* 10. Spek Bibit (sebelum Permintaan Ritase) */}
                    <td className="py-2 px-2.5 text-center font-semibold text-emerald-700 dark:text-emerald-300 border-r border-slate-200/70 dark:border-slate-800/70 whitespace-nowrap">
                      {row.spekBibit}
                    </td>

                    {/* 11. Permintaan Ritase (Jumlah, Rit) */}
                    <td className="py-2 px-2 text-center font-bold text-slate-800 dark:text-slate-200 border-r border-slate-200/70 dark:border-slate-800/70 bg-blue-50/20 dark:bg-blue-950/10">
                      {row.permintaanJumlah ? Number(row.permintaanJumlah).toLocaleString('id-ID') : 0}
                    </td>
                    <td className="py-2 px-2 text-center font-semibold text-slate-700 dark:text-slate-300 border-r border-slate-200/70 dark:border-slate-800/70 bg-blue-50/20 dark:bg-blue-950/10">
                      {row.permintaanRit}
                    </td>

                    {/* 12. Monitor Drop (Real, Dev, %Drop) */}
                    <td className="py-2 px-2 text-center font-bold text-amber-700 dark:text-amber-400 border-r border-slate-200/70 dark:border-slate-800/70 bg-amber-50/20 dark:bg-amber-950/10">
                      {row.dropReal}
                    </td>
                    <td className="py-2 px-2 text-center font-semibold text-slate-700 dark:text-slate-300 border-r border-slate-200/70 dark:border-slate-800/70 bg-amber-50/20 dark:bg-amber-950/10">
                      {row.dropDev}
                    </td>
                    <td className="py-2 px-2 text-center font-bold border-r border-slate-200/70 dark:border-slate-800/70 bg-amber-50/20 dark:bg-amber-950/10">
                      {row.dropPct !== null && row.dropPct !== undefined && row.dropPct !== '' ? (
                        <span className={`px-1.5 py-0.5 rounded-md text-[10px] ${
                          Number(row.dropPct) >= 100
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                            : Number(row.dropPct) > 0
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                            : 'text-slate-400'
                        }`}>
                          {row.dropPct}%
                        </span>
                      ) : null}
                    </td>

                    {/* 13. Monitor Sulam (Real, Saldo, %Sulam, Last Sulam) */}
                    <td className="py-2 px-2 text-center font-bold text-emerald-700 dark:text-emerald-400 border-r border-slate-200/70 dark:border-slate-800/70 bg-emerald-50/20 dark:bg-emerald-950/10">
                      {row.sulamReal}
                    </td>
                    <td className="py-2 px-2 text-center font-bold text-slate-800 dark:text-slate-200 border-r border-slate-200/70 dark:border-slate-800/70 bg-emerald-50/20 dark:bg-emerald-950/10">
                      {row.sulamSaldo}
                    </td>
                    <td className="py-2 px-2 text-center font-bold border-r border-slate-200/70 dark:border-slate-800/70 bg-emerald-50/20 dark:bg-emerald-950/10">
                      {row.sulamPct !== '-' ? (
                        <span className={`px-1.5 py-0.5 rounded-md text-[10px] ${
                          Number(row.sulamPct) >= 100
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                            : Number(row.sulamPct) > 0
                            ? 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300'
                            : 'text-slate-400'
                        }`}>
                          {row.sulamPct}%
                        </span>
                      ) : (
                        <span className="text-slate-400">-</span>
                      )}
                    </td>
                    <td className="py-2 px-2 text-center text-slate-600 dark:text-slate-400 border-r border-slate-200/70 dark:border-slate-800/70 font-mono text-[11px] bg-emerald-50/20 dark:bg-emerald-950/10">
                      {formatUiDateDDMMYYYY(row.sulamLastDate)}
                    </td>
                    <td className="py-2 px-2 text-center font-bold text-indigo-700 dark:text-indigo-300 border-r border-slate-200/70 dark:border-slate-800/70 font-mono text-[11px] bg-emerald-50/20 dark:bg-emerald-950/10">
                      {row.jumlahBibitPerTk !== null && row.jumlahBibitPerTk !== undefined
                        ? Number(row.jumlahBibitPerTk).toLocaleString('id-ID', {
                            minimumFractionDigits: 1,
                            maximumFractionDigits: 1,
                          })
                        : '-'}
                    </td>

                    {/* 15. Keterangan Proses (Dropdown Proses / Selesai untuk lokasi yang punya order) */}
                    <td className="py-2 px-2.5 text-center border-r border-slate-200/70 dark:border-slate-800/70">
                      {!row.hasOrder ? (
                        <span className="text-slate-400">-</span>
                      ) : !canEditMonitor ? (
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold ${
                            currentKetProses === 'Selesai'
                              ? 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
                              : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                          }`}
                        >
                          {currentKetProses}
                        </span>
                      ) : (
                        <div className="relative inline-block row-ketproses-dropdown">
                          <button
                            type="button"
                            disabled={isUpdatingRow}
                            onClick={() =>
                              setOpenRowProsesLokasi((prev) => (prev === row.lokasi ? null : row.lokasi))
                            }
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer disabled:opacity-50 ${
                              currentKetProses === 'Selesai'
                                ? 'bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-600'
                                : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                            }`}
                          >
                            <span>{isUpdatingRow ? '...' : currentKetProses}</span>
                            <ChevronDown
                              className={`w-3 h-3 transition-transform duration-150 ${
                                isDropdownOpen ? 'rotate-180' : ''
                              }`}
                            />
                          </button>

                          {isDropdownOpen && (
                            <div
                              className={`absolute right-0 w-28 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl z-50 py-1 overflow-hidden ${
                                openUpward ? 'bottom-full mb-1' : 'top-full mt-1'
                              }`}
                            >
                              {(['Proses', 'Selesai'] as const).map((opt) => (
                                <button
                                  key={opt}
                                  type="button"
                                  onClick={() => {
                                    if (opt === currentKetProses) {
                                      setOpenRowProsesLokasi(null);
                                      return;
                                    }
                                    handleRowProsesChange(row.lokasi, opt);
                                  }}
                                  className={`w-full px-3 py-1.5 text-left text-[11px] flex items-center justify-between cursor-pointer transition-colors ${
                                    currentKetProses === opt
                                      ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 font-bold'
                                      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium'
                                  }`}
                                >
                                  <span>{opt}</span>
                                  {currentKetProses === opt && (
                                    <Check className="w-3 h-3 text-emerald-600 shrink-0" />
                                  )}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </td>

                    {/* 16. Keterangan Mati */}
                    <td className="py-2 px-2.5 text-center text-slate-600 dark:text-slate-400 border-r border-slate-200/70 dark:border-slate-800/70">
                      {row.keteranganMati}
                    </td>

                    {/* 17. Keterangan Ritase */}
                    <td className="py-2 px-2.5 text-center text-slate-600 dark:text-slate-400">
                      {row.keteranganRitase}
                    </td>
                  </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Clean Pagination Footer */}
        <div className="py-3.5 px-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-400 font-semibold">
          <div>
            Halaman {page} dari {totalPages}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1 || loading}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors shadow-2xs font-semibold text-xs"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Prev</span>
            </button>
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages || loading}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors shadow-2xs font-semibold text-xs"
            >
              <span>Next</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Modal Atur Prioritas List Sulam (Tab Prioritas 1-5) */}
      {isPriorityModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="relative w-full max-w-3xl max-h-[90vh] flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
            {/* Header Modal */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/90 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-[#00873D] dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <SlidersHorizontal className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900 dark:text-white">
                    Atur Prioritas
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Konfigurasi prioritas 1–5 berdasarkan Umur Forcing, Alasan Sulam, Spek Bibit, serta urutan kategori sort.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isSavingPriorityConfig}
                onClick={() => setIsPriorityModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-40"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body Modal Scrollable */}
            <div className="p-5 overflow-y-auto space-y-5 text-xs">
              {priorityConfigFeedback && (
                <div
                  className={`p-3 rounded-xl text-xs font-semibold flex items-center gap-2 ${
                    priorityConfigFeedback.type === 'success'
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                      : 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
                  }`}
                >
                  <span>{priorityConfigFeedback.text}</span>
                </div>
              )}

              {/* Bagian 1: Kriteria Prioritas 1-5 */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200">
                    1. Kriteria Prioritas 1–5
                  </h4>
                  <span className="text-[11px] text-slate-400">Pilih tab Prioritas 1–5</span>
                </div>

                {/* 5 Tab Prioritas sejajar seperti Dashboard Gorong-Gorong */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {SULAM_PRIORITY_LEVELS.map((pKey) => {
                    const rule = draftPriorityConfig.priorities.find((r) => r.priority === pKey);
                    const alasanCount = rule?.alasanSulamList.length || 0;
                    const spekCount = rule?.spekBibitList.length || 0;
                    const umurText =
                      rule?.umurMin !== null && rule?.umurMin !== undefined && rule?.umurMax !== null && rule?.umurMax !== undefined
                        ? `Umur ${rule.umurMin}..${rule.umurMax}`
                        : 'Semua Umur';
                    const isActive = activePriorityTab === pKey;
                    return (
                      <button
                        key={pKey}
                        type="button"
                        onClick={() => setActivePriorityTab(pKey)}
                        className={`p-2 rounded-xl border text-left transition-all cursor-pointer ${
                          isActive
                            ? 'bg-emerald-50/90 dark:bg-emerald-950/40 border-[#00873D] ring-1 ring-[#00873D]/40'
                            : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 hover:border-slate-300'
                        }`}
                      >
                        <div className="font-extrabold text-slate-900 dark:text-white text-xs">
                          Prioritas {pKey}
                        </div>
                        <div className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                          {umurText} • {alasanCount} alasan • {spekCount} spek
                        </div>
                      </button>
                    );
                  })}
                </div>

                {(() => {
                  const activeRule = draftPriorityConfig.priorities.find(
                    (r) => r.priority === activePriorityTab
                  );
                  if (!activeRule) return null;

                  const updateActiveRule = (patch: Partial<SulamPriorityTierRule>) => {
                    setDraftPriorityConfig((prev) => ({
                      ...prev,
                      priorities: prev.priorities.map((item) =>
                        item.priority === activePriorityTab ? { ...item, ...patch } : item
                      ),
                    }));
                  };

                  return (
                    <div className="space-y-3">
                      {/* 1A. Rentang Umur Forcing (-12 s/d 0) */}
                      <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-700 dark:text-slate-200">
                            Rentang Umur Forcing (-12 s/d 0 Bulan) — Prioritas {activePriorityTab}
                          </span>
                          {(activeRule.umurMin !== null || activeRule.umurMax !== null) && (
                            <button
                              type="button"
                              onClick={() => updateActiveRule({ umurMin: null, umurMax: null })}
                              className="text-[11px] font-bold text-slate-500 hover:text-rose-500 hover:underline cursor-pointer"
                            >
                              Kosongkan (Semua Umur)
                            </button>
                          )}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                              Dari Umur (Batas Bawah)
                            </label>
                            <SulamSelectDropdown
                              value={activeRule.umurMin === null ? '' : String(activeRule.umurMin)}
                              options={SULAM_PRIORITY_UMUR_OPTIONS.map((u) => ({
                                value: String(u),
                                label: `${u} bulan`,
                              }))}
                              onChange={(raw) => {
                                if (!raw) {
                                  updateActiveRule({ umurMin: null, umurMax: null });
                                  return;
                                }
                                const nextMin = Number(raw);
                                const curMax = activeRule.umurMax === null ? 0 : activeRule.umurMax;
                                updateActiveRule({
                                  umurMin: Math.min(nextMin, curMax),
                                  umurMax: Math.max(nextMin, curMax),
                                });
                              }}
                              placeholder=""
                              triggerClassName="py-2 bg-white dark:bg-slate-900 border"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                              Sampai Umur (Batas Atas)
                            </label>
                            <SulamSelectDropdown
                              value={activeRule.umurMax === null ? '' : String(activeRule.umurMax)}
                              options={SULAM_PRIORITY_UMUR_OPTIONS.map((u) => ({
                                value: String(u),
                                label: `${u} bulan`,
                              }))}
                              onChange={(raw) => {
                                if (!raw) {
                                  updateActiveRule({ umurMin: null, umurMax: null });
                                  return;
                                }
                                const nextMax = Number(raw);
                                const curMin = activeRule.umurMin === null ? -12 : activeRule.umurMin;
                                updateActiveRule({
                                  umurMin: Math.min(curMin, nextMax),
                                  umurMax: Math.max(curMin, nextMax),
                                });
                              }}
                              placeholder=""
                              triggerClassName="py-2 bg-white dark:bg-slate-900 border"
                            />
                          </div>
                        </div>
                      </div>

                      {/* 1B. Checklist Alasan Sulam */}
                      <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-700 dark:text-slate-200">
                            Checklist Alasan Sulam (Prioritas {activePriorityTab})
                          </span>
                          <div className="flex items-center gap-2 text-[11px]">
                            <button
                              type="button"
                              onClick={() =>
                                updateActiveRule({
                                  alasanSulamList: [...SULAM_PRIORITY_ALASAN_OPTIONS],
                                })
                              }
                              className="font-bold text-[#00873D] dark:text-emerald-400 hover:underline cursor-pointer"
                            >
                              Pilih Semua
                            </button>
                            <span className="text-slate-300">|</span>
                            <button
                              type="button"
                              onClick={() => updateActiveRule({ alasanSulamList: [] })}
                              className="font-bold text-slate-500 hover:text-rose-500 hover:underline cursor-pointer"
                            >
                              Kosongkan
                            </button>
                          </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          {SULAM_PRIORITY_ALASAN_OPTIONS.map((alasan) => {
                            const checked = activeRule.alasanSulamList.includes(alasan);
                            return (
                              <label
                                key={alasan}
                                className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border cursor-pointer transition-colors select-none ${
                                  checked
                                    ? 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-700 text-slate-900 dark:text-white font-semibold'
                                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-100/70 dark:hover:bg-slate-800/50'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    updateActiveRule({
                                      alasanSulamList: checked
                                        ? activeRule.alasanSulamList.filter((a) => a !== alasan)
                                        : [...activeRule.alasanSulamList, alasan],
                                    })
                                  }
                                  className="rounded border-slate-300 text-[#00873D] focus:ring-[#00873D] accent-[#00873D]"
                                />
                                <span className="truncate">{alasan}</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>

                      {/* 1C. Checklist Spek Bibit */}
                      <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-700 dark:text-slate-200">
                            Checklist Spek Bibit (Prioritas {activePriorityTab})
                          </span>
                          <div className="flex items-center gap-2 text-[11px]">
                            <button
                              type="button"
                              onClick={() =>
                                updateActiveRule({
                                  spekBibitList: [...SULAM_PRIORITY_SPEK_OPTIONS],
                                })
                              }
                              className="font-bold text-[#00873D] dark:text-emerald-400 hover:underline cursor-pointer"
                            >
                              Pilih Semua
                            </button>
                            <span className="text-slate-300">|</span>
                            <button
                              type="button"
                              onClick={() => updateActiveRule({ spekBibitList: [] })}
                              className="font-bold text-slate-500 hover:text-rose-500 hover:underline cursor-pointer"
                            >
                              Kosongkan
                            </button>
                          </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          {SULAM_PRIORITY_SPEK_OPTIONS.map((spek) => {
                            const checked = activeRule.spekBibitList.includes(spek);
                            return (
                              <label
                                key={spek}
                                className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border cursor-pointer transition-colors select-none ${
                                  checked
                                    ? 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-700 text-slate-900 dark:text-white font-semibold'
                                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-100/70 dark:hover:bg-slate-800/50'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    updateActiveRule({
                                      spekBibitList: checked
                                        ? activeRule.spekBibitList.filter((s) => s !== spek)
                                        : [...activeRule.spekBibitList, spek],
                                    })
                                  }
                                  className="rounded border-slate-300 text-[#00873D] focus:ring-[#00873D] accent-[#00873D]"
                                />
                                <span className="truncate">{spek}</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Bagian 2: Urutan Kategori Sort (Ascending / Descending) */}
              <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200">
                    2. Urutan Kategori Sort (Ascending / Descending)
                  </h4>
                  <span className="text-[11px] text-slate-400">Centang &amp; atur urutan prioritas sort</span>
                </div>

                <div className="space-y-1.5">
                  {draftPriorityConfig.sortCategories.map((cat, idx) => {
                    const updateSortCat = (patch: { enabled?: boolean; direction?: SulamSortDirection }) => {
                      setDraftPriorityConfig((prev) => ({
                        ...prev,
                        sortCategories: prev.sortCategories.map((c) =>
                          c.key === cat.key ? { ...c, ...patch } : c
                        ),
                      }));
                    };

                    const moveSortCat = (delta: -1 | 1) => {
                      const targetIdx = idx + delta;
                      if (targetIdx < 0 || targetIdx >= draftPriorityConfig.sortCategories.length) return;
                      setDraftPriorityConfig((prev) => {
                        const next = [...prev.sortCategories];
                        const [moved] = next.splice(idx, 1);
                        next.splice(targetIdx, 0, moved);
                        return { ...prev, sortCategories: next };
                      });
                    };

                    return (
                      <div
                        key={cat.key}
                        className={`flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 px-3 py-2 rounded-xl border transition-colors ${
                          cat.enabled
                            ? 'bg-white dark:bg-slate-900 border-emerald-300 dark:border-emerald-800'
                            : 'bg-slate-50/70 dark:bg-slate-950/40 border-slate-200 dark:border-slate-800 opacity-75'
                        }`}
                      >
                        <label className="flex items-center gap-2.5 cursor-pointer select-none min-w-[150px]">
                          <input
                            type="checkbox"
                            checked={cat.enabled}
                            onChange={(e) => updateSortCat({ enabled: e.target.checked })}
                            className="rounded border-slate-300 text-[#00873D] focus:ring-[#00873D] accent-[#00873D]"
                          />
                          <span className="font-bold text-slate-800 dark:text-slate-100">
                            {cat.label}
                          </span>
                        </label>

                        <div className="flex items-center gap-1.5 ml-auto">
                          {/* Urutan Prioritas Naik / Turun */}
                          <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 overflow-hidden mr-1">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => moveSortCat(-1)}
                              title="Naikkan urutan sort"
                              className="p-1.5 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === draftPriorityConfig.sortCategories.length - 1}
                              onClick={() => moveSortCat(1)}
                              title="Turunkan urutan sort"
                              className="p-1.5 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 disabled:opacity-30 cursor-pointer border-l border-slate-200 dark:border-slate-700"
                            >
                              <ArrowDown className="w-3 h-3" />
                            </button>
                          </div>

                          {/* Pilihan Ascending / Descending */}
                          <button
                            type="button"
                            onClick={() => updateSortCat({ direction: 'asc' })}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                              cat.direction === 'asc'
                                ? 'bg-[#00873D] border-[#00873D] text-white'
                                : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            Ascending
                          </button>
                          <button
                            type="button"
                            onClick={() => updateSortCat({ direction: 'desc' })}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                              cat.direction === 'desc'
                                ? 'bg-[#00873D] border-[#00873D] text-white'
                                : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            Descending
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Footer Buttons: Reset | Batal | Simpan */}
            <div className="flex items-center justify-between px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/90 shrink-0">
              <button
                type="button"
                disabled={isSavingPriorityConfig}
                onClick={async () => {
                  try {
                    setIsSavingPriorityConfig(true);
                    setPriorityConfigFeedback(null);
                    const res = await fetch('/api/sulam/priority-config', {
                      method: 'DELETE',
                    });
                    const json = await res.json();
                    if (!res.ok || !json.success) {
                      setPriorityConfigFeedback({
                        type: 'error',
                        text: json.message || 'Gagal mereset pengaturan Atur Prioritas.',
                      });
                      return;
                    }
                    if (json.data) {
                      setPriorityConfig(json.data);
                      setDraftPriorityConfig(json.data);
                    }
                    setSortBy('');
                    setPage(1);
                    setPriorityConfigFeedback({
                      type: 'success',
                      text: 'Pengaturan dikembalikan ke default.',
                    });
                    await fetchData(true);
                  } catch {
                    setPriorityConfigFeedback({
                      type: 'error',
                      text: 'Terjadi kesalahan jaringan saat mereset pengaturan.',
                    });
                  } finally {
                    setIsSavingPriorityConfig(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isSavingPriorityConfig}
                  onClick={() => setIsPriorityModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 transition-colors cursor-pointer disabled:opacity-50"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={isSavingPriorityConfig}
                  onClick={async () => {
                    try {
                      setIsSavingPriorityConfig(true);
                      setPriorityConfigFeedback(null);
                      const res = await fetch('/api/sulam/priority-config', {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(draftPriorityConfig),
                      });
                      const json = await res.json();
                      if (!res.ok || !json.success) {
                        setPriorityConfigFeedback({
                          type: 'error',
                          text: json.message || 'Gagal menyimpan pengaturan Atur Prioritas.',
                        });
                        return;
                      }
                      if (json.data) {
                        setPriorityConfig(json.data);
                        setDraftPriorityConfig(json.data);
                      }
                      setSortBy('');
                      setPage(1);
                      setIsPriorityModalOpen(false);
                      await fetchData(true);
                    } catch {
                      setPriorityConfigFeedback({
                        type: 'error',
                        text: 'Terjadi kesalahan jaringan saat menyimpan pengaturan.',
                      });
                    } finally {
                      setIsSavingPriorityConfig(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#00873D] hover:bg-[#007032] text-white text-xs font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isSavingPriorityConfig ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Menyimpan...</span>
                    </>
                  ) : (
                    <span>Simpan</span>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Drawer Detail Lokasi List Sulam */}
      <SulamLokasiDetailDrawer
        isOpen={Boolean(selectedDetailRow)}
        onClose={() => setSelectedDetailRow(null)}
        lokasi={selectedDetailRow?.lokasi || null}
        rowData={selectedDetailRow}
      />

      {/* Pop-up Tooltip Umur Rawat rata tengah saat hover Tgl Rawat */}
      {hoveredTglRawatTooltip && (
        <div
          style={{
            left: `${hoveredTglRawatTooltip.x}px`,
            top: `${hoveredTglRawatTooltip.y}px`,
          }}
          className="fixed -translate-x-1/2 -translate-y-full z-[9999] pointer-events-none px-3 py-1.5 rounded-xl bg-[#0f172a] text-white border border-slate-700 shadow-2xl text-[11px] font-bold text-center whitespace-nowrap flex items-center justify-center"
        >
          <span className="text-center">{hoveredTglRawatTooltip.text}</span>
        </div>
      )}
    </div>
  );
}
