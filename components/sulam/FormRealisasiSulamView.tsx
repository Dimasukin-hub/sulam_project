'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  CheckSquare,
  Send,
  Calendar,
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Search,
  MapPin,
  Layers,
  Sprout,
  XCircle,
  Pencil,
  Trash2,
  X,
  Plus,
  Download,
} from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import DeleteConfirmationModal from '@/components/DeleteConfirmationModal';
import SulamSelectDropdown, { SulamSelectBadge } from '@/components/sulam/SulamSelectDropdown';
import SulamPaginationFooter from '@/components/sulam/SulamPaginationFooter';
import {
  formatOrderDateDDMMYYYY,
  normalizeSpekBibitLabel,
  SPEK_BIBIT_STANDARD_OPTIONS,
} from '@/lib/sulamClassOptions';

interface SpekSummaryInfo {
  spek: string;
  latestOrderId: number | null;
  orderedRit: number;
  dropRitTotal: number;
  dropBtgTotal: number;
  realBtgTotal: number;
  saldoBibitBtg: number;
  stdRit: number;
}

interface MasterLokasiItem {
  lokasi: string;
  wilayah: string | null;
  status?: string | null;
  dropRitTotal?: number;
  dropBtgTotal?: number;
  dropSpek?: string | null;
  dropStdRit?: number;
  realBtgTotal?: number;
  saldoBibitBtg?: number;
  orderedSpeks?: string[];
  droppedSpeks?: string[];
}

interface RealSlotState {
  id: string;
  lokasi: string;
  lokasiSearch: string;
  wilayah: string;
  tanggal: string;
  jenisBibitDrop: string;
  jumlahTk: number | '';
  jumlahBibit: number | '';
  orderedSpeks: string[];
  droppedSpeks: string[];
  spekSummaries: Record<string, SpekSummaryInfo>;
  primarySummary: {
    dropRitTotal: number;
    dropBtgTotal: number;
    dropSpek: string | null;
    realBtgTotal: number;
    saldoBibitBtg: number;
  } | null;
  calMonth: number;
  calYear: number;
}

function createEmptyRealSlot(): RealSlotState {
  const now = new Date();
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    lokasi: '',
    lokasiSearch: '',
    wilayah: '',
    tanggal: '',
    jenisBibitDrop: '',
    jumlahTk: '',
    jumlahBibit: '',
    orderedSpeks: [],
    droppedSpeks: [],
    spekSummaries: {},
    primarySummary: null,
    calMonth: now.getMonth(),
    calYear: now.getFullYear(),
  };
}

const MONTH_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

export default function FormRealisasiSulamView() {
  const { user, canEditMenuAccess, isMenuViewOnlyAccess } = useAuth();
  const canEditRealForm = canEditMenuAccess('sulam', 'form_realisasi_sulam');
  const isRealViewOnly = isMenuViewOnlyAccess('sulam', 'form_realisasi_sulam');
  const userRole = String(user?.role || '').trim().toLowerCase();
  const userWilayah = user?.wilayah ? String(user.wilayah).trim().toUpperCase() : '';
  const isSuperOrAdmin = userRole === 'super_admin' || userRole === 'admin';
  const canFormEdit = userRole === 'super_admin' || (canEditRealForm && !isRealViewOnly);
  const canEditReal = userRole === 'super_admin' || (userRole === 'admin' && canFormEdit);
  const canDeleteReal = canEditReal;
  const canShowActionCol = canEditReal || canDeleteReal;
  const lockedWilayah = !isSuperOrAdmin && userWilayah && userWilayah !== 'ALL' ? userWilayah : '';

  const [lokasiList, setLokasiList] = useState<MasterLokasiItem[]>([]);
  const [slots, setSlots] = useState<RealSlotState[]>(() => [
    createEmptyRealSlot(),
    createEmptyRealSlot(),
    createEmptyRealSlot(),
  ]);
  const [openLokasiSlotId, setOpenLokasiSlotId] = useState<string | null>(null);
  const [openCalendarSlotId, setOpenCalendarSlotId] = useState<string | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formMessage, setFormMessage] = useState<{ type: 'success' | 'error' | 'warning'; text: string } | null>(null);
  const [realHistory, setRealHistory] = useState<any[]>([]);
  const [isHistoryLoading, setIsHistoryLoading] = useState(true);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyTotalPages, setHistoryTotalPages] = useState(1);
  const historyPageRef = useRef(1);
  const historyReqIdRef = useRef(0);
  const HISTORY_PAGE_SIZE = 25;

  // Edit & Delete states
  const [editingItem, setEditingItem] = useState<any | null>(null);
  const [editLokasi, setEditLokasi] = useState('');
  const [editWilayah, setEditWilayah] = useState('');
  const [editTanggal, setEditTanggal] = useState('');
  const [editNamaPenginput, setEditNamaPenginput] = useState('');
  const [editJenisDrop, setEditJenisDrop] = useState('');
  const [editJumlahTk, setEditJumlahTk] = useState<number | ''>('');
  const [editJumlahBibit, setEditJumlahBibit] = useState<number | ''>('');
  const [isEditSaving, setIsEditSaving] = useState(false);
  const [deletingItem, setDeletingItem] = useState<any | null>(null);
  const [isDeletingItem, setIsDeletingItem] = useState(false);

  async function fetchLokasiOptions() {
    try {
      const res = await fetch('/api/sulam/lookup-lokasi');
      const json = await res.json();
      if (json.success && Array.isArray(json.lokasiList)) {
        setLokasiList(json.lokasiList);
      }
    } catch (e) {
      console.error('Error fetching lokasi options:', e);
    }
  }

  useEffect(() => {
    historyPageRef.current = historyPage;
    fetchRealHistory(historyPage);
  }, [lockedWilayah, historyPage]);

  useEffect(() => {
    fetchLokasiOptions();
    const handleSync = () => {
      fetchLokasiOptions();
      fetchRealHistory(historyPageRef.current);
    };
    window.addEventListener('sulam_updated', handleSync);
    window.addEventListener('master_data_updated', handleSync);
    return () => {
      window.removeEventListener('sulam_updated', handleSync);
      window.removeEventListener('master_data_updated', handleSync);
    };
  }, [lockedWilayah]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('.lokasi-dropdown-container')) {
        setOpenLokasiSlotId(null);
      }
      if (!target.closest('.datepicker-dropdown-container')) {
        setOpenCalendarSlotId(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  async function fetchRealHistory(targetPage = historyPageRef.current) {
    const reqId = ++historyReqIdRef.current;
    const safeTargetPage = Math.max(1, targetPage);
    setIsHistoryLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(safeTargetPage),
        limit: String(HISTORY_PAGE_SIZE),
      });
      if (lockedWilayah) params.set('wilayah', lockedWilayah);
      const res = await fetch(`/api/sulam/form-realisasi?${params.toString()}`);
      const json = await res.json();
      if (reqId !== historyReqIdRef.current) return;
      if (json.success && Array.isArray(json.data)) {
        const nextTotalPages = Math.max(1, Number(json.pagination?.totalPages || 1));
        setHistoryTotalPages(nextTotalPages);
        // Jaga agar saat item terakhir di halaman > 1 terhapus, halaman otomatis mundur ke totalPages terakhir
        if (safeTargetPage > nextTotalPages) {
          historyPageRef.current = nextTotalPages;
          setHistoryPage(nextTotalPages);
          return;
        }
        const list = lockedWilayah
          ? json.data.filter((d: any) => String(d.wilayah || '').trim().toUpperCase() === lockedWilayah)
          : json.data;
        setRealHistory(list);
      }
    } catch (e) {
      if (reqId === historyReqIdRef.current) {
        console.error('Error fetching real history:', e);
      }
    } finally {
      if (reqId === historyReqIdRef.current) {
        setIsHistoryLoading(false);
      }
    }
  }

  const updateSlot = (slotId: string, patch: Partial<RealSlotState>) => {
    setSlots((prev) => prev.map((s) => (s.id === slotId ? { ...s, ...patch } : s)));
    setFormMessage((prev) => (prev?.type === 'error' ? null : prev));
  };

  async function handleSelectLokasi(slotId: string, lok: string, wil: string | null) {
    const meta = lokasiList.find((item) => item.lokasi.trim().toUpperCase() === lok.trim().toUpperCase());
    updateSlot(slotId, {
      lokasi: lok,
      lokasiSearch: lok,
      wilayah: wil || meta?.wilayah || '',
      orderedSpeks: meta?.orderedSpeks || [],
      droppedSpeks: meta?.droppedSpeks || [],
      spekSummaries: {},
      primarySummary: meta
        ? {
            dropRitTotal: meta.dropRitTotal ?? 0,
            dropBtgTotal: meta.dropBtgTotal ?? 0,
            dropSpek: meta.dropSpek ?? null,
            realBtgTotal: meta.realBtgTotal ?? 0,
            saldoBibitBtg: meta.saldoBibitBtg ?? 0,
          }
        : null,
    });
    setOpenLokasiSlotId(null);
    setFormMessage(null);

    try {
      const res = await fetch(`/api/sulam/lookup-lokasi?lokasi=${encodeURIComponent(lok)}`);
      const json = await res.json();
      if (json.success && json.data) {
        const d = json.data;
        const nextOrderedSpeks: string[] = Array.isArray(d.orderedSpeks)
          ? d.orderedSpeks
          : meta?.orderedSpeks || [];
        const nextDroppedSpeks: string[] = Array.isArray(d.droppedSpeks)
          ? d.droppedSpeks
          : meta?.droppedSpeks || [];
        updateSlot(slotId, {
          wilayah: d.wilayah || wil || meta?.wilayah || '',
          orderedSpeks: nextOrderedSpeks,
          droppedSpeks: nextDroppedSpeks,
          spekSummaries: d.spekSummaries || {},
          primarySummary: {
            dropRitTotal: d.dropRitTotal ?? 0,
            dropBtgTotal: d.dropBtgTotal ?? 0,
            dropSpek: d.dropSpek ?? null,
            realBtgTotal: d.realBtgTotal ?? 0,
            saldoBibitBtg: d.saldoBibitBtg ?? 0,
          },
        });
      }
    } catch (e) {
      console.warn('Error fetching detail lokasi:', e);
    }
  }

  const formatDateDisplay = (dateStr: string) => {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return `${String(d.getDate()).padStart(2, '0')} ${MONTH_NAMES[d.getMonth()]} ${d.getFullYear()}`;
  };

  const getDaysInMonth = (year: number, month: number) => new Date(year, month + 1, 0).getDate();
  const getFirstDayOfWeek = (year: number, month: number) => new Date(year, month, 1).getDay();

  // Dropdown Jenis Bibit Drop: tampilkan badge Ada Order & Ada Drop (opsi bertanda di paling atas)
  const buildJenisDropOptions = (orderedSpeks: string[], droppedSpeks: string[]) => {
    const normOrdered = new Set(orderedSpeks.map((s) => normalizeSpekBibitLabel(s).toLowerCase()));
    const normDropped = new Set(droppedSpeks.map((s) => normalizeSpekBibitLabel(s).toLowerCase()));
    const badged: Array<{ value: string; label: string; badges?: SulamSelectBadge[] }> = [];
    const regular: Array<{ value: string; label: string }> = [];
    for (const opt of SPEK_BIBIT_STANDARD_OPTIONS) {
      const lower = opt.toLowerCase();
      const badges: SulamSelectBadge[] = [];
      if (normOrdered.has(lower)) badges.push({ text: 'Ada Order', tone: 'emerald' });
      if (normDropped.has(lower)) badges.push({ text: 'Ada Drop', tone: 'teal' });
      if (badges.length > 0) {
        badged.push({ value: opt, label: opt, badges });
      } else {
        regular.push({ value: opt, label: opt });
      }
    }
    return [...badged, ...regular];
  };

  const getSlotSaldoSummary = (slot: RealSlotState) => {
    if (slot.jenisBibitDrop) {
      const matchedKey = Object.keys(slot.spekSummaries).find(
        (k) => k.toLowerCase() === slot.jenisBibitDrop.trim().toLowerCase()
      );
      if (matchedKey) {
        const s = slot.spekSummaries[matchedKey];
        return {
          dropRitTotal: s.dropRitTotal,
          dropBtgTotal: s.dropBtgTotal,
          dropSpek: s.spek,
          realBtgTotal: s.realBtgTotal,
          saldoBibitBtg: s.saldoBibitBtg,
          latestOrderId: s.latestOrderId,
        };
      }
      return {
        dropRitTotal: 0,
        dropBtgTotal: 0,
        dropSpek: slot.jenisBibitDrop,
        realBtgTotal: 0,
        saldoBibitBtg: 0,
        latestOrderId: null,
      };
    }
    return slot.primarySummary ? { ...slot.primarySummary, latestOrderId: null } : null;
  };

  const getFilledSlots = () =>
    slots.filter(
      (s) =>
        s.lokasi.trim() !== '' ||
        s.lokasiSearch.trim() !== '' ||
        s.tanggal.trim() !== '' ||
        s.jumlahTk !== '' ||
        s.jumlahBibit !== '' ||
        s.jenisBibitDrop.trim() !== ''
    );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canFormEdit) {
      setFormMessage({ type: 'error', text: 'Mode View Only: Anda tidak memiliki izin menyimpan Form Realisasi Sulam.' });
      return;
    }

    const filled = getFilledSlots();
    if (filled.length === 0) {
      setFormMessage({ type: 'error', text: 'Isi minimal 1 lokasi realisasi terlebih dahulu!' });
      return;
    }

    const scopedList = lockedWilayah
      ? lokasiList.filter((item) => String(item.wilayah || '').trim().toUpperCase() === lockedWilayah)
      : lokasiList;

    const slotErrors: string[] = [];
    for (let i = 0; i < filled.length; i++) {
      const s = filled[i];
      const cleanLok = s.lokasi.trim().toUpperCase();
      if (!cleanLok) {
        slotErrors.push(`Kotak Realisasi #${i + 1}: Lokasi wajib dipilih dari daftar dropdown.`);
        continue;
      }
      if (!scopedList.some((item) => item.lokasi.trim().toUpperCase() === cleanLok)) {
        slotErrors.push(`Lokasi ${cleanLok}: Hanya dapat memilih lokasi yang tersedia pada daftar dropdown.`);
        continue;
      }
      const missingFields: string[] = [];
      if (!s.tanggal) missingFields.push('Tanggal Realisasi');
      if (!s.jenisBibitDrop.trim()) missingFields.push('Jenis Bibit Drop');
      if ((Number(s.jumlahTk) || 0) <= 0) missingFields.push('Jumlah Tenaga Kerja (TK) (> 0)');
      if ((Number(s.jumlahBibit) || 0) <= 0) missingFields.push('Jumlah Bibit (> 0)');
      if (missingFields.length > 0) {
        slotErrors.push(`Lokasi ${cleanLok}: ${missingFields.join(', ')} wajib diisi!`);
      }
    }

    if (slotErrors.length > 0) {
      setFormMessage({
        type: 'error',
        text: slotErrors.join(' | '),
      });
      return;
    }

    setIsSubmitting(true);
    setFormMessage(null);

    try {
      const items = filled.map((s) => {
        const matchedSpecKey = Object.keys(s.spekSummaries).find(
          (k) => k.toLowerCase() === s.jenisBibitDrop.trim().toLowerCase()
        );
        return {
          lokasi: s.lokasi.trim().toUpperCase(),
          wilayah: s.wilayah.trim().toUpperCase(),
          tanggal: s.tanggal,
          jumlahTk: Number(s.jumlahTk) || 0,
          jumlahBibit: Number(s.jumlahBibit) || 0,
          jenisBibitDrop: s.jenisBibitDrop.trim(),
          orderId: matchedSpecKey ? s.spekSummaries[matchedSpecKey]?.latestOrderId : null,
        };
      });

      const res = await fetch('/api/sulam/form-realisasi', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || 'Gagal menyimpan transaksi realisasi.');
      }

      setFormMessage({
        type: 'success',
        text: json.message || 'Transaksi realisasi sulam berhasil disimpan!',
      });

      setSlots([createEmptyRealSlot(), createEmptyRealSlot(), createEmptyRealSlot()]);
      historyPageRef.current = 1;
      if (historyPage !== 1) {
        setHistoryPage(1);
      } else {
        fetchRealHistory(1);
      }
      fetchLokasiOptions();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('sulam_updated'));
        window.dispatchEvent(new CustomEvent('master_data_updated'));
      }
    } catch (err: any) {
      setFormMessage({ type: 'error', text: err.message || 'Terjadi kesalahan sistem.' });
    } finally {
      setIsSubmitting(false);
    }
  }

  function openEditModal(item: any) {
    setEditingItem(item);
    setEditLokasi(item.lokasi || '');
    setEditWilayah(item.wilayah || '');
    setEditTanggal(item.tanggal ? new Date(item.tanggal).toISOString().slice(0, 10) : '');
    setEditNamaPenginput(item.namaPenginput || '-');
    setEditJenisDrop(item.jenisBibitDrop || '');
    setEditJumlahTk(item.jumlahTk ?? 0);
    setEditJumlahBibit(item.jumlahBibit ?? 0);
  }

  async function handleEditLokasiChange(lok: string) {
    const clean = lok.trim().toUpperCase();
    setEditLokasi(clean);
    const matched = lokasiList.find((l) => l.lokasi === clean);
    if (matched?.wilayah) setEditWilayah(matched.wilayah);
    if (!clean) return;
    try {
      const res = await fetch(`/api/sulam/lookup-lokasi?lokasi=${encodeURIComponent(clean)}`);
      const json = await res.json();
      if (json.success && json.data?.wilayah) {
        setEditWilayah(json.data.wilayah);
      }
    } catch {
      // ignore lookup error
    }
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingItem || !editLokasi.trim() || !editTanggal) return;
    if (!editJenisDrop.trim()) {
      alert('Jenis Bibit Drop wajib dipilih!');
      return;
    }
    const nTk = Number(editJumlahTk) || 0;
    if (nTk <= 0) {
      alert('Jumlah Tenaga Kerja (TK) wajib diisi dan lebih dari 0!');
      return;
    }
    const nBibit = Number(editJumlahBibit) || 0;
    if (nBibit <= 0) {
      alert('Jumlah bibit harus lebih dari 0!');
      return;
    }

    try {
      setIsEditSaving(true);
      const res = await fetch('/api/sulam/form-realisasi', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editingItem.id,
          lokasi: editLokasi,
          wilayah: editWilayah,
          tanggal: editTanggal,
          jenisBibitDrop: editJenisDrop.trim(),
          jumlahTk: Number(editJumlahTk) || 0,
          jumlahBibit: nBibit,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        alert(json.message || 'Gagal menyimpan perubahan Form Realisasi Sulam.');
        return;
      }
      setFormMessage({ type: 'success', text: json.message || 'Data Form Realisasi Sulam berhasil diperbarui.' });
      setEditingItem(null);
      fetchRealHistory(historyPageRef.current);
      fetchLokasiOptions();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('sulam_updated'));
        window.dispatchEvent(new CustomEvent('master_data_updated'));
      }
    } catch {
      alert('Terjadi kesalahan koneksi saat memperbarui data realisasi.');
    } finally {
      setIsEditSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deletingItem) return;
    try {
      setIsDeletingItem(true);
      const res = await fetch(`/api/sulam/form-realisasi?id=${deletingItem.id}`, {
        method: 'DELETE',
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        alert(json.message || 'Gagal menghapus data Form Realisasi Sulam.');
        return;
      }
      setFormMessage({ type: 'success', text: json.message || 'Data Form Realisasi Sulam berhasil dihapus.' });
      setDeletingItem(null);
      fetchRealHistory(historyPageRef.current);
      fetchLokasiOptions();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('sulam_updated'));
        window.dispatchEvent(new CustomEvent('master_data_updated'));
      }
    } catch {
      alert('Terjadi kesalahan koneksi saat menghapus data realisasi.');
    } finally {
      setIsDeletingItem(false);
    }
  }

  return (
    <div className="space-y-4 sm:space-y-6 w-full pb-12">
      {/* HEADER SECTION */}
      <div className="p-6 rounded-3xl bg-linear-to-r from-teal-600 to-emerald-700 text-white shadow-lg relative overflow-hidden">
        <div className="absolute right-0 top-0 translate-x-12 -translate-y-8 w-64 h-64 bg-white/10 rounded-full blur-2xl pointer-events-none" />
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 relative z-10">
          <div>
            <h1 className="text-2xl font-black tracking-tight">Form Realisasi Sulam</h1>
            <p className="text-xs text-white/80 mt-1 max-w-xl">
              Pencatatan realisasi penanaman bibit sulam di lokasi lahan sesuai jenis bibit yang sudah di-drop.
            </p>
          </div>
        </div>
      </div>

      {/* ALERT / MESSAGE */}
      {formMessage && (
        <div
          className={`p-4 rounded-2xl border text-xs font-semibold flex items-start gap-2.5 transition-all animate-in fade-in ${
            formMessage.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500/40 text-emerald-800 dark:text-emerald-300'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-500/40 text-rose-800 dark:text-rose-300'
          }`}
        >
          {formMessage.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 mt-0.5" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" />
          )}
          <span className="flex-1">{formMessage.text}</span>
        </div>
      )}

      {/* FORM INPUT SECTION (Default 3 Lokasi + Tambah Lokasi) */}
      <form
        onSubmit={handleSubmit}
        className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-5"
      >
        <h2 className="text-sm font-extrabold text-slate-800 dark:text-slate-100 flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
          <Layers className="w-4 h-4 text-teal-600" />
          <span>Input Data Realisasi Tanam Sulam</span>
        </h2>

        {isRealViewOnly && (
          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300/70 dark:border-amber-800/60 text-amber-800 dark:text-amber-300 text-xs font-semibold">
            Mode View Only — Anda hanya dapat melihat riwayat realisasi tanam sulam dan tidak dapat menginput atau mengubah data.
          </div>
        )}

        <div className="space-y-4">
          {slots.map((slot, slotIdx) => {
            const scopedLokasiList = lockedWilayah
              ? lokasiList.filter((item) => String(item.wilayah || '').trim().toUpperCase() === lockedWilayah)
              : lokasiList;
            const lokasiQuery = slot.lokasiSearch.trim().toUpperCase();
            const filteredLokasiList = scopedLokasiList.filter((item) =>
              !lokasiQuery ? true : item.lokasi.trim().toUpperCase().startsWith(lokasiQuery)
            );
            const isUnregisteredQuery = Boolean(lokasiQuery && filteredLokasiList.length === 0);
            const isLokOpen = openLokasiSlotId === slot.id;
            const isCalOpen = openCalendarSlotId === slot.id;
            const jenisDropOpts = buildJenisDropOptions(slot.orderedSpeks, slot.droppedSpeks);
            const saldoInfo = slot.lokasi ? getSlotSaldoSummary(slot) : null;

            return (
              <div
                key={slot.id}
                className="p-4 rounded-2xl bg-slate-50/70 dark:bg-slate-800/35 border border-slate-200/90 dark:border-slate-700/80 space-y-4"
              >
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200/70 dark:border-slate-700/70">
                  <span className="text-[11px] font-black uppercase tracking-wider text-teal-700 dark:text-teal-400">
                    Lokasi Realisasi #{slotIdx + 1}
                  </span>
                  {slots.length > 1 && canFormEdit && (
                    <button
                      type="button"
                      onClick={() => {
                        setSlots((prev) => prev.filter((item) => item.id !== slot.id));
                        setFormMessage((prev) => (prev?.type === 'error' ? null : prev));
                      }}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Hapus</span>
                    </button>
                  )}
                </div>

                {/* Row 1: Lokasi, Wilayah, Tanggal Realisasi, Jenis Bibit Drop */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  {/* 1. Lokasi */}
                  <div className="relative lokasi-dropdown-container">
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-slate-500" />
                      <span>
                        Lokasi <b className="text-rose-500">*</b>
                      </span>
                    </label>
                    <div className="relative">
                      <input
                        type="text"
                        value={isLokOpen ? slot.lokasiSearch : slot.lokasi || ''}
                        onChange={(e) => {
                          const val = e.target.value.toUpperCase();
                          const trimmed = val.trim();
                          const match = trimmed
                            ? scopedLokasiList.find((item) => item.lokasi.trim().toUpperCase() === trimmed)
                            : undefined;
                          if (match) {
                            handleSelectLokasi(slot.id, match.lokasi, match.wilayah);
                          } else {
                            updateSlot(slot.id, {
                              lokasi: '',
                              lokasiSearch: val,
                              wilayah: '',
                              orderedSpeks: [],
                              droppedSpeks: [],
                              spekSummaries: {},
                              primarySummary: null,
                            });
                          }
                          setOpenLokasiSlotId(slot.id);
                        }}
                        onFocus={() => {
                          updateSlot(slot.id, { lokasiSearch: slot.lokasi || '' });
                          setOpenLokasiSlotId(slot.id);
                        }}
                        placeholder="Pilih Lokasi"
                        className="w-full pl-3.5 pr-9 py-2.5 rounded-xl bg-white dark:bg-slate-800 border-2 border-slate-300 dark:border-slate-600 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none"
                      />
                      {(slot.lokasi || slot.lokasiSearch) ? (
                        <button
                          type="button"
                          onClick={() => {
                            updateSlot(slot.id, {
                              lokasi: '',
                              lokasiSearch: '',
                              wilayah: '',
                              orderedSpeks: [],
                              droppedSpeks: [],
                              spekSummaries: {},
                              primarySummary: null,
                            });
                            setOpenLokasiSlotId(null);
                          }}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer p-0.5"
                        >
                          <XCircle className="w-4 h-4" />
                        </button>
                      ) : (
                        <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                      )}
                    </div>

                    {isLokOpen && (
                      <div className="absolute left-0 right-0 top-full mt-1.5 max-h-48 overflow-y-auto rounded-xl bg-white dark:bg-slate-900 border-2 border-slate-300 dark:border-slate-700 shadow-xl z-50 divide-y divide-slate-100 dark:divide-slate-800">
                        {isUnregisteredQuery ? (
                          <div className="px-3 py-2.5 text-xs font-semibold text-rose-600 dark:text-rose-400 text-center">
                            Kode lokasi tidak terdaftar pada daftar dropdown wilayah tugas Anda
                          </div>
                        ) : filteredLokasiList.length === 0 ? (
                          <div className="px-3 py-2 text-xs text-slate-400 text-center">
                            Lokasi tidak ditemukan pada daftar dropdown
                          </div>
                        ) : (
                          filteredLokasiList.map((item) => (
                            <button
                              key={item.lokasi}
                              type="button"
                              onClick={() => handleSelectLokasi(slot.id, item.lokasi, item.wilayah)}
                              className="w-full px-3.5 py-2 text-left text-xs hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-between gap-2 cursor-pointer"
                            >
                              <span className="font-bold text-teal-600">{item.lokasi}</span>
                              <span className="text-[10.5px] font-mono text-slate-400">{item.wilayah || '-'}</span>
                            </button>
                          ))
                        )}
                      </div>
                    )}
                  </div>

                  {/* 2. Wilayah */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      Wilayah
                    </label>
                    <input
                      type="text"
                      value={slot.wilayah}
                      readOnly
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-not-allowed"
                    />
                  </div>

                  {/* 3. Tanggal Realisasi */}
                  <div className="relative datepicker-dropdown-container">
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-slate-500" />
                      <span>
                        Tanggal Realisasi <b className="text-rose-500">*</b>
                      </span>
                    </label>
                    <div
                      onClick={() => setOpenCalendarSlotId(isCalOpen ? null : slot.id)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-800 border-2 border-slate-300 dark:border-slate-600 text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center justify-between cursor-pointer shadow-2xs hover:border-teal-600 transition-colors"
                    >
                      <span className="min-h-[16px]">{formatDateDisplay(slot.tanggal)}</span>
                      <Calendar className="w-4 h-4 text-slate-400" />
                    </div>

                    {isCalOpen && (
                      <div className="absolute right-0 top-full mt-1.5 w-64 p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl z-50 animate-in fade-in zoom-in-95 duration-150">
                        <div className="flex items-center justify-between mb-2">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (slot.calMonth === 0) {
                                updateSlot(slot.id, { calMonth: 11, calYear: slot.calYear - 1 });
                              } else {
                                updateSlot(slot.id, { calMonth: slot.calMonth - 1 });
                              }
                            }}
                            className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <ChevronLeft className="w-4 h-4 text-slate-600 dark:text-slate-300" />
                          </button>
                          <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                            {MONTH_NAMES[slot.calMonth]} {slot.calYear}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (slot.calMonth === 11) {
                                updateSlot(slot.id, { calMonth: 0, calYear: slot.calYear + 1 });
                              } else {
                                updateSlot(slot.id, { calMonth: slot.calMonth + 1 });
                              }
                            }}
                            className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <ChevronRight className="w-4 h-4 text-slate-600 dark:text-slate-300" />
                          </button>
                        </div>

                        <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-slate-400 mb-1">
                          <span>Min</span><span>Sen</span><span>Sel</span><span>Rab</span><span>Kam</span><span>Jum</span><span>Sab</span>
                        </div>

                        <div className="grid grid-cols-7 gap-1">
                          {Array.from({ length: getFirstDayOfWeek(slot.calYear, slot.calMonth) }).map((_, i) => (
                            <div key={`empty-${i}`} />
                          ))}
                          {Array.from({ length: getDaysInMonth(slot.calYear, slot.calMonth) }).map((_, i) => {
                            const dayNum = i + 1;
                            const dateStr = `${slot.calYear}-${String(slot.calMonth + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
                            const isSelected = slot.tanggal === dateStr;
                            return (
                              <button
                                key={dayNum}
                                type="button"
                                onClick={() => {
                                  updateSlot(slot.id, { tanggal: dateStr });
                                  setOpenCalendarSlotId(null);
                                }}
                                className={`h-7 w-7 mx-auto rounded-lg text-xs font-semibold flex items-center justify-center transition-colors cursor-pointer ${
                                  isSelected
                                    ? 'bg-teal-600 text-white font-bold'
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
                              updateSlot(slot.id, { tanggal: '' });
                              setOpenCalendarSlotId(null);
                            }}
                            className="text-rose-500 hover:text-rose-600 dark:text-rose-400 cursor-pointer"
                          >
                            Kosongkan
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const now = new Date();
                              const y = now.getFullYear();
                              const m = String(now.getMonth() + 1).padStart(2, '0');
                              const d = String(now.getDate()).padStart(2, '0');
                              updateSlot(slot.id, {
                                tanggal: `${y}-${m}-${d}`,
                                calYear: y,
                                calMonth: now.getMonth(),
                              });
                              setOpenCalendarSlotId(null);
                            }}
                            className="text-teal-600 hover:text-teal-700 dark:text-teal-400 cursor-pointer"
                          >
                            Hari ini
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* 4. Jenis Bibit Drop (badge Ada Order & Ada Drop di posisi paling atas, semua 9 opsi tetap bisa dipilih) */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5 flex items-center justify-between gap-2 flex-wrap">
                      <span>
                        Jenis Bibit Drop <span className="text-rose-500">*</span>
                      </span>
                      {(slot.orderedSpeks.length > 0 || slot.droppedSpeks.length > 0) && (
                        <span className="inline-flex items-center gap-1.5 flex-wrap text-[10px] font-bold">
                          {slot.orderedSpeks.length > 0 && (
                            <span className="text-emerald-600 dark:text-emerald-400">
                              Ada order: {slot.orderedSpeks.join(', ')}
                            </span>
                          )}
                          {slot.droppedSpeks.length > 0 && (
                            <span className="text-teal-600 dark:text-teal-400">
                              • Ada drop
                            </span>
                          )}
                        </span>
                      )}
                    </label>
                    <SulamSelectDropdown
                      value={slot.jenisBibitDrop}
                      options={jenisDropOpts}
                      onChange={(val) => updateSlot(slot.id, { jenisBibitDrop: val })}
                      placeholder="Pilih Jenis Bibit Drop"
                      accent="teal"
                      triggerClassName="py-2.5 bg-white dark:bg-slate-800 border-2 border-slate-300 dark:border-slate-600 shadow-2xs"
                    />
                  </div>
                </div>

                {/* Saldo Info Banner terisolasi per jenis bibit / order terbaru */}
                {saldoInfo && (
                  <div>
                    {(saldoInfo.dropBtgTotal ?? 0) > 0 || (saldoInfo.realBtgTotal ?? 0) > 0 ? (
                      <div
                        className={`px-3 py-2 rounded-xl border text-[11px] font-semibold leading-relaxed ${
                          (saldoInfo.saldoBibitBtg ?? 0) > 0
                            ? 'bg-teal-50/80 dark:bg-teal-950/40 border-teal-200 dark:border-teal-800 text-teal-900 dark:text-teal-200'
                            : 'bg-amber-50/80 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200'
                        }`}
                      >
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <Sprout className="w-3.5 h-3.5 shrink-0" />
                          <span className="font-bold">
                            Drop: {saldoInfo.dropRitTotal ?? 0} Rit
                            {saldoInfo.dropSpek ? ` (${saldoInfo.dropSpek})` : ''}
                          </span>
                          <span>• Total {(saldoInfo.dropBtgTotal ?? 0).toLocaleString('id-ID')} Btg</span>
                          <span>|</span>
                          <span>Terpakai: {(saldoInfo.realBtgTotal ?? 0).toLocaleString('id-ID')} Btg</span>
                          <span>|</span>
                          <span className="font-extrabold">
                            Sisa Saldo: {(saldoInfo.saldoBibitBtg ?? 0).toLocaleString('id-ID')} Btg
                          </span>
                        </div>
                      </div>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        Belum ada riwayat Drop Bibit{slot.jenisBibitDrop ? ` (${slot.jenisBibitDrop})` : ''} (Sisa Saldo: 0 Btg)
                      </span>
                    )}
                  </div>
                )}

                {/* Row 2: Jumlah TK & Jumlah Bibit */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 w-full">
                  <div className="p-2.5 rounded-xl bg-slate-500/5 dark:bg-slate-500/10 border-2 border-slate-300 dark:border-slate-600 focus-within:border-teal-500 transition-all text-center shadow-2xs">
                    <span className="text-[11px] font-extrabold text-slate-700 dark:text-slate-300 block mb-1">
                      Jumlah Tenaga Kerja (TK) <b className="text-rose-500">*</b>
                    </span>
                    <input
                      type="number"
                      min="1"
                      value={slot.jumlahTk}
                      onChange={(e) =>
                        updateSlot(slot.id, {
                          jumlahTk: e.target.value === '' ? '' : Math.max(0, parseInt(e.target.value, 10) || 0),
                        })
                      }
                      placeholder="0"
                      className="w-full text-center text-base sm:text-lg font-mono font-black text-slate-900 dark:text-white bg-transparent focus:outline-none py-1 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    />
                    <span className="text-[10px] text-slate-400 block text-center mt-0.5 font-semibold">Orang</span>
                  </div>

                  <div className="p-2.5 rounded-xl bg-teal-500/5 dark:bg-teal-500/10 border-2 border-teal-500/40 dark:border-teal-500/60 focus-within:border-teal-500 transition-all text-center shadow-2xs">
                    <span className="text-[11px] font-extrabold text-teal-800 dark:text-teal-300 block mb-1">
                      Jumlah Bibit (Batang) <b className="text-rose-500">*</b>
                    </span>
                    <input
                      type="number"
                      min="1"
                      value={slot.jumlahBibit}
                      onChange={(e) =>
                        updateSlot(slot.id, {
                          jumlahBibit: e.target.value === '' ? '' : Math.max(0, parseInt(e.target.value, 10) || 0),
                        })
                      }
                      placeholder="0"
                      className="w-full text-center text-base sm:text-lg font-mono font-black text-slate-900 dark:text-white bg-transparent focus:outline-none py-1 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    />
                    <span className="text-[10px] text-slate-400 block text-center mt-0.5 font-semibold">Batang</span>
                  </div>
                </div>

                {saldoInfo &&
                  Number(slot.jumlahBibit) > 0 &&
                  Number(slot.jumlahBibit) > (saldoInfo.saldoBibitBtg ?? 0) && (
                    <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/70 text-amber-800 dark:text-amber-300 text-xs font-semibold flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
                      <span>
                        Perhatian: Jumlah bibit diinput ({Number(slot.jumlahBibit).toLocaleString('id-ID')} btg) melebihi sisa saldo bibit ({(saldoInfo.saldoBibitBtg ?? 0).toLocaleString('id-ID')} btg). Data tetap dapat disimpan.
                      </span>
                    </div>
                  )}
              </div>
            );
          })}
        </div>

        {/* Footer Buttons: Tambah Lokasi (Kiri) & Simpan (Kanan) */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <button
            type="button"
            disabled={!canFormEdit}
            onClick={() => setSlots((prev) => [...prev, createEmptyRealSlot()])}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-dashed border-teal-400 dark:border-teal-700 bg-teal-50/60 dark:bg-teal-950/30 hover:bg-teal-100 dark:hover:bg-teal-900/50 disabled:opacity-45 disabled:cursor-not-allowed text-teal-700 dark:text-teal-300 font-bold text-xs cursor-pointer transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Lokasi</span>
          </button>

          <button
            type="submit"
            disabled={!canFormEdit || isSubmitting || getFilledSlots().length === 0}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-2xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-extrabold text-xs transition-all shadow-md cursor-pointer hover:shadow-lg hover:-translate-y-0.5"
          >
            {isSubmitting ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Menyimpan...</span>
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                <span>Simpan</span>
              </>
            )}
          </button>
        </div>
      </form>

      {/* TABEL RIWAYAT TRANSAKSI REALISASI SULAM */}
      <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
        <div className="border-b border-slate-100 dark:border-slate-800 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-extrabold text-slate-800 dark:text-slate-100 flex items-center gap-2">
              <CheckSquare className="w-4 h-4 text-teal-600" />
              <span>Riwayat Transaksi Form Realisasi Sulam</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Daftar seluruh input transaksi penanaman bibit sulam yang telah tersimpan.
            </p>
          </div>
          <a
            href="/api/sulam/form-realisasi/export"
            download
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold shadow-xs transition-all cursor-pointer self-start sm:self-auto shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Excel</span>
          </a>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-center">
              <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 font-extrabold border-b border-slate-200 dark:border-slate-700">
                <tr>
                  <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap w-12">No</th>
                  <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">Lokasi</th>
                  <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">Wilayah</th>
                  <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">Tanggal</th>
                  <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">Jenis Bibit Drop</th>
                  <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">Jumlah TK</th>
                  <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">Jumlah Bibit (Btg)</th>
                  <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">Estimasi Rit</th>
                  <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">Nama Penginput</th>
                  {canShowActionCol && <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap w-36">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {isHistoryLoading ? (
                  <tr>
                    <td colSpan={canShowActionCol ? 10 : 9} className="py-8 text-center text-slate-400">
                      <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-teal-600" />
                      <span>Memuat riwayat transaksi realisasi...</span>
                    </td>
                  </tr>
                ) : realHistory.length === 0 ? (
                  <tr>
                    <td colSpan={canShowActionCol ? 10 : 9} className="py-8 text-center text-slate-400">
                      Belum ada riwayat realisasi sulam yang tersimpan.
                    </td>
                  </tr>
                ) : (
                  realHistory.map((item, idx) => (
                    <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                      <td className="py-2.5 px-3 text-center align-middle whitespace-nowrap font-mono text-slate-400">
                        {(historyPage - 1) * HISTORY_PAGE_SIZE + idx + 1}
                      </td>
                      <td className="py-2.5 px-3 text-center align-middle whitespace-nowrap font-bold text-slate-800 dark:text-slate-100">{item.lokasi}</td>
                      <td className="py-2.5 px-3 text-center align-middle whitespace-nowrap font-mono text-slate-600 dark:text-slate-300">{item.wilayah || '-'}</td>
                      <td className="py-2.5 px-3 text-center align-middle whitespace-nowrap font-mono text-slate-500">
                        {formatOrderDateDDMMYYYY(item.tanggal)}
                      </td>
                      <td className="py-2.5 px-3 text-center align-middle whitespace-nowrap font-semibold text-teal-700 dark:text-teal-300">
                        {item.jenisBibitDrop || '-'}
                      </td>
                      <td className="py-2.5 px-3 text-center align-middle whitespace-nowrap font-mono font-semibold text-slate-700 dark:text-slate-300">
                        {item.jumlahTk ? `${item.jumlahTk} Org` : '-'}
                      </td>
                      <td className="py-2.5 px-3 text-center align-middle whitespace-nowrap font-mono font-extrabold text-teal-600 dark:text-teal-400 bg-teal-50/40 dark:bg-teal-950/20">
                        {item.jumlahBibit ? Number(item.jumlahBibit).toLocaleString('id-ID') : 0}
                      </td>
                      <td className="py-2.5 px-3 text-center align-middle whitespace-nowrap font-mono font-bold text-slate-600 dark:text-slate-400">
                        ~{Math.max(1, Math.ceil(Number(item.jumlahBibit || 0) / 2000))} Rit
                      </td>
                      <td className="py-2.5 px-3 text-center align-middle whitespace-nowrap font-semibold text-slate-600 dark:text-slate-300">
                        {item.namaPenginput || '-'}
                      </td>
                      {canShowActionCol && (
                        <td className="py-2.5 px-3 text-center align-middle whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {canEditReal && (
                              <button
                                type="button"
                                onClick={() => openEditModal(item)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/60 text-amber-700 dark:text-amber-300 font-bold text-[11px] transition-colors cursor-pointer"
                              >
                                <Pencil className="w-3 h-3" />
                                <span>Edit</span>
                              </button>
                            )}
                            {canDeleteReal && (
                              <button
                                type="button"
                                onClick={() => setDeletingItem(item)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 font-bold text-[11px] transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Hapus</span>
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <SulamPaginationFooter
            page={historyPage}
            totalPages={historyTotalPages}
            loading={isHistoryLoading}
            onPageChange={(nextPage) => {
              historyPageRef.current = nextPage;
              setHistoryPage(nextPage);
            }}
          />
        </div>
      </div>

      {/* MODAL EDIT REALISASI SULAM */}
      {editingItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in"
          onClick={() => !isEditSaving && setEditingItem(null)}
        >
          <div
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl max-w-md w-full p-5 space-y-4 animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Pencil className="w-4 h-4 text-amber-600" />
                <span>Edit Form Realisasi Sulam</span>
              </h3>
              <button
                type="button"
                disabled={isEditSaving}
                onClick={() => setEditingItem(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Lokasi *</label>
                  <SulamSelectDropdown
                    value={editLokasi}
                    options={Array.from(
                      new Set([
                        ...(editLokasi ? [editLokasi] : []),
                        ...lokasiList.map((l) => l.lokasi),
                      ])
                    )}
                    onChange={handleEditLokasiChange}
                    placeholder="Pilih Lokasi"
                    searchable
                    searchPlaceholder="Cari lokasi..."
                    accent="teal"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Wilayah</label>
                  <input
                    type="text"
                    value={editWilayah}
                    readOnly
                    className="w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 font-semibold text-slate-600 dark:text-slate-300 cursor-not-allowed"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Tanggal Realisasi *</label>
                  <input
                    type="date"
                    value={editTanggal}
                    onChange={(e) => setEditTanggal(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold text-slate-900 dark:text-slate-100"
                    required
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Nama Penginput</label>
                  <input
                    type="text"
                    value={editNamaPenginput}
                    readOnly
                    disabled
                    className="w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 font-semibold text-slate-500 dark:text-slate-400 cursor-not-allowed"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Jenis Bibit Drop *</label>
                <SulamSelectDropdown
                  value={editJenisDrop}
                  options={SPEK_BIBIT_STANDARD_OPTIONS}
                  onChange={setEditJenisDrop}
                  placeholder="Pilih Jenis Bibit Drop"
                  accent="teal"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Jumlah TK (Orang) *</label>
                  <input
                    type="number"
                    min="1"
                    value={editJumlahTk}
                    onChange={(e) =>
                      setEditJumlahTk(e.target.value === '' ? '' : Math.max(0, parseInt(e.target.value, 10) || 0))
                    }
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-slate-900 dark:text-slate-100 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Jumlah Bibit (Batang) *</label>
                  <input
                    type="number"
                    min="1"
                    value={editJumlahBibit}
                    onChange={(e) =>
                      setEditJumlahBibit(e.target.value === '' ? '' : Math.max(0, parseInt(e.target.value, 10) || 0))
                    }
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-slate-900 dark:text-slate-100 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    required
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  disabled={isEditSaving}
                  onClick={() => setEditingItem(null)}
                  className="px-3.5 py-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isEditSaving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white font-bold cursor-pointer"
                >
                  {isEditSaving && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>{isEditSaving ? 'Menyimpan...' : 'Simpan Perubahan'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <DeleteConfirmationModal
        isOpen={Boolean(deletingItem)}
        onClose={() => !isDeletingItem && setDeletingItem(null)}
        onConfirm={handleConfirmDelete}
        title="Hapus Data Realisasi Sulam"
        itemLabel={
          deletingItem
            ? `${deletingItem.lokasi} (${Number(deletingItem.jumlahBibit || 0).toLocaleString('id-ID')} btg)`
            : undefined
        }
        isDeleting={isDeletingItem}
      />
    </div>
  );
}
