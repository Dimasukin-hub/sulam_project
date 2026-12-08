'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  CheckCircle2,
  Clock,
  Layers,
  CheckSquare,
  Search,
  RefreshCw,
  AlertCircle,
  Sparkles,
  ShieldCheck,
  Info,
  Printer,
  X,
  XCircle,
  Check,
  UserCheck,
  Filter,
  Pencil,
  Trash2,
  RotateCcw,
  Ban,
} from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import SulamSelectDropdown from '@/components/sulam/SulamSelectDropdown';
import SulamPeriodPicker from '@/components/sulam/SulamPeriodPicker';
import SulamPrintFormModal, { GeneratedFormDoc } from '@/components/sulam/SulamPrintFormModal';
import DeleteConfirmationModal from '@/components/DeleteConfirmationModal';
import {
  ALASAN_SULAM_OPTIONS,
  SPEK_BIBIT_STANDARD_OPTIONS,
  SulamPeriodRange,
} from '@/lib/sulamClassOptions';

const WILAYAH_OPTIONS = ['ALL', 'AW01', 'AW02', 'AW03', 'AW04', 'AW05', 'AW06', 'AW07'];

const PIC_ROLE_META: Record<
  string,
  { level: 1 | 2 | 3; label: string; shortLabel: string; signatureTitle: string }
> = {
  kepala_wilayah: {
    level: 1,
    label: 'Ka Wil',
    shortLabel: 'Level 1 • Ka Wil',
    signatureTitle: 'Disetujui,',
  },
  ka_bag_planting_pg: {
    level: 2,
    label: 'Ka Bag Planting PG',
    shortLabel: 'Level 2 • Ka Bag Planting PG',
    signatureTitle: 'Disetujui,',
  },
  manajer_fe: {
    level: 3,
    label: 'Manager FE',
    shortLabel: 'Level 3 • Manager FE',
    signatureTitle: 'Mengetahui,',
  },
};

const LEVEL_TO_ROLE: Record<1 | 2 | 3, string> = {
  1: 'kepala_wilayah',
  2: 'ka_bag_planting_pg',
  3: 'manajer_fe',
};

const APPROVAL_FILTER_STORAGE_KEY = 'sulam_approval_order_filters_v2';

interface PicUserOption {
  id: number;
  name: string;
  username: string;
  role: string;
  wilayah: string | null;
}

export default function ApprovalOrderView() {
  const { user, canEditMenuAccess, isMenuViewOnlyAccess, getPortalPermissions } = useAuth();
  const canEditApproval = canEditMenuAccess('sulam', 'approval_order');
  const isApprovalViewOnly = isMenuViewOnlyAccess('sulam', 'approval_order');
  const sulamPerms = getPortalPermissions('sulam');
  const canEditTicket = !isApprovalViewOnly && canEditApproval && sulamPerms.canEditTransactions;
  const canDeleteTicket = !isApprovalViewOnly && canEditApproval && sulamPerms.canDeleteTransactions;
  const userRole = String(user?.role || '').toLowerCase();
  const userWilayah = user?.wilayah ? String(user.wilayah).trim().toUpperCase() : '';
  const isSuperOrAdmin = userRole === 'super_admin' || userRole === 'admin';
  const isKasbunWil = userRole === 'kasbun_wil';

  // Data & Stats
  const [tickets, setTickets] = useState<any[]>([]);
  const [stats, setStats] = useState<{
    total: number;
    diajukan: number;
    prosesApproval: number;
    approved: number;
    ditolak: number;
    revisi: number;
  }>({ total: 0, diajukan: 0, prosesApproval: 0, approved: 0, ditolak: 0, revisi: 0 });
  const [picUsers, setPicUsers] = useState<PicUserOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoadingId, setActionLoadingId] = useState<number | null>(null);
  const [bannerMessage, setBannerMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [periodRange, setPeriodRange] = useState<SulamPeriodRange | null>(null);
  const [wilayahFilter, setWilayahFilter] = useState('ALL');
  const [picRoleFilter, setPicRoleFilter] = useState('');
  const [picWilayahFilter, setPicWilayahFilter] = useState('');
  const [selectedSignatureValue, setSelectedSignatureValue] = useState('');
  const [unapprovedOnly, setUnapprovedOnly] = useState(true);
  const hasRestoredFiltersRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const savedRaw = sessionStorage.getItem(APPROVAL_FILTER_STORAGE_KEY);
      if (savedRaw) {
        const saved = JSON.parse(savedRaw);
        if (typeof saved.search === 'string') setSearch(saved.search);
        if (typeof saved.statusFilter === 'string') setStatusFilter(saved.statusFilter);
        if (typeof saved.wilayahFilter === 'string') setWilayahFilter(saved.wilayahFilter);
        if (typeof saved.picRoleFilter === 'string') setPicRoleFilter(saved.picRoleFilter);
        if (typeof saved.picWilayahFilter === 'string') setPicWilayahFilter(saved.picWilayahFilter);
        if (typeof saved.selectedSignatureValue === 'string') setSelectedSignatureValue(saved.selectedSignatureValue);
        if (typeof saved.unapprovedOnly === 'boolean') setUnapprovedOnly(saved.unapprovedOnly);
      }
    } catch {
      // ignore storage error
    } finally {
      hasRestoredFiltersRef.current = true;
    }
  }, []);

  useEffect(() => {
    if (!hasRestoredFiltersRef.current || typeof window === 'undefined') return;
    try {
      sessionStorage.setItem(
        APPROVAL_FILTER_STORAGE_KEY,
        JSON.stringify({
          search,
          statusFilter,
          wilayahFilter,
          picRoleFilter,
          picWilayahFilter,
          selectedSignatureValue,
          unapprovedOnly,
        })
      );
    } catch {
      // ignore storage quota error
    }
  }, [search, statusFilter, wilayahFilter, picRoleFilter, picWilayahFilter, selectedSignatureValue, unapprovedOnly]);

  // Preview Form Cetak modal
  const [isPreviewModalOpen, setIsPreviewModalOpen] = useState(false);
  const [activeFormDoc, setActiveFormDoc] = useState<GeneratedFormDoc | null>(null);

  // Tolak / Revisi modal
  const [decisionModal, setDecisionModal] = useState<{
    ticket: any;
    level: 1 | 2 | 3;
    action: 'TOLAK' | 'REVISI';
  } | null>(null);
  const [decisionReason, setDecisionReason] = useState('');

  // Edit & Delete modal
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

  const formatWibDateTime = (iso?: string | null) => {
    if (!iso) return '-';
    const dt = new Date(iso);
    if (isNaN(dt.getTime())) return '-';
    return dt.toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const formatKebutuhanRit = (cd: number | string, fuso?: number | string) => {
    const numCD = Number(cd) || 0;
    const numFuso = Number(fuso) || 0;
    const parts: string[] = [];
    if (numCD > 0) parts.push(`${numCD} Rit CD`);
    if (numFuso > 0) parts.push(`${numFuso} Rit Fuso`);
    return parts.length > 0 ? parts.join(', ') : '-';
  };

  const fetchTickets = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.append('search', search.trim());
      if (statusFilter && statusFilter !== 'ALL') params.append('status', statusFilter);
      if (wilayahFilter && wilayahFilter !== 'ALL') params.append('wilayah', wilayahFilter);
      if (periodRange) {
        params.append('year', String(periodRange.year));
        params.append('startMonth', String(periodRange.startMonth));
        params.append('endMonth', String(periodRange.endMonth));
      }
      if (picRoleFilter) {
        params.append('picRole', picRoleFilter);
        if (picWilayahFilter) params.append('picWilayah', picWilayahFilter);
        params.append('unapprovedOnly', unapprovedOnly ? 'true' : 'false');
      }
      params.append('limit', '150');

      const res = await fetch(`/api/sulam/form-order?${params.toString()}`);
      const json = await res.json();
      if (json.success) {
        setTickets(Array.isArray(json.data) ? json.data : []);
        setStats(
          json.stats || {
            total: 0,
            diajukan: 0,
            prosesApproval: 0,
            approved: 0,
            ditolak: 0,
            revisi: 0,
          }
        );
        if (Array.isArray(json.picUsers)) {
          setPicUsers(json.picUsers);
        }
      }
    } catch (err) {
      console.error('Error fetching approval tickets:', err);
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, periodRange, wilayahFilter, picRoleFilter, picWilayahFilter, unapprovedOnly]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchTickets();
    }, 220);
    return () => clearTimeout(timer);
  }, [fetchTickets]);

  useEffect(() => {
    const onUpdated = () => fetchTickets();
    window.addEventListener('sulam_updated', onUpdated);
    return () => window.removeEventListener('sulam_updated', onUpdated);
  }, [fetchTickets]);

  const signatureFilterOptions = useMemo(() => {
    const opts: Array<{ value: string; label: string; role: string; wilayah: string }> = [
      { value: '', label: 'Semua Nama Signature / PIC', role: '', wilayah: '' },
      { value: 'ROLE::kepala_wilayah', label: 'Ka Wil (Semua Wilayah)', role: 'kepala_wilayah', wilayah: '' },
      { value: 'ROLE::ka_bag_planting_pg', label: 'Ka Bag Planting PG', role: 'ka_bag_planting_pg', wilayah: '' },
      { value: 'ROLE::manajer_fe', label: 'Manager FE', role: 'manajer_fe', wilayah: '' },
    ];
    for (const u of picUsers) {
      const meta = PIC_ROLE_META[u.role];
      const roleTitle = meta ? meta.label : u.role;
      const wilText = u.wilayah ? ` - ${u.wilayah}` : '';
      opts.push({
        value: `USER::${u.id}`,
        label: `${u.name} | ${roleTitle}${wilText}`,
        role: u.role,
        wilayah: u.wilayah || '',
      });
    }
    return opts;
  }, [picUsers]);

  const handleSignatureSelectChange = (val: string) => {
    setSelectedSignatureValue(val);
    const matched = signatureFilterOptions.find((o) => o.value === val);
    if (!matched || !matched.value) {
      setPicRoleFilter('');
      setPicWilayahFilter('');
      return;
    }
    setPicRoleFilter(matched.role);
    setPicWilayahFilter(matched.wilayah);
    setUnapprovedOnly(true);
  };

  const handlePicRoleChange = (roleVal: string) => {
    setPicRoleFilter(roleVal);
    if (!roleVal) {
      setPicWilayahFilter('');
      setSelectedSignatureValue('');
      return;
    }
    setSelectedSignatureValue(`ROLE::${roleVal}`);
    if (roleVal !== 'kepala_wilayah') {
      setPicWilayahFilter('');
    }
    setUnapprovedOnly(true);
  };

  const handleFilterMyTasks = () => {
    if (!PIC_ROLE_META[userRole]) return;
    setPicRoleFilter(userRole);
    setPicWilayahFilter(userRole === 'kepala_wilayah' ? userWilayah : '');
    const userMatch = picUsers.find((u) => u.id === user?.id);
    setSelectedSignatureValue(userMatch ? `USER::${userMatch.id}` : `ROLE::${userRole}`);
    setStatusFilter('ALL');
    setUnapprovedOnly(true);
  };

  const resetFilters = () => {
    setWilayahFilter('ALL');
    setPicRoleFilter('');
    setPicWilayahFilter('');
    setSelectedSignatureValue('');
    setPeriodRange(null);
    setUnapprovedOnly(true);
  };

  const hasDropdownFilter =
    wilayahFilter !== 'ALL' ||
    Boolean(periodRange) ||
    Boolean(picRoleFilter) ||
    Boolean(selectedSignatureValue) ||
    Boolean(picWilayahFilter);

  const getNextApprovalLevel = (t: any): 1 | 2 | 3 | null => {
    const st = String(t.status || '').toUpperCase();
    if (['DITOLAK', 'ANTRIAN', 'REAL_DROP', 'REAL_TANAM', 'CLOSE'].includes(st)) {
      return null;
    }
    if (!t.kaDivApprovedAt) return 1;
    if (!t.kaBagPlantingApprovedAt) return 2;
    if (!t.managerPmApprovedAt) return 3;
    return null;
  };

  const canUserApproveNextLevel = (t: any, nextLevel: 1 | 2 | 3 | null) => {
    if (!nextLevel || isKasbunWil || isApprovalViewOnly || !canEditApproval) {
      return { allowed: false, reason: isKasbunWil ? 'Kasbun Wil hanya lihat progres' : '' };
    }
    if (isSuperOrAdmin) return { allowed: true, reason: '' };

    const requiredRole = LEVEL_TO_ROLE[nextLevel];
    if (userRole !== requiredRole) {
      return {
        allowed: false,
        reason: `Menunggu ${PIC_ROLE_META[requiredRole].label}`,
      };
    }

    if (nextLevel === 1 && userWilayah) {
      const ticketWil = String(t.wilayah || '').trim().toUpperCase();
      if (ticketWil && ticketWil !== userWilayah) {
        return {
          allowed: false,
          reason: `Khusus Ka Wil ${ticketWil}`,
        };
      }
    }

    return { allowed: true, reason: '' };
  };

  const handleActionLevel = async (
    t: any,
    level: 1 | 2 | 3,
    action: 'APPROVE' | 'TOLAK' | 'REVISI' = 'APPROVE',
    reason = ''
  ) => {
    try {
      setActionLoadingId(t.id);
      setBannerMessage(null);
      const res = await fetch('/api/sulam/form-order', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: t.id,
          level,
          action,
          reason,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setBannerMessage({ type: 'error', text: json.message || 'Gagal memproses aksi approval.' });
        return;
      }
      setBannerMessage({ type: 'success', text: json.message || 'Aksi berhasil disimpan.' });
      setDecisionModal(null);
      setDecisionReason('');
      await fetchTickets();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('sulam_updated'));
        window.dispatchEvent(new CustomEvent('master_data_updated'));
      }
    } catch {
      setBannerMessage({ type: 'error', text: 'Terjadi kesalahan koneksi saat menyimpan approval.' });
    } finally {
      setActionLoadingId(null);
    }
  };

  const openTicketPreview = (t: any) => {
    setActiveFormDoc({
      lokasi: t.lokasi,
      wilayah: t.wilayah || '',
      usiaDisplay: t.usia !== null && t.usia !== undefined ? String(Math.round(Number(t.usia))) : '',
      kelasBibit: t.kelasBibit,
      ritCD: t.ritCD || 0,
      ritFuso: t.ritFuso || 0,
      keterangan: t.keterangan || '',
      dateStr: getIndonesianDateString(new Date(t.createdAt)),
      pemohonName: t.pemohonName || null,
      kasbunApprovedByName: t.kasbunApprovedByName,
      kaDivApprovedByName: t.kaDivApprovedByName,
      kaBagPlantingApprovedByName: t.kaBagPlantingApprovedByName,
      managerPmApprovedByName: t.managerPmApprovedByName,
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
          d.usia !== null && d.usia !== undefined ? String(Math.round(Number(d.usia))) : editForm.usiaDisplay;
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
        alert(json.message || 'Gagal memperbarui order sulam.');
        return;
      }
      setBannerMessage({ type: 'success', text: json.message || 'Order sulam berhasil diperbarui.' });
      setEditingTicket(null);
      await fetchTickets();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('sulam_updated'));
        window.dispatchEvent(new CustomEvent('master_data_updated'));
      }
    } catch {
      alert('Terjadi kesalahan koneksi saat memperbarui order.');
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
        alert(json.message || 'Gagal menghapus order sulam.');
        return;
      }
      setBannerMessage({ type: 'success', text: json.message || 'Order sulam berhasil dihapus.' });
      setDeletingTicket(null);
      await fetchTickets();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('sulam_updated'));
        window.dispatchEvent(new CustomEvent('master_data_updated'));
      }
    } catch {
      alert('Terjadi kesalahan koneksi saat menghapus order.');
    } finally {
      setIsDeletingTicket(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'DIAJUKAN':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
            <Clock className="w-3 h-3" /> Submitted
          </span>
        );
      case 'PROSES_APPROVAL':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/30">
            <Sparkles className="w-3 h-3" /> Proses Approved
          </span>
        );
      case 'REVISI':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-orange-500/15 text-orange-700 dark:text-orange-300 border border-orange-500/30">
            <RotateCcw className="w-3 h-3" /> Revisi
          </span>
        );
      case 'DITOLAK':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30">
            <XCircle className="w-3 h-3" /> Ditolak
          </span>
        );
      case 'APPROVED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
            <CheckCircle2 className="w-3 h-3" /> Approved
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
            {status}
          </span>
        );
    }
  };

  const combinedInProgressCount = (stats.diajukan || 0) + (stats.prosesApproval || 0);

  return (
    <div className="space-y-6 w-full pb-12">
      {/* HEADER BANNER */}
      <div className="p-6 rounded-3xl bg-linear-to-r from-emerald-600 via-teal-600 to-cyan-700 text-white shadow-lg relative overflow-hidden">
        <div className="absolute right-0 top-0 translate-x-12 -translate-y-8 w-64 h-64 bg-white/10 rounded-full blur-2xl pointer-events-none" />
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative z-10">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-emerald-100 mb-1">
              <ShieldCheck className="w-4 h-4" />
              <span>Persetujuan Berjenjang F/NS/PLT/PL.06</span>
            </div>
            <h1 className="text-2xl font-black tracking-tight">Approval Order Sulam</h1>
            <p className="text-xs text-white/85 mt-1 max-w-2xl">
              Alur approval 3 tingkat: Level 1 Ka Wil → Level 2 Ka Bag Planting PG → Level 3 Manager FE. Setelah disetujui Manager FE (Approved), order otomatis masuk ke tabel Monitoring Sulam.
            </p>
          </div>
          {PIC_ROLE_META[userRole] && (
            <button
              type="button"
              onClick={handleFilterMyTasks}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-white/15 hover:bg-white/25 border border-white/25 text-xs font-extrabold text-white transition-all cursor-pointer shrink-0 backdrop-blur-xs"
            >
              <UserCheck className="w-4 h-4" />
              <span>
                Filter Tugas Saya ({PIC_ROLE_META[userRole].label}
                {userWilayah ? ` ${userWilayah}` : ''})
              </span>
            </button>
          )}
        </div>
      </div>

      {/* SUMMARY CARDS (3 KARTU RINGKASAN) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => setStatusFilter('ALL')}
          className={`text-left p-5 rounded-2xl border transition-all cursor-pointer ${
            statusFilter === 'ALL'
              ? 'bg-white dark:bg-slate-900 border-emerald-500 ring-2 ring-emerald-500/20 shadow-sm'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-emerald-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Jumlah Order
            </span>
            <span className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
              <Layers className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-2 text-3xl font-black text-slate-900 dark:text-white">
            {(stats.total || 0).toLocaleString('id-ID')}
          </div>
          <p className="mt-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Total seluruh tiket order ({stats.diajukan || 0} Submitted baru)
          </p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('PROSES_APPROVAL')}
          className={`text-left p-5 rounded-2xl border transition-all cursor-pointer ${
            statusFilter === 'PROSES_APPROVAL' || statusFilter === 'DIAJUKAN' || statusFilter === 'REVISI'
              ? 'bg-white dark:bg-slate-900 border-blue-500 ring-2 ring-blue-500/20 shadow-sm'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-blue-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
              Proses Approval
            </span>
            <span className="p-2 rounded-xl bg-blue-500/15 text-blue-600 dark:text-blue-400">
              <Clock className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-2 text-3xl font-black text-slate-900 dark:text-white">
            {combinedInProgressCount.toLocaleString('id-ID')}
          </div>
          <p className="mt-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Submitted: {stats.diajukan || 0} • Proses/Revisi: {stats.prosesApproval || 0}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('APPROVED')}
          className={`text-left p-5 rounded-2xl border transition-all cursor-pointer ${
            statusFilter === 'APPROVED'
              ? 'bg-white dark:bg-slate-900 border-emerald-500 ring-2 ring-emerald-500/20 shadow-sm'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-emerald-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              Order Approved
            </span>
            <span className="p-2 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-2 text-3xl font-black text-slate-900 dark:text-white">
            {(stats.approved || 0).toLocaleString('id-ID')}
          </div>
          <p className="mt-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Disetujui penuh (Level 1–3) &amp; masuk Monitoring Sulam
          </p>
        </button>
      </div>

      {/* MESSAGE BANNER */}
      {bannerMessage && (
        <div
          className={`p-4 rounded-2xl border text-xs font-semibold flex items-center gap-2.5 ${
            bannerMessage.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500/40 text-emerald-800 dark:text-emerald-300'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-500/40 text-rose-800 dark:text-rose-300'
          }`}
        >
          {bannerMessage.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
          )}
          <span className="flex-1">{bannerMessage.text}</span>
          <button
            type="button"
            onClick={() => setBannerMessage(null)}
            className="text-slate-400 hover:text-slate-600 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* FILTER BAR: STATUS + PERIODE + WILAYAH + PIC ROLE & NAMA SIGNATURE */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-emerald-600" />
            <h2 className="text-sm font-black text-slate-900 dark:text-white">
              Filter Order &amp; PIC Signature Approval
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold py-0.5">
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

            {/* Filter Periode Tahun / Rentang Bulan di sebelah kanan deretan Approved */}
            <SulamPeriodPicker
              value={periodRange}
              onChange={setPeriodRange}
              variant="surface"
              align="right"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
              Cari Tiket / Lokasi / Pemohon
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-8 pr-8 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  title="Hapus pencarian"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  <XCircle className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
              Wilayah Order
            </label>
            <SulamSelectDropdown
              value={wilayahFilter}
              options={WILAYAH_OPTIONS.map((w) => ({
                value: w,
                label: w === 'ALL' ? 'Semua Wilayah' : w,
              }))}
              onChange={setWilayahFilter}
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
              PIC Approval
            </label>
            <SulamSelectDropdown
              value={picRoleFilter}
              options={[
                { value: '', label: 'Semua PIC Approval' },
                { value: 'kepala_wilayah', label: 'Ka Wil' },
                { value: 'ka_bag_planting_pg', label: 'Ka Bag Planting PG' },
                { value: 'manajer_fe', label: 'Manager FE' },
              ]}
              onChange={handlePicRoleChange}
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
              Nama Signature PIC
            </label>
            <SulamSelectDropdown
              value={selectedSignatureValue}
              options={signatureFilterOptions.map((opt) => ({
                value: opt.value,
                label: opt.label,
              }))}
              onChange={handleSignatureSelectChange}
            />
          </div>
        </div>

        {/* Sub-filter PIC Wilayah + Belum Diapprove */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            {picRoleFilter === 'kepala_wilayah' && (
              <div className="flex items-center gap-1.5 text-xs">
                <span className="font-bold text-slate-600 dark:text-slate-400">Wilayah Ka Wil:</span>
                <SulamSelectDropdown
                  value={picWilayahFilter || 'ALL'}
                  options={WILAYAH_OPTIONS.map((w) => ({
                    value: w,
                    label: w === 'ALL' ? 'Semua Wilayah' : w,
                  }))}
                  onChange={(val) => setPicWilayahFilter(val === 'ALL' ? '' : val)}
                  triggerClassName="py-1.5 bg-slate-50 dark:bg-slate-800 border min-w-[155px]"
                />
              </div>
            )}

            {picRoleFilter && (
              <button
                type="button"
                onClick={() => setUnapprovedOnly((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                  unapprovedOnly
                    ? 'bg-amber-500/15 border-amber-500/40 text-amber-800 dark:text-amber-300'
                    : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                <Check className={`w-3.5 h-3.5 ${unapprovedOnly ? 'opacity-100' : 'opacity-30'}`} />
                <span>Belum Diapprove {PIC_ROLE_META[picRoleFilter]?.label}</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 ml-auto">
            {hasDropdownFilter && (
              <button
                type="button"
                onClick={resetFilters}
                className="px-3.5 py-1.5 rounded-xl text-[11px] font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 cursor-pointer transition-colors"
              >
                Reset Filter
              </button>
            )}
          </div>
        </div>
      </div>

      {/* DAFTAR TIKET APPROVAL */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div>
            <h2 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
              <CheckSquare className="w-5 h-5 text-emerald-600" />
              <span>Daftar Order Masuk &amp; Persetujuan</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Menampilkan {tickets.length} tiket order sulam sesuai filter aktif
            </p>
          </div>
        </div>

        <div className="space-y-3">
          {loading ? (
            <div className="py-20 text-center text-slate-400 bg-slate-50/50 dark:bg-slate-800/30 rounded-2xl border border-slate-200/60 dark:border-slate-800">
              <RefreshCw className="w-6 h-6 animate-spin mx-auto text-emerald-500 mb-2" />
              <p className="text-xs font-semibold">Memuat daftar order approval...</p>
            </div>
          ) : tickets.length === 0 ? (
            <div className="py-16 text-center text-slate-400 bg-slate-50/50 dark:bg-slate-800/30 rounded-2xl border border-slate-200/60 dark:border-slate-800">
              <Info className="w-8 h-8 mx-auto opacity-30 mb-2" />
              <p className="text-xs font-semibold">Tidak ada order sulam yang cocok dengan filter saat ini.</p>
            </div>
          ) : (
            tickets.map((t) => {
              const nextLevel = getNextApprovalLevel(t);
              const approvalCheck = canUserApproveNextLevel(t, nextLevel);
              const isRevisionOwner =
                t.status === 'REVISI' &&
                (isSuperOrAdmin ||
                  (t.revisionTargetRole === userRole &&
                    (userRole !== 'kepala_wilayah' ||
                      !userWilayah ||
                      !t.wilayah ||
                      String(t.wilayah).trim().toUpperCase() === userWilayah)));

              const approvalStages = [
                {
                  level: 1 as const,
                  label: 'Ka Wil',
                  approvedBy: t.kaDivApprovedByName,
                  approvedAt: t.kaDivApprovedAt,
                },
                {
                  level: 2 as const,
                  label: 'Ka Bag Planting PG',
                  approvedBy: t.kaBagPlantingApprovedByName,
                  approvedAt: t.kaBagPlantingApprovedAt,
                },
                {
                  level: 3 as const,
                  label: 'Manager FE',
                  approvedBy: t.managerPmApprovedByName,
                  approvedAt: t.managerPmApprovedAt,
                },
              ];

              return (
                <div
                  key={t.id}
                  className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xs hover:shadow-xs transition-shadow space-y-3"
                >
                  {/* Top Bar */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2.5">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="text-xs font-mono font-black text-slate-800 dark:text-slate-200">
                        {t.nomorTiket}
                      </span>
                      {getStatusBadge(t.status)}
                      {t.syncedToMasterOrder && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-500/30">
                          <Check className="w-3 h-3" /> Masuk Monitoring Sulam
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[11px] font-semibold text-slate-400">
                        {formatWibDateTime(t.createdAt)} WIB
                      </span>

                      <button
                        type="button"
                        onClick={() => openTicketPreview(t)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 dark:bg-slate-800 dark:hover:bg-emerald-950/60 dark:text-slate-300 dark:hover:text-emerald-400 text-[11px] font-bold transition-colors cursor-pointer border border-slate-200 dark:border-slate-700"
                      >
                        <Printer className="w-3 h-3" /> Form Cetak
                      </button>

                      {(canEditTicket || isRevisionOwner) && (
                        <button
                          type="button"
                          onClick={() => openEditModal(t)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:hover:bg-amber-900/50 dark:text-amber-300 text-[11px] font-bold transition-colors cursor-pointer border border-amber-200 dark:border-amber-800/60"
                        >
                          <Pencil className="w-3 h-3" /> Edit
                        </button>
                      )}

                      {canDeleteTicket && (
                        <button
                          type="button"
                          onClick={() => setDeletingTicket(t)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 dark:bg-rose-950/40 dark:hover:bg-rose-900/50 dark:text-rose-300 text-[11px] font-bold transition-colors cursor-pointer border border-rose-200 dark:border-rose-800/60"
                        >
                          <Trash2 className="w-3 h-3" /> Hapus
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Ticket Info Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">
                        Petak &amp; Wilayah
                      </span>
                      <span className="font-bold text-slate-800 dark:text-slate-200">
                        {t.lokasi} <span className="text-slate-400 font-normal">({t.wilayah || '-'})</span>
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">
                        Usia Tanaman
                      </span>
                      <span className="font-bold text-emerald-600 dark:text-emerald-400">
                        {t.usia !== null && t.usia !== undefined ? String(Math.round(Number(t.usia))) : '-'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">
                        Kelas Bibit
                      </span>
                      <span className="font-bold text-slate-800 dark:text-slate-200">{t.kelasBibit}</span>
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">
                        Kebutuhan Bibit
                      </span>
                      <span className="font-bold text-slate-800 dark:text-slate-200">
                        {formatKebutuhanRit(t.ritCD, t.ritFuso)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">
                        Alasan Sulam &amp; Pemohon
                      </span>
                      <span className="font-semibold text-slate-700 dark:text-slate-300 block">
                        {t.keterangan || '-'}
                      </span>
                      <span className="text-[10px] text-slate-400">Pemohon: {t.pemohonName || '-'}</span>
                    </div>
                  </div>

                  {t.status === 'REVISI' && t.revisionNote && (
                    <div className="p-2.5 rounded-xl bg-orange-50 dark:bg-orange-950/40 border border-orange-200 dark:border-orange-800/60 text-orange-800 dark:text-orange-300 text-[11px] font-semibold">
                      Diminta Revisi oleh <b>{t.revisionByName || 'Approver'}</b>: {t.revisionNote}
                    </div>
                  )}

                  {t.status === 'DITOLAK' && t.rejectReason && (
                    <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-rose-800 dark:text-rose-300 text-[11px] font-semibold">
                      Ditolak oleh <b>{t.rejectedByName || 'Approver'}</b>: {t.rejectReason}
                    </div>
                  )}

                  {/* Hierarchy Captions + 4 Boxes: Kasbun Wil (Diajukan) | Ka Wil & Ka Bag Planting PG (Disetujui) | Manager FE (Mengetahui) */}
                  <div className="pt-1 space-y-1">
                    <div className="hidden lg:grid lg:grid-cols-4 gap-2 text-[10.5px] font-bold text-slate-600 dark:text-slate-400 text-center">
                      <div className="col-span-1">Diajukan,</div>
                      <div className="col-span-2">Disetujui,</div>
                      <div className="col-span-1">Mengetahui,</div>
                    </div>

                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
                      {/* Kotak 1: Kasbun Wil (Tanpa tombol approve — tampilkan status diajukan/pemohon) */}
                      <div className="p-2.5 rounded-xl border text-[11px] bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60">
                        <span className="lg:hidden text-[9.5px] font-bold uppercase text-emerald-600 block mb-0.5">
                          Diajukan,
                        </span>
                        <div className="flex items-center justify-between gap-1 font-extrabold">
                          <span className="text-emerald-700 dark:text-emerald-300">Kasbun Wil</span>
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        </div>
                        <div className="mt-1 text-[10px] text-slate-600 dark:text-slate-300 font-semibold leading-tight">
                          <div className="truncate">{t.kasbunApprovedByName || t.pemohonName || '-'}</div>
                          <div className="text-slate-400">
                            {formatWibDateTime(t.kasbunApprovedAt || t.createdAt)}
                          </div>
                        </div>
                      </div>

                      {/* Kotak 2..4: Level 1 Ka Wil, Level 2 Ka Bag Planting PG, Level 3 Manager FE */}
                      {approvalStages.map((st) => {
                        const isDone = Boolean(st.approvedAt);
                        const isCurrent = !isDone && nextLevel === st.level;
                        return (
                          <div
                            key={st.level}
                            className={`p-2.5 rounded-xl border text-[11px] ${
                              isDone
                                ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60'
                                : isCurrent
                                ? 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-300 dark:border-amber-700/70'
                                : 'bg-slate-50/70 dark:bg-slate-800/30 border-slate-200 dark:border-slate-800 opacity-80'
                            }`}
                          >
                            <span className="lg:hidden text-[9.5px] font-bold uppercase text-slate-400 block mb-0.5">
                              {st.level === 3 ? 'Mengetahui,' : 'Disetujui,'}
                            </span>
                            <div className="flex items-center justify-between gap-1 font-extrabold">
                              <span
                                className={
                                  isDone
                                    ? 'text-emerald-700 dark:text-emerald-300'
                                    : isCurrent
                                    ? 'text-amber-700 dark:text-amber-300'
                                    : 'text-slate-500 dark:text-slate-400'
                                }
                              >
                                Level {st.level} • {st.label}
                              </span>
                              {isDone ? (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              ) : isCurrent ? (
                                <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                              ) : (
                                <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              )}
                            </div>

                            {isDone ? (
                              <div className="mt-1 text-[10px] text-slate-600 dark:text-slate-300 font-semibold leading-tight">
                                <div className="truncate">{st.approvedBy || '-'}</div>
                                <div className="text-slate-400">{formatWibDateTime(st.approvedAt)}</div>
                              </div>
                            ) : (
                              <div className="mt-1 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                                {t.status === 'DITOLAK'
                                  ? 'Order Ditolak'
                                  : isCurrent
                                  ? st.level === 3
                                    ? 'Menunggu Diketahui'
                                    : 'Menunggu Persetujuan'
                                  : 'Menunggu Tahap Sebelumnya'}
                              </div>
                            )}

                            {/* Poin 8: Link Form Cetak di kotak Manager FE sebagai bentuk mengetahui */}
                            {st.level === 3 && (
                              <div className="mt-1.5 pt-1 border-t border-slate-200/70 dark:border-slate-700/60">
                                <button
                                  type="button"
                                  onClick={() => openTicketPreview(t)}
                                  className="inline-flex items-center gap-1 text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300 hover:underline cursor-pointer"
                                >
                                  <Printer className="w-3 h-3 shrink-0" />
                                  <span>Lihat Form Cetak (Mengetahui)</span>
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Action Footer (Approve + Tolak + Revisi) */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      {t.status === 'DITOLAK' ? (
                        <span className="text-rose-700 dark:text-rose-400 font-bold">
                          Tiket Ditolak — Proses approval dihentikan
                        </span>
                      ) : nextLevel === 3 ? (
                        <span>
                          <span className="text-emerald-700 dark:text-emerald-400 font-bold">
                            Approved oleh Ka Wil &amp; Ka Bag Planting PG (Aktif di Monitoring Sulam)
                          </span>{' '}
                          • Tahap berikutnya:{' '}
                          <b className="text-slate-800 dark:text-slate-200">
                            Mengetahui ({PIC_ROLE_META[LEVEL_TO_ROLE[3]].label})
                          </b>
                        </span>
                      ) : nextLevel ? (
                        <span>
                          Tahap berikutnya:{' '}
                          <b className="text-slate-800 dark:text-slate-200">
                            Level {nextLevel} ({PIC_ROLE_META[LEVEL_TO_ROLE[nextLevel]].label}
                            {nextLevel === 1 && t.wilayah ? ` ${t.wilayah}` : ''})
                          </b>
                        </span>
                      ) : (
                        <span className="text-emerald-700 dark:text-emerald-400 font-bold">
                          Approval &amp; Diketahui lengkap — Data order aktif di Monitoring Sulam
                        </span>
                      )}
                    </div>

                    {nextLevel && t.status !== 'DITOLAK' && (
                      <div className="flex flex-wrap items-center gap-2">
                        {approvalCheck.allowed ? (
                          <>
                            {/* Tombol Tolak untuk Ka Wil, Ka Bag Planting PG, dan Manager FE */}
                            {(nextLevel === 1 || nextLevel === 2 || nextLevel === 3 || isSuperOrAdmin) && (
                              <button
                                type="button"
                                disabled={actionLoadingId === t.id}
                                onClick={() => {
                                  setDecisionModal({ ticket: t, level: nextLevel, action: 'TOLAK' });
                                  setDecisionReason('');
                                }}
                                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 dark:bg-rose-950/40 dark:hover:bg-rose-900/50 dark:text-rose-300 dark:border-rose-800 text-xs font-extrabold cursor-pointer transition-all"
                              >
                                <Ban className="w-3.5 h-3.5" />
                                <span>Tolak</span>
                              </button>
                            )}

                            {/* Tombol Revisi untuk Ka Wil, Ka Bag Planting PG, dan Manager FE (mengembalikan ke tahap sebelumnya) */}
                            <button
                              type="button"
                              disabled={actionLoadingId === t.id}
                              onClick={() => {
                                setDecisionModal({ ticket: t, level: nextLevel, action: 'REVISI' });
                                setDecisionReason('');
                              }}
                              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-orange-50 hover:bg-orange-100 text-orange-700 border border-orange-200 dark:bg-orange-950/40 dark:hover:bg-orange-900/50 dark:text-orange-300 dark:border-orange-800 text-xs font-extrabold cursor-pointer transition-all"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>Revisi</span>
                            </button>

                            <button
                              type="button"
                              disabled={actionLoadingId === t.id}
                              onClick={() => handleActionLevel(t, nextLevel, 'APPROVE')}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer shadow-xs transition-all"
                            >
                              {actionLoadingId === t.id ? (
                                <>
                                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                                  <span>Memproses...</span>
                                </>
                              ) : (
                                <>
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>
                                    {nextLevel === 3
                                      ? `Mengetahui (${PIC_ROLE_META[LEVEL_TO_ROLE[nextLevel]].label})`
                                      : `Approve Level ${nextLevel} (${PIC_ROLE_META[LEVEL_TO_ROLE[nextLevel]].label})`}
                                  </span>
                                </>
                              )}
                            </button>
                          </>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-[11px] font-bold border border-slate-200 dark:border-slate-700">
                            <Clock className="w-3.5 h-3.5" />
                            <span>
                              {approvalCheck.reason || `Menunggu ${PIC_ROLE_META[LEVEL_TO_ROLE[nextLevel]].label}`}
                            </span>
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* SHARED MODAL FORM CETAK */}
      <SulamPrintFormModal
        isOpen={isPreviewModalOpen}
        onClose={() => setIsPreviewModalOpen(false)}
        doc={activeFormDoc}
      />

      {/* MODAL ALASAN TOLAK / REVISI */}
      {decisionModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in"
          onClick={() => !actionLoadingId && setDecisionModal(null)}
        >
          <div
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl max-w-md w-full p-5 space-y-4 animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                {decisionModal.action === 'TOLAK' ? (
                  <Ban className="w-4 h-4 text-rose-600" />
                ) : (
                  <RotateCcw className="w-4 h-4 text-orange-600" />
                )}
                <span>
                  {decisionModal.action === 'TOLAK'
                    ? `Tolak Order (${decisionModal.ticket.nomorTiket})`
                    : `Kembalikan Revisi (${decisionModal.ticket.nomorTiket})`}
                </span>
              </h3>
              <button
                type="button"
                disabled={Boolean(actionLoadingId)}
                onClick={() => setDecisionModal(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <p className="text-slate-600 dark:text-slate-300">
                {decisionModal.action === 'TOLAK'
                  ? `Menolak order untuk lokasi ${decisionModal.ticket.lokasi} (${decisionModal.ticket.wilayah || '-'}).`
                  : decisionModal.level === 3
                  ? 'Order akan dikembalikan ke Ka Bag Planting PG (Level 2) untuk direvisi.'
                  : decisionModal.level === 2
                  ? 'Order akan dikembalikan ke Ka Wil (Level 1) untuk direvisi.'
                  : 'Order ditandai Revisi pada tahap Level 1 (Ka Wil).'}
              </p>
              <label className="block font-bold text-slate-700 dark:text-slate-300">
                Catatan / Alasan {decisionModal.action === 'TOLAK' ? 'Penolakan' : 'Revisi'}
              </label>
              <textarea
                rows={3}
                value={decisionReason}
                onChange={(e) => setDecisionReason(e.target.value)}
                placeholder="Tuliskan alasan atau poin revisi..."
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                disabled={Boolean(actionLoadingId)}
                onClick={() => setDecisionModal(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={Boolean(actionLoadingId)}
                onClick={() =>
                  handleActionLevel(
                    decisionModal.ticket,
                    decisionModal.level,
                    decisionModal.action,
                    decisionReason
                  )
                }
                className={`px-4 py-2 rounded-xl text-xs font-bold text-white cursor-pointer ${
                  decisionModal.action === 'TOLAK'
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-orange-600 hover:bg-orange-700'
                } disabled:opacity-50`}
              >
                {actionLoadingId
                  ? 'Memproses...'
                  : decisionModal.action === 'TOLAK'
                  ? 'Konfirmasi Tolak'
                  : 'Kirim Revisi'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL EDIT TIKET */}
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
                <span>Edit Order Sulam ({editingTicket.nomorTiket})</span>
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
                  <input
                    type="text"
                    value={editForm.lokasi}
                    onChange={(e) => handleEditLokasiChange(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-slate-900 dark:text-slate-100 uppercase"
                    required
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Wilayah</label>
                  <input
                    type="text"
                    value={editForm.wilayah}
                    onChange={(e) => setEditForm((prev) => ({ ...prev, wilayah: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Usia Tanaman</label>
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
                    accent="emerald"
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
                    accent="emerald"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  disabled={isEditSaving}
                  onClick={() => setEditingTicket(null)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isEditSaving}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                >
                  {isEditSaving ? 'Menyimpan...' : 'Simpan Perubahan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <DeleteConfirmationModal
        isOpen={Boolean(deletingTicket)}
        title="Hapus Order Sulam?"
        message={
          deletingTicket
            ? `Anda yakin ingin menghapus order ${deletingTicket.nomorTiket} untuk lokasi ${deletingTicket.lokasi}?`
            : ''
        }
        onConfirm={handleConfirmDelete}
        onClose={() => setDeletingTicket(null)}
        isDeleting={isDeletingTicket}
      />
    </div>
  );
}
