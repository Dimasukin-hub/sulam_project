'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  CheckSquare,
  Clock,
  Filter,
  Info,
  Layers,
  Pencil,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import DeleteConfirmationModal from '@/components/DeleteConfirmationModal';
import SulamSelectDropdown from '@/components/sulam/SulamSelectDropdown';
import { KETERANGAN_SULAM_OPTIONS } from '@/components/sulam/FormOrderSulamView';

const KELAS_BIBIT_OPTIONS = [
  'No. 0+ Panjang',
  'No. 0 Pangkas 60cm',
  'No. 1 Panjang',
  'No. 1 Pangkas Prod',
  'No. 2 Panjang',
  'No. 2 Pangkas Prod',
  'No. 3 Pangkas Prod',
  'No. 2 / 3 Crown',
  'No. 4 Crown',
];

const WILAYAH_OPTIONS = ['ALL', 'AW01', 'AW02', 'AW03', 'AW04', 'AW05', 'AW06', 'AW07'];

const PIC_ROLE_META: Record<
  string,
  { level: 1 | 2 | 3 | 4; label: string; shortLabel: string; signatureTitle: string }
> = {
  kasbun_wil: {
    level: 1,
    label: 'Kasbun Wil',
    shortLabel: 'Level 1 • Kasbun Wil',
    signatureTitle: 'Diajukan,',
  },
  ka_div_wil: {
    level: 2,
    label: 'Ka Div Wil',
    shortLabel: 'Level 2 • Ka Div Wil',
    signatureTitle: 'Disetujui,',
  },
  ka_bag_planting_pg: {
    level: 3,
    label: 'Ka Bag Planting PG',
    shortLabel: 'Level 3 • Ka Bag Planting PG',
    signatureTitle: 'Disetujui,',
  },
  manager_pm: {
    level: 4,
    label: 'Manager PM',
    shortLabel: 'Level 4 • Manager PM',
    signatureTitle: 'Diketahui,',
  },
};

const LEVEL_TO_ROLE: Record<1 | 2 | 3 | 4, string> = {
  1: 'kasbun_wil',
  2: 'ka_div_wil',
  3: 'ka_bag_planting_pg',
  4: 'manager_pm',
};

const APPROVAL_FILTER_STORAGE_KEY = 'sulam_approval_order_filters_v1';

interface PicUserOption {
  id: number;
  name: string;
  username: string;
  role: string;
  wilayah: string | null;
}

interface GeneratedFormDoc {
  lokasi: string;
  wilayah: string;
  usiaDisplay: string;
  kelasBibit: string;
  ritCD: number;
  ritFuso: number;
  keterangan: string;
  dateStr: string;
  kasbunApprovedByName?: string | null;
  kaDivApprovedByName?: string | null;
  kaBagPlantingApprovedByName?: string | null;
  managerPmApprovedByName?: string | null;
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

  // Data & Stats
  const [tickets, setTickets] = useState<any[]>([]);
  const [stats, setStats] = useState<{
    total: number;
    diajukan: number;
    prosesApproval: number;
    approved: number;
  }>({ total: 0, diajukan: 0, prosesApproval: 0, approved: 0 });
  const [picUsers, setPicUsers] = useState<PicUserOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoadingId, setActionLoadingId] = useState<number | null>(null);
  const [bannerMessage, setBannerMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Filters (dipulihkan & disimpan di sessionStorage agar tidak reset saat pindah menu)
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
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
      // Abaikan JSON error dari storage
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
      // Abaikan storage quota error
    }
  }, [search, statusFilter, wilayahFilter, picRoleFilter, picWilayahFilter, selectedSignatureValue, unapprovedOnly]);

  // Preview Form Cetak modal
  const [isPreviewModalOpen, setIsPreviewModalOpen] = useState(false);
  const [activeFormDoc, setActiveFormDoc] = useState<GeneratedFormDoc | null>(null);

  // Edit & Delete modal
  const [editingTicket, setEditingTicket] = useState<any | null>(null);
  const [editForm, setEditForm] = useState({
    lokasi: '',
    wilayah: '',
    usiaVal: null as number | null,
    usiaDisplay: '',
    kelasBibit: 'No. 0+ Panjang',
    ritCD: 0 as number | '',
    ritFuso: 0 as number | '',
    keterangan: 'Pangkas Produksi',
  });
  const [isEditSaving, setIsEditSaving] = useState(false);
  const [deletingTicket, setDeletingTicket] = useState<any | null>(null);
  const [isDeletingTicket, setIsDeletingTicket] = useState(false);

  const getIndonesianDateString = (dateObj = new Date()) => {
    const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    return `${days[dateObj.getDay()]}, ${dateObj.getDate()} ${months[dateObj.getMonth()]} ${dateObj.getFullYear()}`;
  };

  const formatKebutuhanRit = (cd: number, fuso: number) => {
    const parts: string[] = [];
    if (cd > 0) parts.push(`${cd} Rit CD`);
    if (fuso > 0) parts.push(`${fuso} Rit Fuso`);
    return parts.length > 0 ? parts.join(' & ') : '-';
  };

  const formatWibDateTime = (iso?: string | null) => {
    if (!iso) return '-';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '-';
    return d.toLocaleDateString('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const fetchTickets = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.append('search', search.trim());
      if (statusFilter && statusFilter !== 'ALL') params.append('status', statusFilter);
      if (wilayahFilter && wilayahFilter !== 'ALL') params.append('wilayah', wilayahFilter);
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
  }, [search, statusFilter, wilayahFilter, picRoleFilter, picWilayahFilter, unapprovedOnly]);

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

  // Options untuk Dropdown Nama Signature (kombinasi user terdaftar + fallback nama peran PIC)
  const signatureFilterOptions = useMemo(() => {
    const opts: Array<{ value: string; label: string; role: string; wilayah: string }> = [
      { value: '', label: 'Semua Nama Signature / PIC', role: '', wilayah: '' },
      { value: 'ROLE::kasbun_wil', label: 'Kasbun Wil (Semua Wilayah)', role: 'kasbun_wil', wilayah: '' },
      { value: 'ROLE::ka_div_wil', label: 'Ka Div Wil (Semua Wilayah)', role: 'ka_div_wil', wilayah: '' },
      { value: 'ROLE::ka_bag_planting_pg', label: 'Ka Bag Planting PG', role: 'ka_bag_planting_pg', wilayah: '' },
      { value: 'ROLE::manager_pm', label: 'Manager PM', role: 'manager_pm', wilayah: '' },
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
    if (roleVal !== 'kasbun_wil' && roleVal !== 'ka_div_wil') {
      setPicWilayahFilter('');
    }
    setUnapprovedOnly(true);
  };

  const handleFilterMyTasks = () => {
    if (!PIC_ROLE_META[userRole]) return;
    setPicRoleFilter(userRole);
    setPicWilayahFilter(userRole === 'kasbun_wil' || userRole === 'ka_div_wil' ? userWilayah : '');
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
    setUnapprovedOnly(true);
  };

  const hasDropdownFilter =
    wilayahFilter !== 'ALL' ||
    Boolean(picRoleFilter) ||
    Boolean(selectedSignatureValue) ||
    Boolean(picWilayahFilter);

  const getNextApprovalLevel = (t: any): 1 | 2 | 3 | 4 | null => {
    const st = String(t.status || '').toUpperCase();
    if (['APPROVED', 'ANTRIAN', 'REAL_DROP', 'REAL_TANAM', 'CLOSE'].includes(st)) {
      return null;
    }
    if (!t.kasbunApprovedAt) return 1;
    if (!t.kaDivApprovedAt) return 2;
    if (!t.kaBagPlantingApprovedAt) return 3;
    if (!t.managerPmApprovedAt) return 4;
    return null;
  };

  const canUserApproveNextLevel = (t: any, nextLevel: 1 | 2 | 3 | 4 | null) => {
    if (!nextLevel || isApprovalViewOnly || !canEditApproval) return { allowed: false, reason: '' };
    if (isSuperOrAdmin) return { allowed: true, reason: '' };

    const requiredRole = LEVEL_TO_ROLE[nextLevel];
    if (userRole !== requiredRole) {
      return {
        allowed: false,
        reason: `Menunggu ${PIC_ROLE_META[requiredRole].label}`,
      };
    }

    if ((nextLevel === 1 || nextLevel === 2) && userWilayah) {
      const ticketWil = String(t.wilayah || '').trim().toUpperCase();
      if (ticketWil && ticketWil !== userWilayah) {
        return {
          allowed: false,
          reason: `Khusus wilayah ${ticketWil}`,
        };
      }
    }

    return { allowed: true, reason: '' };
  };

  const handleApproveLevel = async (t: any, level: 1 | 2 | 3 | 4) => {
    try {
      setActionLoadingId(t.id);
      setBannerMessage(null);
      const res = await fetch('/api/sulam/form-order', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: t.id,
          level,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setBannerMessage({ type: 'error', text: json.message || 'Gagal melakukan approval order.' });
        return;
      }
      setBannerMessage({ type: 'success', text: json.message || 'Approval berhasil disimpan.' });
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

  const openEditModal = (t: any) => {
    setEditingTicket(t);
    setEditForm({
      lokasi: t.lokasi || '',
      wilayah: t.wilayah || '',
      usiaVal: t.usia !== null && t.usia !== undefined ? Number(t.usia) : null,
      usiaDisplay: t.usia !== null && t.usia !== undefined ? `${t.usia} Bulan` : '',
      kelasBibit: t.kelasBibit || 'No. 0+ Panjang',
      ritCD: t.ritCD ?? 0,
      ritFuso: t.ritFuso ?? 0,
      keterangan: t.keterangan || 'Pangkas Produksi',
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
        setEditForm((prev) => ({
          ...prev,
          wilayah: d.wilayah || prev.wilayah,
          usiaVal: d.usia !== undefined ? d.usia : prev.usiaVal,
          usiaDisplay: d.usia !== null && d.usia !== undefined ? `${d.usia} Bulan` : prev.usiaDisplay,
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
          ritFuso: Number(editForm.ritFuso) || 0,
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
              Alur approval 4 tingkat: Kasbun Wil → Ka Div Wil → Ka Bag Planting PG → Manager PM. Setelah disetujui Manager PM (Approved), order otomatis masuk ke tabel Monitoring Sulam.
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
            Total seluruh tiket order yang masuk ({stats.diajukan || 0} Submitted baru)
          </p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('PROSES_APPROVAL')}
          className={`text-left p-5 rounded-2xl border transition-all cursor-pointer ${
            statusFilter === 'PROSES_APPROVAL' || statusFilter === 'DIAJUKAN'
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
            Submitted: {stats.diajukan || 0} • Proses Approved: {stats.prosesApproval || 0}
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
            Disetujui penuh (Level 1–4) &amp; masuk Monitoring Sulam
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

      {/* FILTER BAR: STATUS + WILAYAH + PIC ROLE & NAMA SIGNATURE */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-emerald-600" />
            <h2 className="text-sm font-black text-slate-900 dark:text-white">
              Filter Order &amp; PIC Signature Approval
            </h2>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto text-[11px] font-bold py-0.5">
            {[
              { id: 'ALL', label: 'Semua' },
              { id: 'DIAJUKAN', label: 'Submitted' },
              { id: 'PROSES_APPROVAL', label: 'Proses Approved' },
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

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          {/* Search */}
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
                  aria-label="Hapus pencarian"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer transition-colors"
                >
                  <XCircle className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* Wilayah Order */}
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

          {/* Filter Role PIC Approval */}
          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
              PIC Approval
            </label>
            <SulamSelectDropdown
              value={picRoleFilter}
              options={[
                { value: '', label: 'Semua PIC Approval' },
                { value: 'kasbun_wil', label: 'Kasbun Wil' },
                { value: 'ka_div_wil', label: 'Ka Div Wil' },
                { value: 'ka_bag_planting_pg', label: 'Ka Bag Planting PG' },
                { value: 'manager_pm', label: 'Manager PM' },
              ]}
              onChange={handlePicRoleChange}
            />
          </div>

          {/* Filter Nama Signature (PIC) */}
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

        {/* Sub-filter khusus PIC Wilayah + Belum Diapprove */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            {(picRoleFilter === 'kasbun_wil' || picRoleFilter === 'ka_div_wil') && (
              <div className="flex items-center gap-1.5 text-xs">
                <span className="font-bold text-slate-600 dark:text-slate-400">Wilayah PIC:</span>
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
                Reset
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
              const stages = [
                {
                  level: 1 as const,
                  label: 'Kasbun Wil',
                  approvedBy: t.kasbunApprovedByName,
                  approvedAt: t.kasbunApprovedAt,
                },
                {
                  level: 2 as const,
                  label: 'Ka Div Wil',
                  approvedBy: t.kaDivApprovedByName,
                  approvedAt: t.kaDivApprovedAt,
                },
                {
                  level: 3 as const,
                  label: 'Ka Bag Planting PG',
                  approvedBy: t.kaBagPlantingApprovedByName,
                  approvedAt: t.kaBagPlantingApprovedAt,
                },
                {
                  level: 4 as const,
                  label: 'Manager PM',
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
                        onClick={() => {
                          setActiveFormDoc({
                            lokasi: t.lokasi,
                            wilayah: t.wilayah || '',
                            usiaDisplay:
                              t.usia !== null && t.usia !== undefined ? `${t.usia} Bulan` : '',
                            kelasBibit: t.kelasBibit,
                            ritCD: t.ritCD || 0,
                            ritFuso: t.ritFuso || 0,
                            keterangan: t.keterangan || '',
                            dateStr: getIndonesianDateString(new Date(t.createdAt)),
                            kasbunApprovedByName: t.kasbunApprovedByName,
                            kaDivApprovedByName: t.kaDivApprovedByName,
                            kaBagPlantingApprovedByName: t.kaBagPlantingApprovedByName,
                            managerPmApprovedByName: t.managerPmApprovedByName,
                          });
                          setIsPreviewModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 dark:bg-slate-800 dark:hover:bg-emerald-950/60 dark:text-slate-300 dark:hover:text-emerald-400 text-[11px] font-bold transition-colors cursor-pointer border border-slate-200 dark:border-slate-700"
                      >
                        <Printer className="w-3 h-3" /> Form Cetak
                      </button>

                      {canEditTicket && (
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
                        {t.lokasi}{' '}
                        <span className="text-slate-400 font-normal">({t.wilayah || '-'})</span>
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">
                        Usia Tanaman
                      </span>
                      <span className="font-bold text-emerald-600 dark:text-emerald-400">
                        {t.usia !== null && t.usia !== undefined ? `${t.usia} Bulan` : '-'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">
                        Kelas Bibit
                      </span>
                      <span className="font-bold text-slate-800 dark:text-slate-200">
                        {t.kelasBibit}
                      </span>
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
                        Keterangan &amp; Pemohon
                      </span>
                      <span className="font-semibold text-slate-700 dark:text-slate-300 block">
                        {t.keterangan || '-'}
                      </span>
                      <span className="text-[10px] text-slate-400">
                        Pemohon: {t.pemohonName || '-'}
                      </span>
                    </div>
                  </div>

                  {/* 4-Level Hierarchical Approval Stepper */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 pt-1">
                    {stages.map((st) => {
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
                              : 'bg-slate-50/70 dark:bg-slate-800/30 border-slate-200 dark:border-slate-800 opacity-75'
                          }`}
                        >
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
                              {st.level}. {st.label}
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
                              {isCurrent ? 'Menunggu Persetujuan' : 'Menunggu Tahap Sebelumnya'}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Action Footer (Hanya Approval Bertingkat — Berhenti di Approved) */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      {nextLevel ? (
                        <span>
                          Tahap berikutnya:{' '}
                          <b className="text-slate-800 dark:text-slate-200">
                            Level {nextLevel} ({PIC_ROLE_META[LEVEL_TO_ROLE[nextLevel]].label}
                            {(nextLevel === 1 || nextLevel === 2) && t.wilayah
                              ? ` ${t.wilayah}`
                              : ''}
                            )
                          </b>
                        </span>
                      ) : (
                        <span className="text-emerald-700 dark:text-emerald-400 font-bold">
                          Semua 4 level approval selesai — Data order aktif di Monitoring Sulam
                        </span>
                      )}
                    </div>

                    {nextLevel && (
                      <div className="flex items-center gap-2">
                        {approvalCheck.allowed ? (
                          <button
                            type="button"
                            disabled={actionLoadingId === t.id}
                            onClick={() => handleApproveLevel(t, nextLevel)}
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
                                  Approve Level {nextLevel} (
                                  {PIC_ROLE_META[LEVEL_TO_ROLE[nextLevel]].label})
                                </span>
                              </>
                            )}
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-[11px] font-bold border border-slate-200 dark:border-slate-700">
                            <Clock className="w-3.5 h-3.5" />
                            <span>
                              {approvalCheck.reason ||
                                `Menunggu ${PIC_ROLE_META[LEVEL_TO_ROLE[nextLevel]].label}`}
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

      {/* MODAL PREVIEW & CETAK DOKUMEN F/NS/PLT/PL.06 */}
      {isPreviewModalOpen && activeFormDoc && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl shadow-2xl max-w-5xl w-full my-auto overflow-hidden border border-slate-200">
            <div className="no-print flex items-center justify-between px-6 py-4 bg-slate-100 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <Printer className="w-5 h-5 text-emerald-600" />
                <h3 className="text-sm font-bold text-slate-800">
                  Pratinjau Dokumen Cetak Form Order Bibit Sulam (F/NS/PLT/PL.06)
                </h3>
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs shadow-xs transition-colors cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>Cetak / Simpan PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsPreviewModalOpen(false)}
                  className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
                  title="Tutup Pratinjau"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-6 sm:p-10 bg-white text-black overflow-x-auto">
              <div
                id="printable-form-order"
                className="min-w-[760px] mx-auto bg-white text-black font-sans leading-tight"
              >
                <div className="border-2 border-black grid grid-cols-12 items-center">
                  <div className="col-span-4 p-2.5 flex items-center gap-2.5 border-r-2 border-black h-full">
                    <img
                      src="/assets/Logo GGP.png"
                      alt="Logo Great Giant Pineapple"
                      className="w-12 h-12 object-contain shrink-0"
                    />
                    <div>
                      <div className="text-[12px] font-black uppercase tracking-tight leading-tight">
                        PT. GREAT GIANT PINEAPPLE
                      </div>
                      <div className="text-[10px] font-semibold text-slate-800 leading-tight">
                        Plantation Group Dept
                      </div>
                    </div>
                  </div>

                  <div className="col-span-5 p-2.5 text-center border-r-2 border-black h-full flex items-center justify-center">
                    <h2 className="text-[13px] sm:text-[14px] font-black tracking-wider uppercase text-black">
                      FORM ORDER BIBIT UNTUK SULAM
                    </h2>
                  </div>

                  <div className="col-span-3 text-[9.5px] h-full flex flex-col justify-center divide-y divide-black">
                    <div className="flex px-2 py-0.5">
                      <span className="w-20 font-bold">No. Dokumen</span>
                      <span className="font-mono font-bold">: F/NS/PLT/PL.06</span>
                    </div>
                    <div className="flex px-2 py-0.5">
                      <span className="w-20 font-bold">Rev</span>
                      <span className="font-mono">: 0</span>
                    </div>
                    <div className="flex px-2 py-0.5">
                      <span className="w-20 font-bold">Page</span>
                      <span className="font-mono">: 1 of 1</span>
                    </div>
                    <div className="flex px-2 py-0.5">
                      <span className="w-20 font-bold">Date Issue</span>
                      <span className="font-mono">: </span>
                    </div>
                  </div>
                </div>

                <table className="w-full border-collapse border-2 border-black border-t-0 text-[11px] text-black">
                  <thead>
                    <tr className="bg-slate-100 text-center font-bold border-b-2 border-black">
                      <th className="border border-black px-1.5 py-2 w-9">No</th>
                      <th className="border border-black px-2 py-2 w-14">Wilayah</th>
                      <th className="border border-black px-2 py-2 w-16">Lokasi</th>
                      <th className="border border-black px-2 py-2 w-16">Plot</th>
                      <th className="border border-black px-2 py-2 w-20">Luas Sulam</th>
                      <th className="border border-black px-2 py-2 w-32">Kelas Bibit</th>
                      <th className="border border-black px-2 py-2 w-36">Kebutuhan Bibit (rit)</th>
                      <th className="border border-black px-2 py-2 w-28">Umur Tanaman</th>
                      <th className="border border-black px-3 py-2">Keterangan</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Array.from({ length: 10 }).map((_, idx) => {
                      const rowNo = idx + 1;
                      const isFilled = idx === 0;
                      return (
                        <tr key={`approval-form-row-${rowNo}`} className="h-8 border-b border-black">
                          <td className="border border-black text-center font-bold px-1">{rowNo}</td>
                          <td className="border border-black text-center font-semibold px-1">
                            {isFilled ? activeFormDoc.wilayah || '' : ''}
                          </td>
                          <td className="border border-black text-center font-black px-1">
                            {isFilled ? activeFormDoc.lokasi || '' : ''}
                          </td>
                          <td className="border border-black text-center px-1"></td>
                          <td className="border border-black text-center px-1"></td>
                          <td className="border border-black text-center font-medium px-1">
                            {isFilled ? activeFormDoc.kelasBibit || '' : ''}
                          </td>
                          <td className="border border-black text-center font-bold px-1">
                            {isFilled ? formatKebutuhanRit(activeFormDoc.ritCD, activeFormDoc.ritFuso) : ''}
                          </td>
                          <td className="border border-black text-center px-1">
                            {isFilled ? activeFormDoc.usiaDisplay || '' : ''}
                          </td>
                          <td className="border border-black text-center px-2 text-[10.5px]">
                            {isFilled ? activeFormDoc.keterangan || '' : ''}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>

                <div className="mt-5 text-right text-[11px] font-medium pr-4">
                  <span>Terbanggi Besar, {activeFormDoc.dateStr}</span>
                </div>

                <div className="grid grid-cols-4 gap-6 mt-6 text-center text-[11px]">
                  <div className="flex flex-col items-center">
                    <span className="font-medium text-slate-800">Diajukan,</span>
                    <div className="h-16 w-full flex flex-col items-center justify-center">
                      {activeFormDoc.kasbunApprovedByName && (
                        <span className="text-[10px] font-bold text-emerald-700 border border-emerald-600 px-2 py-0.5 rounded">
                          {activeFormDoc.kasbunApprovedByName}
                        </span>
                      )}
                    </div>
                    <div className="border-b border-black w-32 sm:w-36 mb-1"></div>
                    <span className="font-bold text-slate-900">Kasbun Wil</span>
                  </div>

                  <div className="flex flex-col items-center">
                    <span className="font-medium text-slate-800">Disetujui,</span>
                    <div className="h-16 w-full flex flex-col items-center justify-center">
                      {activeFormDoc.kaDivApprovedByName && (
                        <span className="text-[10px] font-bold text-emerald-700 border border-emerald-600 px-2 py-0.5 rounded">
                          {activeFormDoc.kaDivApprovedByName}
                        </span>
                      )}
                    </div>
                    <div className="border-b border-black w-32 sm:w-36 mb-1"></div>
                    <span className="font-bold text-slate-900">Ka Div Wil</span>
                  </div>

                  <div className="flex flex-col items-center">
                    <span className="font-medium text-slate-800">Disetujui,</span>
                    <div className="h-16 w-full flex flex-col items-center justify-center">
                      {activeFormDoc.kaBagPlantingApprovedByName && (
                        <span className="text-[10px] font-bold text-emerald-700 border border-emerald-600 px-2 py-0.5 rounded">
                          {activeFormDoc.kaBagPlantingApprovedByName}
                        </span>
                      )}
                    </div>
                    <div className="border-b border-black w-32 sm:w-36 mb-1"></div>
                    <span className="font-bold text-slate-900">Ka Bag Planting PG</span>
                  </div>

                  <div className="flex flex-col items-center">
                    <span className="font-medium text-slate-800">Diketahui,</span>
                    <div className="h-16 w-full flex flex-col items-center justify-center">
                      {activeFormDoc.managerPmApprovedByName && (
                        <span className="text-[10px] font-bold text-emerald-700 border border-emerald-600 px-2 py-0.5 rounded">
                          {activeFormDoc.managerPmApprovedByName}
                        </span>
                      )}
                    </div>
                    <div className="border-b border-black w-32 sm:w-36 mb-1"></div>
                    <span className="font-bold text-slate-900">Manager PM</span>
                  </div>
                </div>
              </div>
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
              <div className="grid grid-cols-2 gap-3">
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
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Usia Tanaman</label>
                  <input
                    type="text"
                    value={editForm.usiaDisplay}
                    readOnly
                    className="w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 font-semibold text-slate-600 dark:text-slate-300 cursor-not-allowed"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Kelas Bibit *</label>
                  <SulamSelectDropdown
                    value={editForm.kelasBibit}
                    options={KELAS_BIBIT_OPTIONS}
                    onChange={(val) => setEditForm((prev) => ({ ...prev, kelasBibit: val }))}
                    placeholder="Pilih Kelas Bibit"
                    accent="emerald"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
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
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Rit Fuso</label>
                  <input
                    type="number"
                    min="0"
                    value={editForm.ritFuso}
                    onChange={(e) =>
                      setEditForm((prev) => ({
                        ...prev,
                        ritFuso: e.target.value === '' ? '' : Math.max(0, parseInt(e.target.value, 10) || 0),
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Keterangan</label>
                <SulamSelectDropdown
                  value={editForm.keterangan}
                  options={KETERANGAN_SULAM_OPTIONS}
                  onChange={(val) => setEditForm((prev) => ({ ...prev, keterangan: val }))}
                  placeholder="Pilih Keterangan"
                  accent="emerald"
                />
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
