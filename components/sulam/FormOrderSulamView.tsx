'use client';

import React, { useState, useEffect } from 'react';
import {
  FileText,
  Send,
  CheckCircle2,
  Clock,
  CheckSquare,
  RefreshCw,
  AlertCircle,
  Sparkles,
  User,
  ShieldCheck,
  Layers,
  Info,
  ChevronDown,
  Printer,
  X,
  XCircle,
  Pencil,
  Trash2,
  Plus,
  RotateCcw,
} from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import DeleteConfirmationModal from '@/components/DeleteConfirmationModal';
import SulamSelectDropdown from '@/components/sulam/SulamSelectDropdown';
import SulamPrintFormModal, { GeneratedFormDoc } from '@/components/sulam/SulamPrintFormModal';
import { ALASAN_SULAM_OPTIONS, SPEK_BIBIT_STANDARD_OPTIONS } from '@/lib/sulamClassOptions';

interface LokasiLookupOption {
  lokasi: string;
  wilayah: string | null;
  lastOrderDate?: string | null;
  lastOrderRit?: number | null;
}

interface OrderSlotState {
  id: string;
  lokasi: string;
  lokasiSearch: string;
  wilayah: string;
  usiaDisplay: string;
  usiaVal: number | null;
  kelasBibit: string;
  ritCD: number | '';
  keterangan: string; // Alasan Sulam -> maps ke keteranganMati
  lastOrderDate?: string | null;
  lastOrderRit?: number | null;
}

function createEmptyOrderSlot(): OrderSlotState {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    lokasi: '',
    lokasiSearch: '',
    wilayah: '',
    usiaDisplay: '',
    usiaVal: null,
    kelasBibit: '',
    ritCD: '',
    keterangan: '',
    lastOrderDate: null,
    lastOrderRit: null,
  };
}

function formatShortIndoDate(iso?: string | null) {
  if (!iso) return '-';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export default function FormOrderSulamView() {
  const {
    user,
    isAdmin,
    isUserPlanting,
    canEditMenuAccess,
    isMenuViewOnlyAccess,
    getPortalPermissions,
    roleDisplayName,
  } = useAuth();
  const canEditOrderForm = canEditMenuAccess('sulam', 'form_order_sulam');
  const isOrderViewOnly = isMenuViewOnlyAccess('sulam', 'form_order_sulam');
  const sulamPerms = getPortalPermissions('sulam');
  const canEditTicket = !isOrderViewOnly && canEditOrderForm && sulamPerms.canEditTransactions;
  const canDeleteTicket = !isOrderViewOnly && canEditOrderForm && sulamPerms.canDeleteTransactions;

  // Multi-lokasi form states (default 3 kotak sesuai Gorong-Gorong + Tambah Lokasi)
  const [lokasiList, setLokasiList] = useState<LokasiLookupOption[]>([]);
  const [slots, setSlots] = useState<OrderSlotState[]>(() => [
    createEmptyOrderSlot(),
    createEmptyOrderSlot(),
    createEmptyOrderSlot(),
  ]);
  const [openLokasiSlotId, setOpenLokasiSlotId] = useState<string | null>(null);
  const [loadingSlotId, setLoadingSlotId] = useState<string | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formMessage, setFormMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Tickets list & workflow states
  const [tickets, setTickets] = useState<any[]>([]);
  const [ticketLoading, setTicketLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('ALL');

  // Physical Form Order Generator Modal State
  const [isPreviewModalOpen, setIsPreviewModalOpen] = useState(false);
  const [activeFormDoc, setActiveFormDoc] = useState<GeneratedFormDoc | null>(null);

  // Edit & Delete ticket modal states
  const [editingTicket, setEditingTicket] = useState<any | null>(null);
  const [editForm, setEditForm] = useState({
    lokasi: '',
    wilayah: '',
    usiaVal: null as number | null,
    usiaDisplay: '',
    kelasBibit: SPEK_BIBIT_STANDARD_OPTIONS[0],
    ritCD: 0 as number | '',
    keterangan: ALASAN_SULAM_OPTIONS[0],
  });
  const [isEditSaving, setIsEditSaving] = useState(false);
  const [deletingTicket, setDeletingTicket] = useState<any | null>(null);
  const [isDeletingTicket, setIsDeletingTicket] = useState(false);

  const getIndonesianDateString = (dateObj = new Date()) => {
    const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    return `${days[dateObj.getDay()]}, ${dateObj.getDate()} ${months[dateObj.getMonth()]} ${dateObj.getFullYear()}`;
  };

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('.lokasi-dropdown-container')) {
        setOpenLokasiSlotId(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    async function loadLokasiOptions() {
      try {
        const res = await fetch('/api/sulam/lookup-lokasi');
        const json = await res.json();
        if (json.success && json.lokasiList) {
          setLokasiList(json.lokasiList);
        }
      } catch (err) {
        console.error('Error loading locations for form:', err);
      }
    }
    loadLokasiOptions();

    const handleSync = () => {
      loadLokasiOptions();
      fetchTickets();
    };
    window.addEventListener('sulam_updated', handleSync);
    window.addEventListener('master_data_updated', handleSync);
    return () => {
      window.removeEventListener('sulam_updated', handleSync);
      window.removeEventListener('master_data_updated', handleSync);
    };
  }, []);

  const fetchTickets = async () => {
    try {
      setTicketLoading(true);
      const params = new URLSearchParams();
      if (statusFilter && statusFilter !== 'ALL') params.set('status', statusFilter);

      const res = await fetch(`/api/sulam/form-order?${params.toString()}`);
      const json = await res.json();
      if (json.success) {
        setTickets(json.data || []);
      }
    } catch (err) {
      console.error('Error fetching tickets:', err);
    } finally {
      setTicketLoading(false);
    }
  };

  useEffect(() => {
    fetchTickets();
  }, [statusFilter]);

  const updateSlot = (slotId: string, patch: Partial<OrderSlotState>) => {
    setSlots((prev) => prev.map((s) => (s.id === slotId ? { ...s, ...patch } : s)));
  };

  const handleLokasiChange = async (slotId: string, lok: string) => {
    if (!lok) {
      updateSlot(slotId, {
        lokasi: '',
        lokasiSearch: '',
        wilayah: '',
        usiaDisplay: '',
        usiaVal: null,
        kelasBibit: '',
        ritCD: '',
        keterangan: '',
        lastOrderDate: null,
        lastOrderRit: null,
      });
      return;
    }

    const meta = lokasiList.find((l) => l.lokasi.trim().toUpperCase() === lok.trim().toUpperCase());
    updateSlot(slotId, {
      lokasi: lok,
      lokasiSearch: lok,
      wilayah: meta?.wilayah || '',
      lastOrderDate: meta?.lastOrderDate || null,
      lastOrderRit: meta?.lastOrderRit ?? null,
    });

    try {
      setLoadingSlotId(slotId);
      const res = await fetch(`/api/sulam/lookup-lokasi?lokasi=${encodeURIComponent(lok)}`);
      const json = await res.json();
      if (json.success && json.data) {
        const d = json.data;
        const usiaClean =
          d.usia !== null && d.usia !== undefined ? String(Math.round(Number(d.usia))) : '';
        updateSlot(slotId, {
          wilayah: d.wilayah || meta?.wilayah || '',
          usiaVal: d.usia !== undefined && d.usia !== null ? Math.round(Number(d.usia)) : null,
          usiaDisplay: usiaClean,
          lastOrderDate: d.lastOrderDate || meta?.lastOrderDate || null,
          lastOrderRit: d.lastOrderRit ?? meta?.lastOrderRit ?? null,
        });
      }
    } catch (err) {
      console.error('Lookup failed:', err);
    } finally {
      setLoadingSlotId((cur) => (cur === slotId ? null : cur));
    }
  };

  const getFilledSlots = () =>
    slots.filter(
      (s) =>
        s.lokasi.trim() !== '' ||
        s.kelasBibit.trim() !== '' ||
        s.ritCD !== '' ||
        s.keterangan.trim() !== ''
    );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isOrderViewOnly || !canEditOrderForm) {
      setFormMessage({ type: 'error', text: 'Mode View Only: Anda tidak memiliki izin mengajukan Form Order Sulam.' });
      return;
    }

    const filled = getFilledSlots();
    if (filled.length === 0) {
      setFormMessage({ type: 'error', text: 'Isi minimal 1 lokasi order terlebih dahulu!' });
      return;
    }

    for (let i = 0; i < filled.length; i++) {
      const s = filled[i];
      if (!s.lokasi.trim()) {
        setFormMessage({ type: 'error', text: `Kotak Lokasi #${i + 1}: Lokasi wajib dipilih!` });
        return;
      }
      if (!s.kelasBibit.trim()) {
        setFormMessage({ type: 'error', text: `Lokasi ${s.lokasi}: Kelas Bibit wajib dipilih!` });
        return;
      }
    }

    try {
      setIsSubmitting(true);
      setFormMessage(null);

      const items = filled.map((s) => ({
        lokasi: s.lokasi.trim().toUpperCase(),
        wilayah: s.wilayah.trim().toUpperCase(),
        usia: s.usiaVal,
        kelasBibit: s.kelasBibit.trim(),
        ritCD: Number(s.ritCD) || 0,
        keterangan: s.keterangan.trim(),
      }));

      const res = await fetch('/api/sulam/form-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items,
          pemohonName: user?.name || user?.email || 'User Wilayah',
          pemohonRole: user?.role || 'user_wilayah',
        }),
      });

      const json = await res.json();
      if (json.success) {
        setFormMessage({ type: 'success', text: json.message || 'Formulir order sulam berhasil diajukan!' });
        setActiveFormDoc({
          items: filled.map((s) => ({
            lokasi: s.lokasi,
            wilayah: s.wilayah,
            usiaDisplay: s.usiaDisplay,
            kelasBibit: s.kelasBibit,
            ritCD: Number(s.ritCD) || 0,
            ritFuso: 0,
            keterangan: s.keterangan,
          })),
          lokasi: filled[0].lokasi,
          wilayah: filled[0].wilayah,
          usiaDisplay: filled[0].usiaDisplay,
          kelasBibit: filled[0].kelasBibit,
          ritCD: Number(filled[0].ritCD) || 0,
          ritFuso: 0,
          keterangan: filled[0].keterangan,
          dateStr: getIndonesianDateString(new Date()),
          pemohonName: user?.name || user?.email || 'User Wilayah',
        });

        setSlots([createEmptyOrderSlot(), createEmptyOrderSlot(), createEmptyOrderSlot()]);
        fetchTickets();
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('sulam_updated'));
        }
      } else {
        setFormMessage({ type: 'error', text: json.message || 'Gagal mengajukan formulir.' });
      }
    } catch {
      setFormMessage({ type: 'error', text: 'Terjadi kesalahan jaringan.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const openTicketPreview = (t: any) => {
    setActiveFormDoc({
      lokasi: t.lokasi,
      wilayah: t.wilayah || '',
      usiaDisplay: t.usia !== null && t.usia !== undefined ? String(Math.round(Number(t.usia))) : '',
      kelasBibit: t.kelasBibit || SPEK_BIBIT_STANDARD_OPTIONS[0],
      ritCD: t.ritCD || 0,
      ritFuso: t.ritFuso || 0,
      keterangan: t.keterangan || '',
      dateStr: getIndonesianDateString(new Date(t.createdAt)),
      pemohonName: t.pemohonName || null,
      kasbunApprovedByName: t.kasbunApprovedByName || null,
      kaDivApprovedByName: t.kaDivApprovedByName || null,
      kaBagPlantingApprovedByName: t.kaBagPlantingApprovedByName || null,
      managerPmApprovedByName: t.managerPmApprovedByName || null,
    });
    setIsPreviewModalOpen(true);
  };

  const openEditModal = (t: any) => {
    setEditingTicket(t);
    setEditForm({
      lokasi: t.lokasi || '',
      wilayah: t.wilayah || '',
      usiaVal: t.usia !== null && t.usia !== undefined ? Math.round(Number(t.usia)) : null,
      usiaDisplay: t.usia !== null && t.usia !== undefined ? String(Math.round(Number(t.usia))) : '',
      kelasBibit: t.kelasBibit || SPEK_BIBIT_STANDARD_OPTIONS[0],
      ritCD: t.ritCD ?? 0,
      keterangan: t.keterangan || ALASAN_SULAM_OPTIONS[0],
    });
  };

  const handleEditLokasiChange = async (lok: string) => {
    const clean = lok.trim().toUpperCase();
    setEditForm((prev) => ({ ...prev, lokasi: clean }));
    if (!clean) return;
    try {
      const res = await fetch(`/api/sulam/lookup-lokasi?lokasi=${encodeURIComponent(clean)}`);
      const json = await res.json();
      if (json.success && json.data) {
        const d = json.data;
        const usiaClean =
          d.usia !== null && d.usia !== undefined ? String(Math.round(Number(d.usia))) : prevOrEmpty(editForm.usiaDisplay);
        setEditForm((prev) => ({
          ...prev,
          wilayah: d.wilayah || prev.wilayah,
          usiaVal: d.usia !== undefined && d.usia !== null ? Math.round(Number(d.usia)) : prev.usiaVal,
          usiaDisplay: usiaClean,
        }));
      }
    } catch {
      // ignore lookup error
    }
  };

  function prevOrEmpty(v: string) {
    return v || '';
  }

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTicket || !editForm.lokasi.trim()) return;
    try {
      setIsEditSaving(true);
      const res = await fetch('/api/sulam/form-order', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editingTicket.id,
          lokasi: editForm.lokasi,
          wilayah: editForm.wilayah,
          usia: editForm.usiaVal,
          kelasBibit: editForm.kelasBibit,
          ritCD: Number(editForm.ritCD) || 0,
          keterangan: editForm.keterangan,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        alert(json.message || 'Gagal memperbarui tiket order sulam.');
        return;
      }
      setFormMessage({ type: 'success', text: json.message || 'Tiket order sulam berhasil diperbarui.' });
      setEditingTicket(null);
      fetchTickets();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('sulam_updated'));
        window.dispatchEvent(new CustomEvent('master_data_updated'));
      }
    } catch {
      alert('Terjadi kesalahan koneksi saat menyimpan perubahan tiket.');
    } finally {
      setIsEditSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingTicket) return;
    try {
      setIsDeletingTicket(true);
      const res = await fetch(`/api/sulam/form-order?id=${deletingTicket.id}`, {
        method: 'DELETE',
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        alert(json.message || 'Gagal menghapus tiket order sulam.');
        return;
      }
      setFormMessage({ type: 'success', text: json.message || 'Tiket order sulam berhasil dihapus.' });
      setDeletingTicket(null);
      fetchTickets();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('sulam_updated'));
        window.dispatchEvent(new CustomEvent('master_data_updated'));
      }
    } catch {
      alert('Terjadi kesalahan koneksi saat menghapus tiket.');
    } finally {
      setIsDeletingTicket(false);
    }
  };

  const formatKebutuhanRit = (cd: number | string, fuso?: number | string) => {
    const numCD = Number(cd) || 0;
    const numFuso = Number(fuso) || 0;
    const parts: string[] = [];
    if (numCD > 0) parts.push(`${numCD} Rit CD`);
    if (numFuso > 0) parts.push(`${numFuso} Rit Fuso`);
    return parts.length > 0 ? parts.join(', ') : '-';
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'DIAJUKAN':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 font-bold text-[11px] border border-amber-300/60 dark:border-amber-700/50">
            <Clock className="w-3 h-3" /> Submitted
          </span>
        );
      case 'PROSES_APPROVAL':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300 font-bold text-[11px] border border-blue-300/60 dark:border-blue-700/50">
            <Layers className="w-3 h-3" /> Proses Approved
          </span>
        );
      case 'REVISI':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-orange-100 dark:bg-orange-950/70 text-orange-700 dark:text-orange-300 font-bold text-[11px] border border-orange-300/60 dark:border-orange-700/50">
            <RotateCcw className="w-3 h-3" /> Revisi
          </span>
        );
      case 'DITOLAK':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 font-bold text-[11px] border border-rose-300/60 dark:border-rose-700/50">
            <XCircle className="w-3 h-3" /> Ditolak
          </span>
        );
      case 'APPROVED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 font-bold text-[11px] border border-emerald-300/60 dark:border-emerald-700/50">
            <ShieldCheck className="w-3 h-3" /> Approved
          </span>
        );
      default:
        return <span>{status}</span>;
    }
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-300">
      {/* Header Info */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xs">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-md shadow-emerald-500/20 shrink-0">
            <FileText className="w-5 h-5 sm:w-6 sm:h-6" />
          </div>
          <div>
            <h1 className="text-lg sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
              Formulir Order Sulam Bibit
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
              Pengajuan kebutuhan bibit sulam resmi PG1 dan pembuatan dokumen cetak fisik F/NS/PLT/PL.06
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto px-3.5 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-xs font-bold">
          <User className="w-3.5 h-3.5 shrink-0" />
          <span>
            Peran:{' '}
            {roleDisplayName ||
              (isAdmin ? 'Administrator' : isUserPlanting ? 'User Planting' : 'User Wilayah (Pemohon)')}
          </span>
        </div>
      </div>

      {/* Workflow Step Explanation (3 Level Approval + Kasbun Monitor) */}
      <div className="p-3.5 sm:p-4 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-800/50">
        <div className="flex items-center gap-2 mb-2 text-xs font-bold text-emerald-800 dark:text-emerald-300">
          <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>Alur Pengajuan &amp; Approval Order Sulam:</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center text-[11px] font-semibold">
          <div className="p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-2xs">
            <span className="text-slate-400 block text-[9px] uppercase">Diajukan</span>
            <span className="text-amber-600 dark:text-amber-400 font-bold">1. Submitted</span>
          </div>
          <div className="p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-2xs">
            <span className="text-slate-400 block text-[9px] uppercase">Disetujui Lv 1</span>
            <span className="text-blue-600 dark:text-blue-400 font-bold">2. Ka Wil</span>
          </div>
          <div className="p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-2xs">
            <span className="text-slate-400 block text-[9px] uppercase">Disetujui Lv 2</span>
            <span className="text-indigo-600 dark:text-indigo-400 font-bold">3. Ka Bag Planting PG</span>
          </div>
          <div className="p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-2xs">
            <span className="text-slate-400 block text-[9px] uppercase">Mengetahui Lv 3</span>
            <span className="text-emerald-600 dark:text-emerald-400 font-bold">4. Manager FE</span>
          </div>
          <div className="col-span-2 sm:col-span-1 p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-2xs">
            <span className="text-slate-400 block text-[9px] uppercase">Selesai</span>
            <span className="text-teal-600 dark:text-teal-400 font-bold">5. Masuk Monitoring</span>
          </div>
        </div>
      </div>

      {/* 1. BAGIAN FORM INPUT (Default 3 Lokasi + Tambah Lokasi) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xs space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5 gap-2">
          <div>
            <h2 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
              <FileText className="w-5 h-5 text-emerald-600 shrink-0" />
              <span>Input Form Order Sulam (User Wilayah)</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Isi satu atau beberapa lokasi pengajuan bibit sulam, lalu ajukan atau cetak formulir F/NS/PLT/PL.06
            </p>
          </div>

          {loadingSlotId && (
            <span className="text-xs text-emerald-600 flex items-center gap-1.5 font-bold bg-emerald-50 dark:bg-emerald-950/50 px-3 py-1 rounded-xl border border-emerald-200 dark:border-emerald-800 w-fit">
              <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Menarik data otomatis...
            </span>
          )}
        </div>

        {formMessage && (
          <div
            className={`p-3 rounded-xl text-xs flex items-start gap-2.5 ${
              formMessage.type === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                : 'bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
            }`}
          >
            {formMessage.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
            )}
            <div className="flex-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span>{formMessage.text}</span>
              {formMessage.type === 'success' && activeFormDoc && (
                <button
                  type="button"
                  onClick={() => setIsPreviewModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold text-xs shadow-2xs cursor-pointer w-fit"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Lihat &amp; Cetak Form Order Fisik</span>
                </button>
              )}
            </div>
          </div>
        )}

        {isOrderViewOnly && (
          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300/70 dark:border-amber-800/60 text-amber-800 dark:text-amber-300 text-xs font-semibold">
            Mode View Only — Anda dapat melihat riwayat dan mencetak formulir, tetapi tidak dapat mengajukan atau mengubah order sulam.
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3 text-xs">
          {slots.map((slot, slotIdx) => {
            const filteredLokasiList = lokasiList.filter(
              (item) =>
                item.lokasi.toLowerCase().includes(slot.lokasiSearch.toLowerCase().trim()) ||
                (item.wilayah && item.wilayah.toLowerCase().includes(slot.lokasiSearch.toLowerCase().trim()))
            );
            const isLokOpen = openLokasiSlotId === slot.id;

            return (
              <div
                key={slot.id}
                className="p-3.5 sm:p-4 rounded-2xl bg-slate-50/70 dark:bg-slate-800/35 border border-slate-200/90 dark:border-slate-700/80 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-200/70 dark:border-slate-700/70">
                  <span className="text-[11px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                    Lokasi Order #{slotIdx + 1}
                  </span>
                  {slots.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setSlots((prev) => prev.filter((item) => item.id !== slot.id))}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer transition-colors"
                      title="Hapus baris lokasi ini"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Hapus</span>
                    </button>
                  )}
                </div>

                {/* Deret 1: Lokasi, Wilayah, Usia (Umur Forcing) */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
                  {/* 1. Lokasi */}
                  <div className="relative lokasi-dropdown-container">
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Lokasi <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <input
                        type="text"
                        value={isLokOpen ? slot.lokasiSearch : slot.lokasi || ''}
                        onChange={(e) => {
                          const val = e.target.value.toUpperCase();
                          const trimmed = val.trim();
                          const exactMatch = lokasiList.find(
                            (l) => l.lokasi.trim().toUpperCase() === trimmed
                          );
                          if (exactMatch) {
                            handleLokasiChange(slot.id, exactMatch.lokasi);
                          } else {
                            updateSlot(slot.id, {
                              lokasi: trimmed,
                              lokasiSearch: val,
                              lastOrderDate: null,
                              lastOrderRit: null,
                            });
                          }
                          setOpenLokasiSlotId(slot.id);
                        }}
                        onFocus={() => {
                          updateSlot(slot.id, { lokasiSearch: slot.lokasi || '' });
                          setOpenLokasiSlotId(slot.id);
                        }}
                        placeholder="Pilih Lokasi"
                        className="w-full pl-3 pr-9 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => setOpenLokasiSlotId(isLokOpen ? null : slot.id)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5 cursor-pointer"
                      >
                        <ChevronDown
                          className={`w-4 h-4 transition-transform duration-200 ${
                            isLokOpen ? 'rotate-180 text-emerald-600' : ''
                          }`}
                        />
                      </button>
                    </div>

                    {isLokOpen && (
                      <div className="absolute left-0 right-0 top-full mt-1 max-h-52 overflow-y-auto rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl z-50 divide-y divide-slate-100 dark:divide-slate-800">
                        {slot.lokasiSearch.trim() &&
                          !lokasiList.some(
                            (l) => l.lokasi.trim().toUpperCase() === slot.lokasiSearch.trim().toUpperCase()
                          ) && (
                            <button
                              type="button"
                              onClick={() => {
                                handleLokasiChange(slot.id, slot.lokasiSearch.trim().toUpperCase());
                                setOpenLokasiSlotId(null);
                              }}
                              className="w-full px-3 py-2 text-left text-xs bg-emerald-50/70 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 font-bold flex items-center justify-between gap-2 cursor-pointer transition-colors"
                            >
                              <span>+ Gunakan lokasi baru: {slot.lokasiSearch.trim().toUpperCase()}</span>
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-600 text-white">Baru</span>
                            </button>
                          )}
                        {filteredLokasiList.length === 0 ? (
                          <div className="p-3 text-center text-slate-400 text-xs">
                            Lokasi tidak ditemukan di master — gunakan opsi lokasi baru di atas
                          </div>
                        ) : (
                          filteredLokasiList.map((item) => (
                            <button
                              key={item.lokasi}
                              type="button"
                              onClick={() => {
                                handleLokasiChange(slot.id, item.lokasi);
                                setOpenLokasiSlotId(null);
                              }}
                              className={`w-full px-3 py-2 text-left text-xs hover:bg-emerald-50 dark:hover:bg-emerald-950/40 flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                                slot.lokasi === item.lokasi
                                  ? 'bg-emerald-50 dark:bg-emerald-950/40 font-bold text-emerald-700 dark:text-emerald-400'
                                  : 'text-slate-700 dark:text-slate-300'
                              }`}
                            >
                              <span className="font-bold">{item.lokasi}</span>
                              <div className="flex items-center gap-1 flex-wrap justify-end">
                                {(item.lastOrderDate || (item.lastOrderRit ?? 0) > 0) && (
                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 font-bold">
                                    Order: {formatShortIndoDate(item.lastOrderDate)} • {item.lastOrderRit ?? 0} Rit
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
                      <div className="mt-1">
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300">
                          <Clock className="w-3 h-3 shrink-0" />
                          Order terakhir: {formatShortIndoDate(slot.lastOrderDate)} • {slot.lastOrderRit ?? 0} Rit
                        </span>
                      </div>
                    )}
                  </div>

                  {/* 2. Wilayah */}
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Wilayah</label>
                    <input
                      type="text"
                      value={slot.wilayah}
                      readOnly={lokasiList.some(
                        (l) => l.lokasi.trim().toUpperCase() === slot.lokasi.trim().toUpperCase() && Boolean(l.wilayah)
                      )}
                      onChange={(e) => updateSlot(slot.id, { wilayah: e.target.value.toUpperCase() })}
                      placeholder="Contoh: AW01"
                      className={`w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold text-xs ${
                        lokasiList.some(
                          (l) => l.lokasi.trim().toUpperCase() === slot.lokasi.trim().toUpperCase() && Boolean(l.wilayah)
                        )
                          ? 'bg-slate-100 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 cursor-not-allowed'
                          : 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500 uppercase'
                      }`}
                    />
                  </div>

                  {/* 3. Usia (Umur Forcing) - angka saja tanpa tulisan Bulan */}
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Usia (Umur Forcing)
                    </label>
                    <input
                      type="text"
                      value={slot.usiaDisplay}
                      readOnly
                      className="w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-semibold cursor-not-allowed text-xs"
                    />
                  </div>
                </div>

                {/* Deret 2: Kelas Bibit, Rit CD, Alasan Sulam */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
                  {/* 4. Kelas Bibit */}
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Kelas Bibit <span className="text-rose-500">*</span>
                    </label>
                    <SulamSelectDropdown
                      value={slot.kelasBibit}
                      options={SPEK_BIBIT_STANDARD_OPTIONS}
                      onChange={(val) => updateSlot(slot.id, { kelasBibit: val })}
                      placeholder="Pilih Kelas Bibit"
                      triggerClassName="py-2 bg-white dark:bg-slate-800 border"
                    />
                  </div>

                  {/* 5. Rit CD */}
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Rit CD</label>
                    <input
                      type="number"
                      min="0"
                      value={slot.ritCD}
                      onChange={(e) => {
                        const val = e.target.value;
                        updateSlot(slot.id, {
                          ritCD: val === '' ? '' : Math.max(0, parseInt(val, 10) || 0),
                        });
                      }}
                      placeholder="0"
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500 text-xs [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    />
                  </div>

                  {/* 6. Alasan Sulam (ke kolom database keteranganMati) */}
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Alasan Sulam</label>
                    <SulamSelectDropdown
                      value={slot.keterangan}
                      options={ALASAN_SULAM_OPTIONS}
                      onChange={(val) => updateSlot(slot.id, { keterangan: val })}
                      placeholder="Pilih Alasan Sulam"
                      triggerClassName="py-2 bg-white dark:bg-slate-800 border"
                    />
                  </div>
                </div>
              </div>
            );
          })}

          {/* Footer Buttons: Tambah Lokasi (Kiri) + Preview & Ajukan Order (Kanan) */}
          <div className="pt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <button
              type="button"
              onClick={() => setSlots((prev) => [...prev, createEmptyOrderSlot()])}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 py-2 px-4 rounded-xl border border-dashed border-emerald-400 dark:border-emerald-700 bg-emerald-50/60 dark:bg-emerald-950/30 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 font-bold transition-colors cursor-pointer text-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah Lokasi</span>
            </button>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => {
                  const filled = getFilledSlots().filter((s) => s.lokasi.trim());
                  if (filled.length === 0) {
                    setFormMessage({
                      type: 'error',
                      text: 'Silakan pilih minimal 1 Lokasi terlebih dahulu untuk melihat Form Order.',
                    });
                    return;
                  }
                  setActiveFormDoc({
                    items: filled.map((s) => ({
                      lokasi: s.lokasi,
                      wilayah: s.wilayah,
                      usiaDisplay: s.usiaDisplay,
                      kelasBibit: s.kelasBibit,
                      ritCD: Number(s.ritCD) || 0,
                      ritFuso: 0,
                      keterangan: s.keterangan,
                    })),
                    lokasi: filled[0].lokasi,
                    wilayah: filled[0].wilayah,
                    usiaDisplay: filled[0].usiaDisplay,
                    kelasBibit: filled[0].kelasBibit,
                    ritCD: Number(filled[0].ritCD) || 0,
                    ritFuso: 0,
                    keterangan: filled[0].keterangan,
                    dateStr: getIndonesianDateString(new Date()),
                    pemohonName: user?.name || user?.email || 'User Wilayah',
                  });
                  setIsPreviewModalOpen(true);
                }}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 font-bold transition-all shadow-xs cursor-pointer text-xs"
              >
                <Printer className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>Generate Form Fisik (Preview &amp; Cetak)</span>
              </button>

              <button
                type="submit"
                disabled={isOrderViewOnly || !canEditOrderForm || isSubmitting || getFilledSlots().length === 0}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 py-2.5 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold transition-all shadow-md shadow-emerald-600/20 cursor-pointer text-xs"
              >
                {isSubmitting ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Mengirim Formulir...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    <span>Ajukan Order Sulam</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>

      {/* 2. BAGIAN DAFTAR PENGAJUAN TIKET */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3 gap-3">
          <div>
            <h2 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
              <CheckSquare className="w-5 h-5 text-emerald-600" />
              <span>Daftar Pengajuan Tiket Order Sulam</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Riwayat pengajuan order, cetak dokumen F/NS/PLT/PL.06, serta status approval berjenjang
            </p>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto text-[11px] font-bold py-1">
            {[
              { id: 'ALL', label: 'Semua' },
              { id: 'DIAJUKAN', label: 'Submitted' },
              { id: 'PROSES_APPROVAL', label: 'Proses Approved' },
              { id: 'REVISI', label: 'Revisi' },
              { id: 'DITOLAK', label: 'Ditolak' },
              { id: 'APPROVED', label: 'Approved' },
            ].map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setStatusFilter(st.id)}
                className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer whitespace-nowrap ${
                  statusFilter === st.id
                    ? 'bg-emerald-600 text-white shadow-2xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          {ticketLoading ? (
            <div className="py-16 text-center text-slate-400 bg-slate-50/50 dark:bg-slate-800/30 rounded-2xl border border-slate-200/60 dark:border-slate-800">
              <RefreshCw className="w-6 h-6 animate-spin mx-auto text-emerald-500 mb-2" />
              <p className="text-xs font-semibold">Memuat riwayat tiket...</p>
            </div>
          ) : tickets.length === 0 ? (
            <div className="py-14 text-center text-slate-400 bg-slate-50/50 dark:bg-slate-800/30 rounded-2xl border border-slate-200/60 dark:border-slate-800">
              <Info className="w-8 h-8 mx-auto opacity-30 mb-2" />
              <p className="text-xs font-semibold">Belum ada pengajuan tiket order sulam.</p>
            </div>
          ) : (
            tickets.map((t) => (
              <div
                key={t.id}
                className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xs hover:shadow-xs transition-shadow space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-mono font-black text-slate-800 dark:text-slate-200">
                      {t.nomorTiket}
                    </span>
                    {getStatusBadge(t.status)}
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[11px] font-semibold text-slate-400">
                      {new Date(t.createdAt).toLocaleDateString('id-ID', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>

                    <button
                      type="button"
                      onClick={() => openTicketPreview(t)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-[11px] transition-colors cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Form Cetak</span>
                    </button>

                    {canEditTicket && (
                      <button
                        type="button"
                        onClick={() => openEditModal(t)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/60 text-amber-700 dark:text-amber-300 font-bold text-[11px] transition-colors cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>Edit</span>
                      </button>
                    )}
                    {canDeleteTicket && (
                      <button
                        type="button"
                        onClick={() => setDeletingTicket(t)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 font-bold text-[11px] transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Hapus</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">Petak &amp; Wilayah</span>
                    <span className="font-black text-slate-900 dark:text-white">
                      {t.lokasi} <span className="font-semibold text-slate-500">({t.wilayah || '-'})</span>
                    </span>
                  </div>

                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">Usia Tanaman</span>
                    <span className="font-bold text-teal-600 dark:text-teal-400">
                      {t.usia !== null && t.usia !== undefined ? String(Math.round(Number(t.usia))) : '-'}
                    </span>
                  </div>

                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">Kelas Bibit</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200 truncate block">
                      {t.kelasBibit}
                    </span>
                  </div>

                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">Kebutuhan Bibit</span>
                    <span className="font-bold text-slate-700 dark:text-slate-300">
                      {formatKebutuhanRit(t.ritCD, t.ritFuso)}
                    </span>
                  </div>
                </div>

                {t.keterangan && (
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/50 p-2.5 rounded-xl">
                    <span className="font-bold text-slate-700 dark:text-slate-300">Alasan Sulam:</span> {t.keterangan}
                  </p>
                )}

                {t.status === 'REVISI' && t.revisionNote && (
                  <p className="text-[11px] text-orange-800 dark:text-orange-300 bg-orange-50 dark:bg-orange-950/40 border border-orange-200 dark:border-orange-800/60 p-2.5 rounded-xl font-semibold">
                    Catatan Revisi ({t.revisionByName || 'Approver'}): {t.revisionNote}
                  </p>
                )}

                {t.status === 'DITOLAK' && t.rejectReason && (
                  <p className="text-[11px] text-rose-800 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 p-2.5 rounded-xl font-semibold">
                    Ditolak ({t.rejectedByName || 'Approver'}): {t.rejectReason}
                  </p>
                )}

                {/* Ringkasan Progress Approval: Diajukan | Disetujui (tengah Ka Wil & Ka Bag) | Mengetahui (Manager FE) */}
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1">
                  <div className="hidden sm:grid sm:grid-cols-4 gap-2 text-[10px] font-bold text-slate-500 dark:text-slate-400 text-center">
                    <div className="col-span-1">Diajukan,</div>
                    <div className="col-span-2">Disetujui,</div>
                    <div className="col-span-1">Mengetahui,</div>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10.5px]">
                    {/* Kasbun Wil (Diajukan) */}
                    <div className="px-2.5 py-1.5 rounded-xl border bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300">
                      <span className="sm:hidden text-[9px] font-bold uppercase text-emerald-600 block">Diajukan,</span>
                      <div className="font-bold flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                        <span className="truncate">Kasbun Wil</span>
                      </div>
                      <div className="text-[10px] truncate mt-0.5">
                        {t.kasbunApprovedByName || t.pemohonName || 'Diajukan'}
                      </div>
                    </div>

                    {/* Level 1: Ka Wil */}
                    <div
                      className={`px-2.5 py-1.5 rounded-xl border ${
                        t.kaDivApprovedAt
                          ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                          : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200/70 dark:border-slate-800 text-slate-500'
                      }`}
                    >
                      <span className="sm:hidden text-[9px] font-bold uppercase text-slate-400 block">Disetujui,</span>
                      <div className="font-bold flex items-center gap-1">
                        {t.kaDivApprovedAt ? (
                          <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                        ) : (
                          <Clock className="w-3 h-3 shrink-0" />
                        )}
                        <span className="truncate">1. Ka Wil</span>
                      </div>
                      <div className="text-[10px] truncate mt-0.5">
                        {t.kaDivApprovedAt ? t.kaDivApprovedByName || 'Approved' : 'Menunggu'}
                      </div>
                    </div>

                    {/* Level 2: Ka Bag Planting PG */}
                    <div
                      className={`px-2.5 py-1.5 rounded-xl border ${
                        t.kaBagPlantingApprovedAt
                          ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                          : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200/70 dark:border-slate-800 text-slate-500'
                      }`}
                    >
                      <span className="sm:hidden text-[9px] font-bold uppercase text-slate-400 block">Disetujui,</span>
                      <div className="font-bold flex items-center gap-1">
                        {t.kaBagPlantingApprovedAt ? (
                          <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                        ) : (
                          <Clock className="w-3 h-3 shrink-0" />
                        )}
                        <span className="truncate">2. Ka Bag Planting PG</span>
                      </div>
                      <div className="text-[10px] truncate mt-0.5">
                        {t.kaBagPlantingApprovedAt ? t.kaBagPlantingApprovedByName || 'Approved' : 'Menunggu'}
                      </div>
                    </div>

                    {/* Level 3: Manager FE + link Form Cetak */}
                    <div
                      className={`px-2.5 py-1.5 rounded-xl border ${
                        t.managerPmApprovedAt
                          ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                          : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200/70 dark:border-slate-800 text-slate-500'
                      }`}
                    >
                      <span className="sm:hidden text-[9px] font-bold uppercase text-slate-400 block">Mengetahui,</span>
                      <div className="font-bold flex items-center gap-1">
                        {t.managerPmApprovedAt ? (
                          <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                        ) : (
                          <Clock className="w-3 h-3 shrink-0" />
                        )}
                        <span className="truncate">3. Manager FE</span>
                      </div>
                      <div className="text-[10px] flex items-center justify-between gap-1 mt-0.5">
                        <span className="truncate">
                          {t.managerPmApprovedAt ? t.managerPmApprovedByName || 'Diketahui' : 'Menunggu'}
                        </span>
                        <button
                          type="button"
                          onClick={() => openTicketPreview(t)}
                          className="inline-flex items-center gap-0.5 text-emerald-700 dark:text-emerald-300 underline font-bold shrink-0 cursor-pointer hover:text-emerald-900"
                          title="Buka Form Cetak untuk Mengetahui"
                        >
                          <Printer className="w-2.5 h-2.5" /> Form
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* 3. SHARED PRINT MODAL F/NS/PLT/PL.06 */}
      <SulamPrintFormModal
        isOpen={isPreviewModalOpen}
        onClose={() => setIsPreviewModalOpen(false)}
        doc={activeFormDoc}
      />

      {/* 4. MODAL EDIT ORDER SULAM (Tanpa Rit Fuso, Alasan Sulam) */}
      {editingTicket && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in"
          onClick={() => !isEditSaving && setEditingTicket(null)}
        >
          <div
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl max-w-lg w-full p-5 space-y-4 animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Pencil className="w-4 h-4 text-amber-600" />
                <span>Edit Form Order Sulam ({editingTicket.nomorTiket})</span>
              </h3>
              <button
                type="button"
                disabled={isEditSaving}
                onClick={() => setEditingTicket(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Lokasi *</label>
                  <SulamSelectDropdown
                    value={editForm.lokasi}
                    options={Array.from(
                      new Set([
                        ...(editForm.lokasi ? [editForm.lokasi] : []),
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
                    value={editForm.wilayah}
                    readOnly
                    className="w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 font-semibold text-slate-600 dark:text-slate-300 cursor-not-allowed"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Usia</label>
                  <input
                    type="text"
                    value={editForm.usiaDisplay}
                    readOnly
                    className="w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 font-semibold text-slate-600 dark:text-slate-300 cursor-not-allowed"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Kelas Bibit *</label>
                  <SulamSelectDropdown
                    value={editForm.kelasBibit}
                    options={Array.from(
                      new Set([...SPEK_BIBIT_STANDARD_OPTIONS, ...(editForm.kelasBibit ? [editForm.kelasBibit] : [])])
                    )}
                    onChange={(val) => setEditForm((prev) => ({ ...prev, kelasBibit: val }))}
                    placeholder="Pilih Kelas Bibit"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Rit CD</label>
                  <input
                    type="number"
                    min="0"
                    value={editForm.ritCD}
                    onChange={(e) =>
                      setEditForm((prev) => ({
                        ...prev,
                        ritCD: e.target.value === '' ? '' : Math.max(0, parseInt(e.target.value, 10) || 0),
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-slate-900 dark:text-slate-100 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Alasan Sulam</label>
                  <SulamSelectDropdown
                    value={editForm.keterangan}
                    options={Array.from(
                      new Set([...ALASAN_SULAM_OPTIONS, ...(editForm.keterangan ? [editForm.keterangan] : [])])
                    )}
                    onChange={(val) => setEditForm((prev) => ({ ...prev, keterangan: val }))}
                    placeholder="Pilih Alasan Sulam"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  disabled={isEditSaving}
                  onClick={() => setEditingTicket(null)}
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

      {/* 5. MODAL KONFIRMASI HAPUS ORDER SULAM */}
      <DeleteConfirmationModal
        isOpen={Boolean(deletingTicket)}
        onClose={() => !isDeletingTicket && setDeletingTicket(null)}
        onConfirm={handleConfirmDelete}
        title="Hapus Tiket Order Sulam"
        itemLabel={deletingTicket ? `${deletingTicket.nomorTiket} (${deletingTicket.lokasi})` : undefined}
        isDeleting={isDeletingTicket}
      />
    </div>
  );
}
