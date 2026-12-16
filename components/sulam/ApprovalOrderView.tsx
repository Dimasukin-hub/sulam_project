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
  FileWarning,
  Link2,
} from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import SulamSelectDropdown from '@/components/sulam/SulamSelectDropdown';
import SulamPeriodPicker from '@/components/sulam/SulamPeriodPicker';
import SulamPrintFormModal, { GeneratedFormDoc } from '@/components/sulam/SulamPrintFormModal';
import SulamExceptionLetterModal, { ExceptionLetterDoc } from '@/components/sulam/SulamExceptionLetterModal';
import SulamTicketItemsDisplay, { buildSulamPrintDocFromTicket } from '@/components/sulam/SulamTicketItemsDisplay';
import SulamEditTicketModal from '@/components/sulam/SulamEditTicketModal';
import DeleteConfirmationModal from '@/components/DeleteConfirmationModal';
import { extractElWilayahList } from '@/lib/sulamExceptionHelper';
import {
  ALASAN_SULAM_OPTIONS,
  formatOrderDateIndoLong,
  SPEK_BIBIT_STANDARD_OPTIONS,
  SulamPeriodRange,
} from '@/lib/sulamClassOptions';
import {
  extractTicketWilayahList,
  parseSulamTicketItems,
} from '@/lib/sulamTicketItems';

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
  manajer_fm: {
    level: 3,
    label: 'Manager FM',
    shortLabel: 'Level 3 • Manager FM',
    signatureTitle: 'Mengetahui,',
  },
  manajer_fe: {
    level: 3,
    label: 'Manager FM',
    shortLabel: 'Level 3 • Manager FM',
    signatureTitle: 'Mengetahui,',
  },
};

const LEVEL_TO_ROLE: Record<1 | 2 | 3, string> = {
  1: 'kepala_wilayah',
  2: 'ka_bag_planting_pg',
  3: 'manajer_fm',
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
  const { user, canEditMenuAccess, isMenuViewOnlyAccess } = useAuth();
  const canEditApproval = canEditMenuAccess('sulam', 'approval_order');
  const isApprovalViewOnly = isMenuViewOnlyAccess('sulam', 'approval_order');
  const userRole = String(user?.role || '').trim().toLowerCase();
  const userWilayah = user?.wilayah ? String(user.wilayah).trim().toUpperCase() : '';
  const isSuperOrAdmin = userRole === 'super_admin' || userRole === 'admin';
  const canActApproval = userRole === 'super_admin' || (canEditApproval && !isApprovalViewOnly);
  const canEditTicket = userRole === 'super_admin' || (userRole === 'admin' && canActApproval);
  const canDeleteTicket = canEditTicket;
  const isKasbunWil = userRole === 'kasbun_wil';
  const lockedWilayah = !isSuperOrAdmin && userWilayah && userWilayah !== 'ALL' ? userWilayah : '';

  // Data & Stats
  const [tickets, setTickets] = useState<any[]>([]);
  const [elDocs, setElDocs] = useState<any[]>([]);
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
      const ticketFromUrl = new URLSearchParams(window.location.search).get('ticket')?.trim();
      if (ticketFromUrl) {
        setSearch(ticketFromUrl);
        setStatusFilter('ALL');
        setWilayahFilter('ALL');
        setPeriodRange(null);
        setPicRoleFilter('');
        setPicWilayahFilter('');
        setSelectedSignatureValue('');
        setUnapprovedOnly(false);
        return;
      }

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
  const [elModalState, setElModalState] = useState<{
    isOpen: boolean;
    mode: 'create' | 'edit' | 'preview';
    doc: ExceptionLetterDoc | null;
  }>({ isOpen: false, mode: 'preview', doc: null });

  // Tolak / Revisi modal
  const [decisionModal, setDecisionModal] = useState<{
    ticket: any;
    level: 1 | 2 | 3;
    action: 'TOLAK' | 'REVISI';
    docType?: 'ORDER' | 'EL';
  } | null>(null);
  const [decisionReason, setDecisionReason] = useState('');

  // Edit & Delete modal
  const [editingTicket, setEditingTicket] = useState<any | null>(null);
  const [deletingTicket, setDeletingTicket] = useState<any | null>(null);
  const [deletingEl, setDeletingEl] = useState<any | null>(null);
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

  const effectiveWilayahFilter = lockedWilayah || wilayahFilter;

  const fetchTickets = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.append('search', search.trim());
      if (statusFilter && statusFilter !== 'ALL') params.append('status', statusFilter);
      if (effectiveWilayahFilter && effectiveWilayahFilter !== 'ALL') params.append('wilayah', effectiveWilayahFilter);
      if (periodRange) {
        params.append('year', String(periodRange.year));
        params.append('startMonth', String(periodRange.startMonth));
        params.append('endMonth', String(periodRange.endMonth));
      }
      if (picRoleFilter) {
        params.append('picRole', picRoleFilter);
        if (lockedWilayah) {
          params.append('picWilayah', lockedWilayah);
        } else if (picWilayahFilter) {
          params.append('picWilayah', picWilayahFilter);
        }
        params.append('unapprovedOnly', unapprovedOnly ? 'true' : 'false');
      }
      params.append('limit', '150');

      const elParams = new URLSearchParams();
      if (search.trim()) elParams.append('search', search.trim());
      if (statusFilter && statusFilter !== 'ALL') elParams.append('status', statusFilter);
      if (effectiveWilayahFilter && effectiveWilayahFilter !== 'ALL') elParams.append('wilayah', effectiveWilayahFilter);
      if (periodRange) {
        elParams.append('year', String(periodRange.year));
        elParams.append('startMonth', String(periodRange.startMonth));
        elParams.append('endMonth', String(periodRange.endMonth));
      }

      const [res, elRes] = await Promise.all([
        fetch(`/api/sulam/form-order?${params.toString()}`),
        fetch(`/api/sulam/exception-letter?${elParams.toString()}`),
      ]);
      const json = await res.json();
      const elJson = await elRes.json().catch(() => null);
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
      if (elJson?.success) {
        let fetchedEls = Array.isArray(elJson.data) ? elJson.data : [];
        if (picRoleFilter && unapprovedOnly) {
          fetchedEls = fetchedEls.filter((el: any) => {
            const stUpper = String(el.status || '').toUpperCase();
            if (['DITOLAK', 'CLOSE'].includes(stUpper)) return false;
            if (picRoleFilter === 'kepala_wilayah') {
              if (el.kaWilApprovedAt) return false;
              const checkWil = lockedWilayah || picWilayahFilter;
              if (checkWil && checkWil !== 'ALL') {
                const wils = extractElWilayahList(el);
                return wils.length === 0 || wils.includes(checkWil);
              }
              return true;
            }
            if (picRoleFilter === 'ka_bag_planting_pg') return !el.kaBagApprovedAt;
            if (picRoleFilter === 'manajer_fm' || picRoleFilter === 'manajer_fe') {
              return !el.managerFmApprovedAt;
            }
            return true;
          });
        }
        setElDocs(fetchedEls);
      }
    } catch (err) {
      console.error('Error fetching approval tickets:', err);
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, periodRange, effectiveWilayahFilter, lockedWilayah, picRoleFilter, picWilayahFilter, unapprovedOnly]);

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
      { value: 'ROLE::manajer_fm', label: 'Manager FM', role: 'manajer_fm', wilayah: '' },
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
    if (!nextLevel || isKasbunWil || !canActApproval) {
      return {
        allowed: false,
        reason: isKasbunWil
          ? 'Kasbun Wil hanya lihat progres'
          : isApprovalViewOnly
          ? 'Mode View Only'
          : '',
      };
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
      const ticketWilList = extractTicketWilayahList(t);
      if (ticketWilList.length > 0 && !ticketWilList.includes(userWilayah)) {
        return {
          allowed: false,
          reason: `Khusus Ka Wil ${ticketWilList.join(', ')}`,
        };
      }
    }

    return { allowed: true, reason: '' };
  };

  const handleActionLevel = async (
    t: any,
    level: 1 | 2 | 3,
    action: 'APPROVE' | 'TOLAK' | 'REVISI' | 'REVERT' = 'APPROVE',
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
    setActiveFormDoc(
      buildSulamPrintDocFromTicket(
        t,
        formatOrderDateIndoLong(t.tanggalOrder) || getIndonesianDateString(new Date(t.createdAt))
      )
    );
    setIsPreviewModalOpen(true);
  };

  const openElPreview = async (elId?: number | null, preloaded?: any) => {
    if (preloaded && preloaded.alasanDigunakan) {
      setElModalState({ isOpen: true, mode: 'preview', doc: preloaded });
      return;
    }
    if (!elId) return;
    try {
      const res = await fetch(`/api/sulam/exception-letter?id=${elId}`);
      const json = await res.json();
      if (json.success && Array.isArray(json.data) && json.data[0]) {
        setElModalState({ isOpen: true, mode: 'preview', doc: json.data[0] });
      }
    } catch {
      // ignore
    }
  };

  const getElNextLevel = (el: any): 1 | 2 | 3 | null => {
    const st = String(el.status || '').toUpperCase();
    if (['DITOLAK', 'CLOSE'].includes(st)) return null;
    if (!el.kaWilApprovedAt) return 1;
    if (!el.kaBagApprovedAt) return 2;
    if (!el.managerFmApprovedAt) return 3;
    return null;
  };

  const canUserApproveElNext = (el: any, nextLevel: 1 | 2 | 3 | null) => {
    if (!nextLevel || isKasbunWil || !canActApproval) {
      return {
        allowed: false,
        reason: isKasbunWil ? 'Kasbun Wil hanya lihat progres' : isApprovalViewOnly ? 'Mode View Only' : '',
      };
    }
    if (isSuperOrAdmin) return { allowed: true, reason: '' };
    const requiredRole = LEVEL_TO_ROLE[nextLevel];
    if (userRole !== requiredRole) {
      return { allowed: false, reason: `Menunggu ${PIC_ROLE_META[requiredRole].label}` };
    }
    if (nextLevel === 1 && userWilayah) {
      const elWilList = extractElWilayahList(el);
      if (elWilList.length > 0 && !elWilList.includes(userWilayah)) {
        return { allowed: false, reason: `Khusus Ka Wil ${elWilList.join(', ')}` };
      }
    }
    return { allowed: true, reason: '' };
  };

  const handleActionElLevel = async (
    el: any,
    level: 1 | 2 | 3 | 4,
    action: 'APPROVE' | 'TOLAK' | 'REVISI' | 'REVERT' = 'APPROVE',
    reason = ''
  ) => {
    try {
      setActionLoadingId(el.id);
      setBannerMessage(null);
      const res = await fetch('/api/sulam/exception-letter', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: el.id, level, action, reason }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setBannerMessage({ type: 'error', text: json.message || 'Gagal memproses approval Form EL.' });
        return;
      }
      setBannerMessage({ type: 'success', text: json.message || 'Approval Form EL berhasil diperbarui.' });
      setDecisionModal(null);
      setDecisionReason('');
      await fetchTickets();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('sulam_updated'));
      }
    } catch {
      setBannerMessage({ type: 'error', text: 'Terjadi kesalahan koneksi saat memproses Form EL.' });
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleConfirmDeleteEl = async () => {
    if (!deletingEl) return;
    try {
      setIsDeletingTicket(true);
      const res = await fetch(`/api/sulam/exception-letter?id=${deletingEl.id}`, { method: 'DELETE' });
      const json = await res.json();
      if (!res.ok || !json.success) {
        alert(json.message || 'Gagal menghapus Form EL.');
        return;
      }
      setBannerMessage({ type: 'success', text: json.message });
      setDeletingEl(null);
      await fetchTickets();
      if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('sulam_updated'));
    } catch {
      alert('Terjadi kesalahan jaringan saat menghapus Form EL.');
    } finally {
      setIsDeletingTicket(false);
    }
  };

  const openEditModal = (t: any) => {
    setEditingTicket(t);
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
              Alur approval: Level 1 Ka Wil → Level 2 Ka Bag Planting PG (Approved &amp; otomatis masuk Monitoring Sulam) → Mengetahui Manager FM.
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

      {/* VIEW ONLY BANNER */}
      {isApprovalViewOnly && !isKasbunWil && (
        <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300/70 dark:border-amber-800/60 text-amber-800 dark:text-amber-300 text-xs font-semibold">
          Mode View Only — Anda hanya dapat memantau daftar order dan mencetak dokumen, tidak dapat melakukan Approve, Tolak, atau Revisi.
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
              Wilayah Order{lockedWilayah ? ' (Terkunci)' : ''}
            </label>
            <SulamSelectDropdown
              value={effectiveWilayahFilter}
              options={(lockedWilayah ? [lockedWilayah] : WILAYAH_OPTIONS).map((w) => ({
                value: w,
                label: w === 'ALL' ? 'Semua Wilayah' : w,
              }))}
              onChange={(val) => {
                if (lockedWilayah) return;
                setWilayahFilter(val);
              }}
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
                { value: 'manajer_fm', label: 'Manager FM' },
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
                  value={lockedWilayah || picWilayahFilter || 'ALL'}
                  options={(lockedWilayah ? [lockedWilayah] : WILAYAH_OPTIONS).map((w) => ({
                    value: w,
                    label: w === 'ALL' ? 'Semua Wilayah' : w,
                  }))}
                  onChange={(val) => {
                    if (lockedWilayah) return;
                    setPicWilayahFilter(val === 'ALL' ? '' : val);
                  }}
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

        {/* DAFTAR FORM EXCEPTION LETTER (EL) */}
        {(() => {
          const visibleEls = lockedWilayah
            ? elDocs.filter((el) => {
                const wils = extractElWilayahList(el);
                return wils.length === 0 || wils.includes(lockedWilayah);
              })
            : elDocs;
          if (loading || visibleEls.length === 0) return null;
          return (
            <div className="space-y-3 pb-3 border-b border-rose-200/60 dark:border-rose-900/40">
              <div className="flex items-center gap-2 text-xs font-black text-rose-700 dark:text-rose-300 uppercase tracking-wider">
                <FileWarning className="w-4 h-4 shrink-0" />
                <span>Pengajuan Form Exception Letter / EL ({visibleEls.length})</span>
              </div>

              {visibleEls.map((el) => {
                const nextLevel = getElNextLevel(el);
                const approvalCheck = canUserApproveElNext(el, nextLevel);
                const elStatusUpper = String(el.status || '').toUpperCase();
                const elWilList = extractElWilayahList(el);
                const isKawilElRev =
                  userRole === 'kepala_wilayah' &&
                  canActApproval &&
                  elStatusUpper === 'REVISI' &&
                  !el.kaWilApprovedAt &&
                  (!lockedWilayah || elWilList.length === 0 || elWilList.includes(lockedWilayah));
                const canEditEl = canEditTicket || isKawilElRev;
                const canSnApprove =
                  !el.snManagerApprovedAt &&
                  !['DITOLAK', 'CLOSE'].includes(elStatusUpper) &&
                  canActApproval &&
                  (isSuperOrAdmin || userRole === 'senior_manager');
                const isSuperAdminActor = userRole === 'super_admin';

                const elBoxes = [
                  {
                    level: 1 as const,
                    caption: 'Diminta Oleh,',
                    label: 'Ka.Bag/Kawil',
                    approvedBy: el.kaWilApprovedByName,
                    approvedAt: el.kaWilApprovedAt,
                  },
                  {
                    level: 2 as const,
                    caption: 'Dikonfirmasi,',
                    label: 'Ka.Bag (Pemilik Proses)',
                    approvedBy: el.kaBagApprovedByName,
                    approvedAt: el.kaBagApprovedAt,
                  },
                  {
                    level: 3 as const,
                    caption: 'Menyetujui,',
                    label: 'Manager FM',
                    approvedBy: el.managerFmApprovedByName,
                    approvedAt: el.managerFmApprovedAt,
                  },
                  {
                    level: 4 as const,
                    caption: 'Menyetujui,',
                    label: 'Sn. Manager (Tanpa WA)',
                    approvedBy: el.snManagerApprovedByName,
                    approvedAt: el.snManagerApprovedAt,
                  },
                ];

                return (
                  <div
                    key={`el-${el.id}`}
                    className="p-4 sm:p-5 rounded-2xl bg-rose-50/40 dark:bg-rose-950/15 border border-rose-200 dark:border-rose-800/70 shadow-2xs space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-rose-200/70 dark:border-rose-800/50 pb-2.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-600 text-white">
                          <FileWarning className="w-3 h-3" /> FORM EL (F/QAP/03.02)
                        </span>
                        <span className="text-xs font-mono font-black text-slate-900 dark:text-white">
                          {el.nomorEl}
                        </span>
                        {getStatusBadge(el.status)}
                        {el.status === 'APPROVED' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                            <Check className="w-3 h-3" /> Izin Order Lokasi EL Terbuka
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[11px] font-semibold text-slate-500">
                          {formatWibDateTime(el.createdAt)} WIB
                        </span>
                        <button
                          type="button"
                          onClick={() => setElModalState({ isOpen: true, mode: 'preview', doc: el })}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-rose-50 text-rose-700 dark:bg-slate-800 dark:text-rose-300 text-[11px] font-bold cursor-pointer border border-rose-200 dark:border-rose-700"
                        >
                          <Printer className="w-3 h-3" /> Form EL
                        </button>
                        {canEditEl && (
                          <button
                            type="button"
                            onClick={() => setElModalState({ isOpen: true, mode: 'edit', doc: el })}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 text-[11px] font-bold cursor-pointer border border-amber-200"
                          >
                            <Pencil className="w-3 h-3" /> Edit
                          </button>
                        )}
                        {canDeleteTicket && (
                          <button
                            type="button"
                            onClick={() => setDeletingEl(el)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-bold cursor-pointer border border-rose-200"
                          >
                            <Trash2 className="w-3 h-3" /> Hapus
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs bg-white/80 dark:bg-slate-900/60 p-3 rounded-xl border border-rose-100 dark:border-rose-900/40">
                      <div>
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">Lokasi &amp; Wilayah</span>
                        <span className="font-extrabold text-slate-900 dark:text-white">
                          {el.lokasi} {el.wilayah ? `(${el.wilayah})` : ''}
                        </span>
                        {el.jenisKetidaksesuaian && (
                          <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-1 whitespace-pre-line">
                            {el.jenisKetidaksesuaian}
                          </div>
                        )}
                      </div>
                      <div>
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">Alasan Digunakan</span>
                        <div className="text-[11px] text-slate-700 dark:text-slate-200 whitespace-pre-line">
                          {el.alasanDigunakan || '-'}
                        </div>
                      </div>
                      <div>
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">Quantity &amp; Pemohon</span>
                        <div className="text-[11px] font-semibold text-slate-800 dark:text-slate-100 whitespace-pre-line">
                          {el.quantityText || '-'}
                        </div>
                        <div className="text-[10px] text-slate-500 mt-1">
                          Diajukan: <b>{el.pemohonName || '-'}</b> • Eksepsi ke-{el.eksepsiKaliKe || 1}
                        </div>
                      </div>
                    </div>

                    {el.status === 'REVISI' && el.revisionNote && (
                      <div className="p-2.5 rounded-xl bg-orange-50 dark:bg-orange-950/40 border border-orange-200 text-orange-800 dark:text-orange-300 text-[11px] font-semibold">
                        Diminta Revisi oleh <b>{el.revisionByName || 'Approver'}</b>: {el.revisionNote}
                      </div>
                    )}
                    {el.status === 'DITOLAK' && el.rejectReason && (
                      <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 text-rose-800 dark:text-rose-300 text-[11px] font-semibold">
                        Ditolak oleh <b>{el.rejectedByName || 'Approver'}</b>: {el.rejectReason}
                      </div>
                    )}

                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
                      {elBoxes.map((b) => {
                        const isDone = Boolean(b.approvedAt);
                        const isCurrent = !isDone && nextLevel === b.level;
                        return (
                          <div
                            key={b.level}
                            className={`p-2.5 rounded-xl border text-[11px] flex flex-col ${
                              isDone
                                ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60'
                                : isCurrent
                                ? 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-300 dark:border-amber-700/70'
                                : 'bg-white/70 dark:bg-slate-800/30 border-slate-200 dark:border-slate-800 opacity-85'
                            }`}
                          >
                            <span className="text-[9.5px] font-bold uppercase text-slate-400 block mb-0.5">
                              {b.caption}
                            </span>
                            <div className="flex items-center justify-between gap-1 font-extrabold">
                              <span
                                className={
                                  isDone
                                    ? 'text-emerald-700 dark:text-emerald-300'
                                    : isCurrent
                                    ? 'text-amber-700 dark:text-amber-300'
                                    : 'text-slate-600 dark:text-slate-300'
                                }
                              >
                                {b.label}
                              </span>
                              {isDone ? (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              ) : (
                                <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              )}
                            </div>
                            {isDone ? (
                              <>
                                <div className="mt-1 text-[10px] text-slate-600 dark:text-slate-300 font-semibold leading-tight">
                                  <div className="truncate">{b.approvedBy || '-'}</div>
                                  <div className="text-slate-400">{formatWibDateTime(b.approvedAt)}</div>
                                </div>
                                {isSuperAdminActor && (
                                  <div className="mt-auto pt-1.5 flex justify-end">
                                    <button
                                      type="button"
                                      disabled={actionLoadingId === el.id}
                                      onClick={() => {
                                        if (window.confirm(`Batalkan approval ${b.label} untuk ${el.nomorEl}?`)) {
                                          handleActionElLevel(el, b.level, 'REVERT');
                                        }
                                      }}
                                      className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 dark:bg-rose-950/50 dark:hover:bg-rose-900/60 dark:text-rose-300 dark:border-rose-800 text-[9.5px] font-extrabold shrink-0 cursor-pointer transition-colors disabled:opacity-50"
                                    >
                                      <RotateCcw className="w-2.5 h-2.5" />
                                      <span>Batal</span>
                                    </button>
                                  </div>
                                )}
                              </>
                            ) : (
                              <div className="mt-1 text-[10px] text-slate-500">
                                {el.status === 'DITOLAK'
                                  ? 'Ditolak'
                                  : isCurrent
                                  ? 'Menunggu Approved'
                                  : b.level === 4
                                  ? 'Opsional (Tanpa WA)'
                                  : 'Menunggu Tahap Sebelumnya'}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-rose-200/60 dark:border-rose-800/40">
                      <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        {el.status === 'DITOLAK' ? (
                          <span className="text-rose-700 font-bold">Form EL Ditolak</span>
                        ) : el.status === 'APPROVED' ? (
                          <span className="text-emerald-700 dark:text-emerald-400 font-bold">
                            Form EL Approved oleh Manager FM — Lokasi {el.lokasi} sudah bisa diorder
                          </span>
                        ) : nextLevel ? (
                          <span>
                            Menunggu Approval Level {nextLevel} ({PIC_ROLE_META[LEVEL_TO_ROLE[nextLevel]].label})
                          </span>
                        ) : null}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {nextLevel && el.status !== 'DITOLAK' && approvalCheck.allowed && (
                          <>
                            {nextLevel === 2 && (
                              <>
                                <button
                                  type="button"
                                  disabled={actionLoadingId === el.id}
                                  onClick={() => {
                                    setDecisionModal({ ticket: el, level: nextLevel, action: 'TOLAK', docType: 'EL' });
                                    setDecisionReason('');
                                  }}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-extrabold cursor-pointer"
                                >
                                  <Ban className="w-3.5 h-3.5" /> Tolak
                                </button>
                                <button
                                  type="button"
                                  disabled={actionLoadingId === el.id}
                                  onClick={() => {
                                    setDecisionModal({ ticket: el, level: nextLevel, action: 'REVISI', docType: 'EL' });
                                    setDecisionReason('');
                                  }}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-orange-50 hover:bg-orange-100 text-orange-700 border border-orange-200 text-xs font-extrabold cursor-pointer"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" /> Revisi
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              disabled={actionLoadingId === el.id}
                              onClick={() => handleActionElLevel(el, nextLevel, 'APPROVE')}
                              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer shadow-xs"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Approve Level {nextLevel} ({PIC_ROLE_META[LEVEL_TO_ROLE[nextLevel]].label})</span>
                            </button>
                          </>
                        )}

                        {canSnApprove && (
                          <button
                            type="button"
                            disabled={actionLoadingId === el.id}
                            onClick={() => handleActionElLevel(el, 4, 'APPROVE')}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold cursor-pointer shadow-xs"
                          >
                            <ShieldCheck className="w-3.5 h-3.5" />
                            <span>Approve Sn. Manager</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })()}

        <div className="space-y-3">
          {loading ? (
            <div className="py-20 text-center text-slate-400 bg-slate-50/50 dark:bg-slate-800/30 rounded-2xl border border-slate-200/60 dark:border-slate-800">
              <RefreshCw className="w-6 h-6 animate-spin mx-auto text-emerald-500 mb-2" />
              <p className="text-xs font-semibold">Memuat daftar order approval...</p>
            </div>
          ) : (() => {
            const visibleTickets = lockedWilayah
              ? tickets.filter((t) => extractTicketWilayahList(t).includes(lockedWilayah))
              : tickets;
            return visibleTickets.length === 0 ? (
              <div className="py-16 text-center text-slate-400 bg-slate-50/50 dark:bg-slate-800/30 rounded-2xl border border-slate-200/60 dark:border-slate-800">
                <Info className="w-8 h-8 mx-auto opacity-30 mb-2" />
                <p className="text-xs font-semibold">Tidak ada order sulam yang cocok dengan filter saat ini.</p>
              </div>
            ) : null;
          })() ||
            (lockedWilayah
              ? tickets.filter((t) => extractTicketWilayahList(t).includes(lockedWilayah))
              : tickets
            ).map((t) => {
              const nextLevel = getNextApprovalLevel(t);
              const approvalCheck = canUserApproveNextLevel(t, nextLevel);
              const ticketItems = parseSulamTicketItems(t);
              const ticketWilList = extractTicketWilayahList(t);
              const isKawilRevisionEditable =
                userRole === 'kepala_wilayah' &&
                canActApproval &&
                String(t.status || '').toUpperCase() === 'REVISI' &&
                !t.kaDivApprovedAt &&
                (!lockedWilayah || ticketWilList.length === 0 || ticketWilList.includes(lockedWilayah));
              const canShowEditButton = canEditTicket || isKawilRevisionEditable;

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
                  label: 'Manager FM',
                  approvedBy: t.managerPmApprovedByName,
                  approvedAt: t.managerPmApprovedAt,
                },
              ];
              const isSuperAdminActor = userRole === 'super_admin';
              const ticketStatusUpper = String(t.status || '').toUpperCase();
              const lastCompletedLevel: 1 | 2 | 3 | null =
                !['DITOLAK', 'CLOSE'].includes(ticketStatusUpper)
                  ? t.managerPmApprovedAt
                    ? 3
                    : t.kaBagPlantingApprovedAt
                    ? 2
                    : t.kaDivApprovedAt
                    ? 1
                    : null
                  : null;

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
                      {ticketItems.length > 1 && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                          {ticketItems.length} Lokasi Order
                        </span>
                      )}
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

                      {(t.exceptionLetterId || t.exceptionLetterNo) && (
                        <button
                          type="button"
                          onClick={() => openElPreview(t.exceptionLetterId, t.exceptionLetter)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 text-[11px] font-bold transition-colors cursor-pointer border border-rose-200 dark:border-rose-700"
                        >
                          <Link2 className="w-3 h-3" /> Form EL ({t.exceptionLetterNo || 'EL'})
                        </button>
                      )}

                      {canShowEditButton && (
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

                  <SulamTicketItemsDisplay ticket={t} pemohonName={t.pemohonName} />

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

                  {/* Hierarchy Captions + 4 Boxes: Kasbun Wil (Diajukan) | Ka Wil & Ka Bag Planting PG (Disetujui) | Manager FM (Mengetahui) */}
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

                      {/* Kotak 2..4: Level 1 Ka Wil, Level 2 Ka Bag Planting PG, Level 3 Manager FM */}
                      {approvalStages.map((st) => {
                        const isDone = Boolean(st.approvedAt);
                        const isCurrent = !isDone && nextLevel === st.level;
                        const canRevertThisStage =
                          isSuperAdminActor && isDone && lastCompletedLevel === st.level;
                        return (
                          <div
                            key={st.level}
                            className={`p-2.5 rounded-xl border text-[11px] flex flex-col ${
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

                            {/* Footer pojok kanan bawah untuk tombol Batal + link Form Cetak Level 3 */}
                            {(st.level === 3 || canRevertThisStage) && (
                              <div
                                className={`mt-auto pt-1.5 flex items-center gap-2 ${
                                  st.level === 3
                                    ? 'border-t border-slate-200/70 dark:border-slate-700/60 justify-between'
                                    : 'justify-end'
                                }`}
                              >
                                {st.level === 3 && (
                                  <button
                                    type="button"
                                    onClick={() => openTicketPreview(t)}
                                    className="inline-flex items-center gap-1 text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300 hover:underline cursor-pointer"
                                  >
                                    <Printer className="w-3 h-3 shrink-0" />
                                    <span>Lihat Form Cetak (Mengetahui)</span>
                                  </button>
                                )}
                                {canRevertThisStage && (
                                  <button
                                    type="button"
                                    disabled={actionLoadingId === t.id}
                                    onClick={() => {
                                      const confirmMsg =
                                        st.level === 2
                                          ? `Batalkan Approval Level 2 (${st.label}) untuk ${t.nomorTiket}? Data yang sudah masuk ke MasterDataOrderSulam & ListSulam akan ditarik kembali.`
                                          : `Batalkan Approval Level ${st.level} (${st.label}) untuk ${t.nomorTiket}?`;
                                      if (window.confirm(confirmMsg)) {
                                        handleActionLevel(t, st.level, 'REVERT');
                                      }
                                    }}
                                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 dark:bg-rose-950/50 dark:hover:bg-rose-900/60 dark:text-rose-300 dark:border-rose-800 text-[9.5px] font-extrabold shrink-0 cursor-pointer transition-colors disabled:opacity-50 ml-auto"
                                    title={`Batalkan ${st.label}`}
                                  >
                                    <RotateCcw className="w-2.5 h-2.5" />
                                    <span>Batal</span>
                                  </button>
                                )}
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
                            {/* Tombol Tolak & Revisi hanya untuk Level 2 (Ka Bag Planting PG) */}
                            {nextLevel === 2 && (
                              <>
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
                              </>
                            )}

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
            })}
        </div>
      </div>

      {/* SHARED MODAL FORM CETAK */}
      <SulamPrintFormModal
        isOpen={isPreviewModalOpen}
        onClose={() => setIsPreviewModalOpen(false)}
        doc={activeFormDoc}
      />

      {/* SHARED MODAL FORM EXCEPTION LETTER */}
      <SulamExceptionLetterModal
        isOpen={elModalState.isOpen}
        mode={elModalState.mode}
        initialDoc={elModalState.doc}
        onClose={() => setElModalState((prev) => ({ ...prev, isOpen: false }))}
        onSubmitted={async (_saved, msg) => {
          setElModalState((prev) => ({ ...prev, isOpen: false }));
          setBannerMessage({ type: 'success', text: msg });
          await fetchTickets();
        }}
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
                    ? `Tolak ${decisionModal.docType === 'EL' ? 'Form EL' : 'Order'} (${decisionModal.ticket.nomorTiket || decisionModal.ticket.nomorEl})`
                    : `Kembalikan Revisi (${decisionModal.ticket.nomorTiket || decisionModal.ticket.nomorEl})`}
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
                  : 'Order akan dikembalikan ke Ka Wil (Level 1) untuk direvisi.'}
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
                  decisionModal.docType === 'EL'
                    ? handleActionElLevel(
                        decisionModal.ticket,
                        decisionModal.level,
                        decisionModal.action,
                        decisionReason
                      )
                    : handleActionLevel(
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

      {/* MODAL EDIT TIKET (Mendukung multi-lokasi dalam 1 tiket) */}
      <SulamEditTicketModal
        ticket={editingTicket}
        onClose={() => setEditingTicket(null)}
        onSaved={async (message) => {
          setBannerMessage({ type: 'success', text: message });
          setEditingTicket(null);
          await fetchTickets();
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('sulam_updated'));
            window.dispatchEvent(new CustomEvent('master_data_updated'));
          }
        }}
      />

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

      <DeleteConfirmationModal
        isOpen={Boolean(deletingEl)}
        title="Hapus Form Exception Letter?"
        message={
          deletingEl
            ? `Anda yakin ingin menghapus Form EL ${deletingEl.nomorEl} untuk lokasi ${deletingEl.lokasi}?`
            : ''
        }
        onConfirm={handleConfirmDeleteEl}
        onClose={() => setDeletingEl(null)}
        isDeleting={isDeletingTicket}
      />
    </div>
  );
}
