'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  Truck,
  Send,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Search,
  MapPin,
  Layers,
  XCircle,
  Pencil,
  Trash2,
  X,
  Plus,
  Download,
} from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import DeleteConfirmationModal from '@/components/DeleteConfirmationModal';
import SulamSelectDropdown from '@/components/sulam/SulamSelectDropdown';
import SulamPaginationFooter from '@/components/sulam/SulamPaginationFooter';
import {
  buildOrderedSpekDropdownOptions,
  buildSpekCapMap,
  computeConvertedDropRit,
  findSpekCapacity,
  formatOrderDateDDMMYYYY,
  formatShortSulamIndoDate,
  SPEK_BIBIT_STANDARD_OPTIONS,
} from '@/lib/sulamClassOptions';

interface MasterLokasiItem {
  lokasi: string;
  wilayah: string | null;
  status?: string | null;
  bibitOrdered?: string | null;
  dropReal?: number;
  permintaanRit?: number;
  lastOrderDate?: string | null;
  lastOrderRit?: number | null;
  orderedSpeks?: string[];
}

interface DropSlotState {
  id: string;
  lokasi: string;
  lokasiSearch: string;
  wilayah: string;
  tanggal: string;
  jenisBibitOrder: string;
  ritCD: string;
  ritFuso: string;
  lastOrderDate?: string | null;
  lastOrderRit?: number | null;
  orderedSpeks: string[];
  spekSummaries: Record<string, { latestOrderId: number | null; orderedRit: number }>;
  calMonth: number;
  calYear: number;
}

function createEmptyDropSlot(): DropSlotState {
  const now = new Date();
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    lokasi: '',
    lokasiSearch: '',
    wilayah: '',
    tanggal: '',
    jenisBibitOrder: '',
    ritCD: '',
    ritFuso: '',
    lastOrderDate: null,
    lastOrderRit: null,
    orderedSpeks: [],
    spekSummaries: {},
    calMonth: now.getMonth(),
    calYear: now.getFullYear(),
  };
}

function sanitizeDecimalInput(raw: string): string {
  const replaced = raw.replace(/,/g, '.').replace(/[^\d.]/g, '');
  const parts = replaced.split('.');
  if (parts.length <= 1) return replaced;
  return `${parts[0]}.${parts.slice(1).join('')}`;
}

function parsePositiveDecimal(raw: string | number | ''): number {
  const cleaned = String(raw ?? '').replace(/,/g, '.').trim();
  const num = parseFloat(cleaned);
  return Number.isFinite(num) && num > 0 ? num : 0;
}

const MONTH_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

export default function FormDropSulamView() {
  const { user, canEditMenuAccess, isMenuViewOnlyAccess } = useAuth();
  const canEditDropForm = canEditMenuAccess('sulam', 'form_drop_sulam');
  const isDropViewOnly = isMenuViewOnlyAccess('sulam', 'form_drop_sulam');
  const userRole = String(user?.role || '').trim().toLowerCase();
  const userWilayah = user?.wilayah ? String(user.wilayah).trim().toUpperCase() : '';
  const isSuperOrAdmin = userRole === 'super_admin' || userRole === 'admin';
  const canFormEdit = userRole === 'super_admin' || (canEditDropForm && !isDropViewOnly);
  const canEditDrop = userRole === 'super_admin' || (userRole === 'admin' && canFormEdit);
  const canDeleteDrop = canEditDrop;
  const canShowActionCol = canEditDrop || canDeleteDrop;
  const lockedWilayah = !isSuperOrAdmin && userWilayah && userWilayah !== 'ALL' ? userWilayah : '';

  const [lokasiList, setLokasiList] = useState<MasterLokasiItem[]>([]);
  const [spekCapList, setSpekCapList] = useState<Array<{ spekBBSulamBtg: string; cd: number; fuso: number }>>([]);
  const [slots, setSlots] = useState<DropSlotState[]>(() => [
    createEmptyDropSlot(),
    createEmptyDropSlot(),
    createEmptyDropSlot(),
  ]);
  const [openLokasiSlotId, setOpenLokasiSlotId] = useState<string | null>(null);
  const [openCalendarSlotId, setOpenCalendarSlotId] = useState<string | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formMessage, setFormMessage] = useState<{ type: 'success' | 'error' | 'warning'; text: string } | null>(null);
  const [dropHistory, setDropHistory] = useState<any[]>([]);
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
  const [editJenisOrder, setEditJenisOrder] = useState('');
  const [editRitCD, setEditRitCD] = useState<string>('');
  const [editRitFuso, setEditRitFuso] = useState<string>('');
  const [isEditSaving, setIsEditSaving] = useState(false);
  const [deletingItem, setDeletingItem] = useState<any | null>(null);
  const [isDeletingItem, setIsDeletingItem] = useState(false);

  const spekCapMap = React.useMemo(() => buildSpekCapMap(spekCapList), [spekCapList]);

  async function fetchLokasiOptions() {
    try {
      const res = await fetch('/api/sulam/lookup-lokasi');
      const json = await res.json();
      if (json.success && Array.isArray(json.lokasiList)) {
        setLokasiList(json.lokasiList);
      }
      if (json.success && Array.isArray(json.spekBibitList)) {
        setSpekCapList(json.spekBibitList);
      }
    } catch (e) {
      console.error('Error fetching lokasi options:', e);
    }
  }

  useEffect(() => {
    historyPageRef.current = historyPage;
    fetchDropHistory(historyPage);
  }, [lockedWilayah, historyPage]);

  useEffect(() => {
    fetchLokasiOptions();
    const handleSync = () => {
      fetchLokasiOptions();
      fetchDropHistory(historyPageRef.current);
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

  async function fetchDropHistory(targetPage = historyPageRef.current) {
    const reqId = ++historyReqIdRef.current;
    const safeTargetPage = Math.max(1, targetPage);
    setIsHistoryLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(safeTargetPage),
        limit: String(HISTORY_PAGE_SIZE),
      });
      if (lockedWilayah) params.set('wilayah', lockedWilayah);
      const res = await fetch(`/api/sulam/form-drop?${params.toString()}`);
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
        setDropHistory(list);
      }
    } catch (e) {
      if (reqId === historyReqIdRef.current) {
        console.error('Error fetching drop history:', e);
      }
    } finally {
      if (reqId === historyReqIdRef.current) {
        setIsHistoryLoading(false);
      }
    }
  }

  const updateSlot = (slotId: string, patch: Partial<DropSlotState>) => {
    setSlots((prev) => prev.map((s) => (s.id === slotId ? { ...s, ...patch } : s)));
    setFormMessage((prev) => (prev?.type === 'error' ? null : prev));
  };

  async function handleSelectLokasi(slotId: string, lok: string, wil: string | null) {
    const meta = lokasiList.find((m) => m.lokasi.trim().toUpperCase() === lok.trim().toUpperCase());
    updateSlot(slotId, {
      lokasi: lok,
      lokasiSearch: lok,
      wilayah: wil || meta?.wilayah || '',
      lastOrderDate: meta?.lastOrderDate || null,
      lastOrderRit: meta?.lastOrderRit ?? null,
      orderedSpeks: meta?.orderedSpeks || [],
      spekSummaries: {},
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
        updateSlot(slotId, {
          wilayah: d.wilayah || wil || meta?.wilayah || '',
          lastOrderDate: d.lastOrderDate || meta?.lastOrderDate || null,
          lastOrderRit: d.lastOrderRit ?? meta?.lastOrderRit ?? null,
          orderedSpeks: nextOrderedSpeks,
          spekSummaries: d.spekSummaries || {},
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

  const getFilledSlots = () =>
    slots.filter(
      (s) =>
        s.lokasi.trim() !== '' ||
        s.lokasiSearch.trim() !== '' ||
        s.tanggal.trim() !== '' ||
        s.ritCD !== '' ||
        s.ritFuso !== '' ||
        s.jenisBibitOrder.trim() !== ''
    );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canFormEdit) {
      setFormMessage({ type: 'error', text: 'Mode View Only: Anda tidak memiliki izin menyimpan Form Drop Sulam.' });
      return;
    }

    const filled = getFilledSlots();
    if (filled.length === 0) {
      setFormMessage({ type: 'error', text: 'Isi minimal 1 lokasi drop terlebih dahulu!' });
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
        slotErrors.push(`Kotak Drop #${i + 1}: Lokasi wajib dipilih dari daftar dropdown.`);
        continue;
      }
      if (!scopedList.some((item) => item.lokasi.trim().toUpperCase() === cleanLok)) {
        slotErrors.push(`Lokasi ${cleanLok}: Hanya dapat memilih lokasi yang tersedia pada daftar dropdown.`);
        continue;
      }
      const missingFields: string[] = [];
      if (!s.tanggal) missingFields.push('Tanggal Drop');
      if (!s.jenisBibitOrder.trim()) missingFields.push('Jenis Bibit Order');
      const nCD = parsePositiveDecimal(s.ritCD);
      const nFuso = parsePositiveDecimal(s.ritFuso);
      if (nCD <= 0 && nFuso <= 0) missingFields.push('Rit CD atau Rit Fuso (> 0)');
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
          (k) => k.toLowerCase() === s.jenisBibitOrder.trim().toLowerCase()
        );
        return {
          lokasi: s.lokasi.trim().toUpperCase(),
          wilayah: s.wilayah.trim().toUpperCase(),
          tanggal: s.tanggal,
          cd: parsePositiveDecimal(s.ritCD),
          fuso: parsePositiveDecimal(s.ritFuso),
          jenisBibitOrder: s.jenisBibitOrder.trim(),
          orderId: matchedSpecKey ? s.spekSummaries[matchedSpecKey]?.latestOrderId : null,
        };
      });

      const res = await fetch('/api/sulam/form-drop', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || 'Gagal menyimpan transaksi drop.');
      }

      setFormMessage({
        type: 'success',
        text: json.message || 'Transaksi drop sulam berhasil disimpan dan mengupdate tabel ListSulam!',
      });

      setSlots([createEmptyDropSlot(), createEmptyDropSlot(), createEmptyDropSlot()]);
      historyPageRef.current = 1;
      if (historyPage !== 1) {
        setHistoryPage(1);
      } else {
        fetchDropHistory(1);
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
    setEditJenisOrder(item.jenisBibitOrder || '');
    setEditRitCD(item.cd !== null && item.cd !== undefined ? String(item.cd) : '0');
    setEditRitFuso(item.fuso !== null && item.fuso !== undefined ? String(item.fuso) : '0');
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
    if (!editJenisOrder.trim()) {
      alert('Jenis Bibit Order wajib dipilih!');
      return;
    }
    const nCD = parsePositiveDecimal(editRitCD);
    const nFuso = parsePositiveDecimal(editRitFuso);
    if (nCD <= 0 && nFuso <= 0) {
      alert('Minimal salah satu jenis rit (CD atau Fuso) harus lebih dari 0!');
      return;
    }

    try {
      setIsEditSaving(true);
      const res = await fetch('/api/sulam/form-drop', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editingItem.id,
          lokasi: editLokasi,
          wilayah: editWilayah,
          tanggal: editTanggal,
          cd: nCD,
          fuso: nFuso,
          jenisBibitOrder: editJenisOrder.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        alert(json.message || 'Gagal menyimpan perubahan Form Drop Sulam.');
        return;
      }
      setFormMessage({ type: 'success', text: json.message || 'Data Form Drop Sulam berhasil diperbarui.' });
      setEditingItem(null);
      fetchDropHistory(historyPageRef.current);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('sulam_updated'));
        window.dispatchEvent(new CustomEvent('master_data_updated'));
      }
    } catch {
      alert('Terjadi kesalahan koneksi saat memperbarui data drop.');
    } finally {
      setIsEditSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deletingItem) return;
    try {
      setIsDeletingItem(true);
      const res = await fetch(`/api/sulam/form-drop?id=${deletingItem.id}`, {
        method: 'DELETE',
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        alert(json.message || 'Gagal menghapus data Form Drop Sulam.');
        return;
      }
      setFormMessage({ type: 'success', text: json.message || 'Data Form Drop Sulam berhasil dihapus.' });
      setDeletingItem(null);
      fetchDropHistory(historyPageRef.current);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('sulam_updated'));
        window.dispatchEvent(new CustomEvent('master_data_updated'));
      }
    } catch {
      alert('Terjadi kesalahan koneksi saat menghapus data drop.');
    } finally {
      setIsDeletingItem(false);
    }
  }

  return (
    <div className="space-y-4 sm:space-y-6 w-full pb-12">
      {/* HEADER SECTION */}
      <div className="p-6 rounded-3xl bg-linear-to-r from-emerald-600 to-teal-700 text-white shadow-lg relative overflow-hidden">
        <div className="absolute right-0 top-0 translate-x-12 -translate-y-8 w-64 h-64 bg-white/10 rounded-full blur-2xl pointer-events-none" />
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 relative z-10">
          <div>
            <h1 className="text-2xl font-black tracking-tight">Form Drop Sulam</h1>
            <p className="text-xs text-white/80 mt-1 max-w-xl">
              Pencatatan kedatangan (drop) bibit sulam ke lokasi lahan per jenis bibit order dengan konversi kapasitas Fuso otomatis.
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
              : formMessage.type === 'warning'
              ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-500/40 text-amber-800 dark:text-amber-300'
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
          <Layers className="w-4 h-4 text-emerald-600" />
          <span>Input Data Drop Bibit Sulam</span>
        </h2>

        {isDropViewOnly && (
          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300/70 dark:border-amber-800/60 text-amber-800 dark:text-amber-300 text-xs font-semibold">
            Mode View Only — Anda hanya dapat melihat riwayat drop bibit sulam dan tidak dapat menginput atau mengubah data.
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

            const jenisOrderOpts = buildOrderedSpekDropdownOptions(slot.orderedSpeks);

            // Live Fuso -> CD calculation preview
            const cap = findSpekCapacity(spekCapMap, slot.jenisBibitOrder);
            const nCD = parsePositiveDecimal(slot.ritCD);
            const nFuso = parsePositiveDecimal(slot.ritFuso);
            const convertedRitTotal = computeConvertedDropRit(nCD, nFuso, cap.cd, cap.fuso);

            return (
              <div
                key={slot.id}
                className="p-4 rounded-2xl bg-slate-50/70 dark:bg-slate-800/35 border border-slate-200/90 dark:border-slate-700/80 space-y-4"
              >
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200/70 dark:border-slate-700/70">
                  <span className="text-[11px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                    Lokasi Drop #{slotIdx + 1}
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

                {/* Row 1: Lokasi, Wilayah, Tanggal Drop */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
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
                              lastOrderDate: null,
                              lastOrderRit: null,
                              orderedSpeks: [],
                              spekSummaries: {},
                            });
                          }
                          setOpenLokasiSlotId(slot.id);
                        }}
                        onFocus={() => {
                          updateSlot(slot.id, { lokasiSearch: slot.lokasi || '' });
                          setOpenLokasiSlotId(slot.id);
                        }}
                        placeholder="Pilih Lokasi"
                        className="w-full pl-3.5 pr-9 py-2.5 rounded-xl bg-white dark:bg-slate-800 border-2 border-slate-300 dark:border-slate-600 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:border-emerald-600 focus:outline-none"
                      />
                      {(slot.lokasi || slot.lokasiSearch) ? (
                        <button
                          type="button"
                          onClick={() => {
                            updateSlot(slot.id, {
                              lokasi: '',
                              lokasiSearch: '',
                              wilayah: '',
                              lastOrderDate: null,
                              lastOrderRit: null,
                              orderedSpeks: [],
                              spekSummaries: {},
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
                              <span className="font-bold text-emerald-600">{item.lokasi}</span>
                              <div className="flex items-center gap-1 flex-wrap justify-end">
                                {(item.lastOrderDate || (item.lastOrderRit ?? 0) > 0) && (
                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 font-bold">
                                    Order: {formatShortSulamIndoDate(item.lastOrderDate)} • {item.lastOrderRit ?? 0} Rit
                                  </span>
                                )}
                                {item.wilayah && (
                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 font-semibold">
                                    {item.wilayah}
                                  </span>
                                )}
                              </div>
                            </button>
                          ))
                        )}
                      </div>
                    )}

                    {slot.lokasi && (slot.lastOrderDate || (slot.lastOrderRit ?? 0) > 0) && (
                      <div className="mt-1.5">
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300">
                          <Clock className="w-3 h-3 shrink-0" />
                          Order terakhir: {formatShortSulamIndoDate(slot.lastOrderDate)} • {slot.lastOrderRit ?? 0} Rit
                        </span>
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

                  {/* 3. Tanggal Drop */}
                  <div className="relative datepicker-dropdown-container">
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-slate-500" />
                      <span>
                        Tanggal Drop <b className="text-rose-500">*</b>
                      </span>
                    </label>
                    <div
                      onClick={() => setOpenCalendarSlotId(isCalOpen ? null : slot.id)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-800 border-2 border-slate-300 dark:border-slate-600 text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center justify-between cursor-pointer shadow-2xs hover:border-emerald-600 transition-colors"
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
                            className="text-emerald-600 hover:text-emerald-700 dark:text-emerald-400 cursor-pointer"
                          >
                            Hari ini
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Row 2: Jenis Bibit Order (dengan badge Ada Order di atas) */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5 flex items-center justify-between gap-2 flex-wrap">
                    <span>
                      Jenis Bibit Order <span className="text-rose-500">*</span>
                    </span>
                    {slot.orderedSpeks.length > 0 && (
                      <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold">
                        Ada order: {slot.orderedSpeks.join(', ')}
                      </span>
                    )}
                  </label>
                  <SulamSelectDropdown
                    value={slot.jenisBibitOrder}
                    options={jenisOrderOpts}
                    onChange={(val) => updateSlot(slot.id, { jenisBibitOrder: val })}
                    placeholder="Pilih Jenis Bibit Order"
                    triggerClassName="py-2.5 bg-white dark:bg-slate-800 border-2 border-slate-300 dark:border-slate-600 shadow-2xs"
                  />
                </div>

                {/* Row 3: Rit CD & Rit Fuso (di bawah Kelas Bibit) */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2 flex items-center justify-between flex-wrap gap-1.5">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-emerald-600" />
                      <span>
                        Jenis Rit <b className="text-rose-500">*</b>
                      </span>
                    </span>
                    {nFuso > 0 && (
                      <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-lg bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300">
                        Konversi ({cap.fuso.toLocaleString('id-ID')} / {cap.cd.toLocaleString('id-ID')} × {nFuso} Fuso) → Total:{' '}
                        <b>{convertedRitTotal} Rit CD</b>
                      </span>
                    )}
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 w-full">
                    <div className="p-2.5 rounded-xl bg-emerald-500/5 dark:bg-emerald-500/10 border-2 border-emerald-500/40 dark:border-emerald-500/60 focus-within:border-emerald-500 transition-all text-center shadow-2xs">
                      <span className="text-[11px] font-extrabold text-emerald-800 dark:text-emerald-300 block mb-1">
                        Rit CD
                      </span>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={slot.ritCD}
                        onChange={(e) =>
                          updateSlot(slot.id, {
                            ritCD: sanitizeDecimalInput(e.target.value),
                          })
                        }
                        placeholder="0"
                        className="w-full text-center text-base sm:text-lg font-mono font-black text-slate-900 dark:text-white bg-transparent focus:outline-none py-1"
                      />
                      <span className="text-[10px] text-slate-400 block text-center mt-0.5 font-semibold">Rit</span>
                    </div>

                    <div className="p-2.5 rounded-xl bg-blue-500/5 dark:bg-blue-500/10 border-2 border-blue-500/40 dark:border-blue-500/60 focus-within:border-blue-500 transition-all text-center shadow-2xs">
                      <span className="text-[11px] font-extrabold text-blue-800 dark:text-blue-300 block mb-1">
                        Rit Fuso
                      </span>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={slot.ritFuso}
                        onChange={(e) =>
                          updateSlot(slot.id, {
                            ritFuso: sanitizeDecimalInput(e.target.value),
                          })
                        }
                        placeholder="0"
                        className="w-full text-center text-base sm:text-lg font-mono font-black text-slate-900 dark:text-white bg-transparent focus:outline-none py-1"
                      />
                      <span className="text-[10px] text-slate-400 block text-center mt-0.5 font-semibold">Rit</span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer Buttons: Tambah Lokasi (Kiri) & Simpan (Kanan) */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <button
            type="button"
            disabled={!canFormEdit}
            onClick={() => setSlots((prev) => [...prev, createEmptyDropSlot()])}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-dashed border-emerald-400 dark:border-emerald-700 bg-emerald-50/60 dark:bg-emerald-950/30 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 disabled:opacity-45 disabled:cursor-not-allowed text-emerald-700 dark:text-emerald-300 font-bold text-xs cursor-pointer transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Lokasi</span>
          </button>

          <button
            type="submit"
            disabled={!canFormEdit || isSubmitting || getFilledSlots().length === 0}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-extrabold text-xs transition-all shadow-md cursor-pointer hover:shadow-lg hover:-translate-y-0.5"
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

      {/* TABEL RIWAYAT TRANSAKSI FORM DROP SULAM */}
      <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
        <div className="border-b border-slate-100 dark:border-slate-800 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-extrabold text-slate-800 dark:text-slate-100 flex items-center gap-2">
              <Truck className="w-4 h-4 text-emerald-600" />
              <span>Riwayat Transaksi Form Drop Sulam</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Daftar seluruh input transaksi kedatangan bibit sulam yang telah tersimpan.
            </p>
          </div>
          <a
            href="/api/sulam/form-drop/export"
            download
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-all cursor-pointer self-start sm:self-auto shrink-0"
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
                  <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">Jenis Bibit Order</th>
                  <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">CD (Rit)</th>
                  <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">Fuso (Rit)</th>
                  <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">Total (Rit CD)</th>
                  <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">Nama Penginput</th>
                  {canShowActionCol && <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap w-36">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {isHistoryLoading ? (
                  <tr>
                    <td colSpan={canShowActionCol ? 10 : 9} className="py-8 text-center text-slate-400">
                      <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-emerald-600" />
                      <span>Memuat riwayat transaksi drop...</span>
                    </td>
                  </tr>
                ) : dropHistory.length === 0 ? (
                  <tr>
                    <td colSpan={canShowActionCol ? 10 : 9} className="py-8 text-center text-slate-400">
                      Belum ada riwayat drop sulam yang tersimpan.
                    </td>
                  </tr>
                ) : (
                  dropHistory.map((item, idx) => {
                    const cap = findSpekCapacity(spekCapMap, item.jenisBibitOrder || item.kelasBibit);
                    const totalConverted = computeConvertedDropRit(
                      Number(item.cd || 0),
                      Number(item.fuso || 0),
                      cap.cd,
                      cap.fuso
                    );
                    return (
                      <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                        <td className="py-2.5 px-3 text-center align-middle whitespace-nowrap font-mono text-slate-400">
                          {(historyPage - 1) * HISTORY_PAGE_SIZE + idx + 1}
                        </td>
                        <td className="py-2.5 px-3 text-center align-middle whitespace-nowrap font-bold text-slate-800 dark:text-slate-100">{item.lokasi}</td>
                        <td className="py-2.5 px-3 text-center align-middle whitespace-nowrap font-mono text-slate-600 dark:text-slate-300">{item.wilayah || '-'}</td>
                        <td className="py-2.5 px-3 text-center align-middle whitespace-nowrap font-mono text-slate-500">
                          {formatOrderDateDDMMYYYY(item.tanggal)}
                        </td>
                        <td className="py-2.5 px-3 text-center align-middle whitespace-nowrap font-semibold text-emerald-700 dark:text-emerald-300">
                          {item.jenisBibitOrder || '-'}
                        </td>
                        <td className="py-2.5 px-3 text-center align-middle whitespace-nowrap font-mono font-bold text-emerald-600">{item.cd}</td>
                        <td className="py-2.5 px-3 text-center align-middle whitespace-nowrap font-mono font-bold text-blue-600">{item.fuso}</td>
                        <td className="py-2.5 px-3 text-center align-middle whitespace-nowrap font-mono font-extrabold text-slate-900 dark:text-slate-100 bg-emerald-50/40 dark:bg-emerald-950/20">
                          {totalConverted}
                        </td>
                        <td className="py-2.5 px-3 text-center align-middle whitespace-nowrap font-semibold text-slate-600 dark:text-slate-300">
                          {item.namaPenginput || '-'}
                        </td>
                        {canShowActionCol && (
                          <td className="py-2.5 px-3 text-center align-middle whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {canEditDrop && (
                                <button
                                  type="button"
                                  onClick={() => openEditModal(item)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/60 text-amber-700 dark:text-amber-300 font-bold text-[11px] transition-colors cursor-pointer"
                                >
                                  <Pencil className="w-3 h-3" />
                                  <span>Edit</span>
                                </button>
                              )}
                              {canDeleteDrop && (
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
                    );
                  })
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

      {/* MODAL EDIT DROP SULAM */}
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
                <span>Edit Form Drop Sulam</span>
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
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Tanggal Drop *</label>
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
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Jenis Bibit Order *</label>
                <SulamSelectDropdown
                  value={editJenisOrder}
                  options={SPEK_BIBIT_STANDARD_OPTIONS}
                  onChange={setEditJenisOrder}
                  placeholder="Pilih Jenis Bibit Order"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Rit CD</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={editRitCD}
                    onChange={(e) => setEditRitCD(sanitizeDecimalInput(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Rit Fuso</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={editRitFuso}
                    onChange={(e) => setEditRitFuso(sanitizeDecimalInput(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-slate-900 dark:text-slate-100"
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
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold cursor-pointer"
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
        title="Hapus Data Drop Sulam"
        itemLabel={
          deletingItem
            ? `${deletingItem.lokasi} (${Number(deletingItem.cd || 0) + Number(deletingItem.fuso || 0)} Rit)`
            : undefined
        }
        isDeleting={isDeletingItem}
      />
    </div>
  );
}
