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
  FileWarning,
  Link2,
  Calendar,
} from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import DeleteConfirmationModal from '@/components/DeleteConfirmationModal';
import SulamSelectDropdown from '@/components/sulam/SulamSelectDropdown';
import SulamDatePicker from '@/components/sulam/SulamDatePicker';
import SulamPrintFormModal, { GeneratedFormDoc } from '@/components/sulam/SulamPrintFormModal';
import SulamExceptionLetterModal, { ExceptionLetterDoc } from '@/components/sulam/SulamExceptionLetterModal';
import SulamAnchoredTour, { AnchoredTourStep } from '@/components/sulam/SulamElTutorialModal';
import SulamTicketItemsDisplay, { buildSulamPrintDocFromTicket } from '@/components/sulam/SulamTicketItemsDisplay';
import SulamEditTicketModal from '@/components/sulam/SulamEditTicketModal';
import {
  ALASAN_SULAM_OPTIONS,
  buildOrderAndDropSpekDropdownOptions,
  formatOrderDateIndoLong,
  formatShortSulamIndoDate,
} from '@/lib/sulamClassOptions';
import {
  extractTicketWilayahList,
  MAX_SULAM_TICKET_ITEMS,
  parseSulamTicketItems,
} from '@/lib/sulamTicketItems';

interface LokasiLookupOption {
  lokasi: string;
  wilayah: string | null;
  umurForcing?: number | null;
  lastOrderDate?: string | null;
  lastOrderRit?: number | null;
  lastDropDate?: string | null;
  dropRitTotal?: number;
  orderedSpeks?: string[];
  droppedSpeks?: string[];
}

interface OrderSlotState {
  id: string;
  lokasi: string;
  lokasiSearch: string;
  wilayah: string;
  tanggalOrder: string;
  usiaDisplay: string;
  usiaVal: number | null;
  kelasBibit: string;
  ritCD: number | '';
  keterangan: string; // Alasan Sulam -> maps ke keteranganMati
  lastOrderDate?: string | null;
  lastOrderRit?: number | null;
  lastDropDate?: string | null;
  dropRitTotal?: number | null;
  orderedSpeks: string[];
  droppedSpeks: string[];
  approvedEl?: ExceptionLetterDoc | null;
  pendingEl?: { id: number; nomorEl: string; status: string } | null;
}

function createEmptyOrderSlot(): OrderSlotState {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    lokasi: '',
    lokasiSearch: '',
    wilayah: '',
    tanggalOrder: '',
    usiaDisplay: '',
    usiaVal: null,
    kelasBibit: '',
    ritCD: '',
    keterangan: '',
    lastOrderDate: null,
    lastOrderRit: null,
    lastDropDate: null,
    dropRitTotal: null,
    orderedSpeks: [],
    droppedSpeks: [],
    approvedEl: null,
    pendingEl: null,
  };
}

export default function FormOrderSulamView() {
  const {
    user,
    isAdmin,
    isUserPlanting,
    canEditMenuAccess,
    isMenuViewOnlyAccess,
    roleDisplayName,
  } = useAuth();
  const canEditOrderForm = canEditMenuAccess('sulam', 'form_order_sulam');
  const isOrderViewOnly = isMenuViewOnlyAccess('sulam', 'form_order_sulam');
  const userRole = String(user?.role || '').trim().toLowerCase();
  const userWilayah = user?.wilayah ? String(user.wilayah).trim().toUpperCase() : '';
  const isSuperOrAdmin = userRole === 'super_admin' || userRole === 'admin';
  const canFormEdit = userRole === 'super_admin' || (canEditOrderForm && !isOrderViewOnly);
  const canEditTicket = userRole === 'super_admin' || (userRole === 'admin' && canFormEdit);
  const canDeleteTicket = canEditTicket;
  const lockedWilayah = !isSuperOrAdmin && userWilayah && userWilayah !== 'ALL' ? userWilayah : '';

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
  const [ticketSearchFilter, setTicketSearchFilter] = useState('');

  // Physical Form Order Generator Modal State
  const [isPreviewModalOpen, setIsPreviewModalOpen] = useState(false);
  const [activeFormDoc, setActiveFormDoc] = useState<GeneratedFormDoc | null>(null);

  // Exception Letter (EL) Modal & Lookup Maps
  const [approvedElMap, setApprovedElMap] = useState<Record<string, { id: number; nomorEl: string; approvedAt: string | null }>>({});
  const [pendingElMap, setPendingElMap] = useState<Record<string, { id: number; nomorEl: string; status: string }>>({});
  const [elModalState, setElModalState] = useState<{
    isOpen: boolean;
    mode: 'create' | 'edit' | 'preview';
    doc: ExceptionLetterDoc | null;
  }>({ isOpen: false, mode: 'create', doc: null });
  const [elTutorialState, setElTutorialState] = useState<{
    isOpen: boolean;
    slotId: string;
    lokasi: string;
    usia: number | null;
    triggerSeq: number;
  }>({ isOpen: false, slotId: '', lokasi: '', usia: null, triggerSeq: 0 });

  // Edit & Delete ticket modal states
  const [editingTicket, setEditingTicket] = useState<any | null>(null);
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
    if (typeof window === 'undefined') return;
    const ticketFromUrl = new URLSearchParams(window.location.search).get('ticket')?.trim();
    if (ticketFromUrl) {
      setTicketSearchFilter(ticketFromUrl);
      setStatusFilter('ALL');
    }
  }, []);

  useEffect(() => {
    async function loadLokasiOptions() {
      try {
        const res = await fetch('/api/sulam/lookup-lokasi');
        const json = await res.json();
        if (json.success && json.lokasiList) {
          setLokasiList(json.lokasiList);
          const nextApprovedMap = json.approvedElMap || {};
          const nextPendingMap = json.pendingElMap || {};
          setApprovedElMap(nextApprovedMap);
          setPendingElMap(nextPendingMap);

          const pendingApproved: any[] = Array.isArray(json.pendingApprovedElSlots)
            ? json.pendingApprovedElSlots
            : [];

          if (canFormEdit && pendingApproved.length > 0) {
            setSlots((prev) => {
              const hasAnyInput = prev.some(
                (s) =>
                  s.lokasi.trim() !== '' ||
                  s.lokasiSearch.trim() !== '' ||
                  s.tanggalOrder.trim() !== '' ||
                  s.kelasBibit.trim() !== '' ||
                  s.ritCD !== '' ||
                  s.keterangan.trim() !== ''
              );
              if (!hasAnyInput) {
                return pendingApproved.slice(0, MAX_SULAM_TICKET_ITEMS).map((item) => {
                  const base = createEmptyOrderSlot();
                  const usiaParsed =
                    item.usia !== null && item.usia !== undefined ? Math.round(Number(item.usia)) : null;
                  return {
                    ...base,
                    lokasi: item.lokasi,
                    lokasiSearch: item.lokasi,
                    wilayah: item.wilayah || lockedWilayah || '',
                    usiaVal: usiaParsed,
                    usiaDisplay: usiaParsed !== null ? String(usiaParsed) : '',
                    kelasBibit: item.kelasBibit || '',
                    ritCD: Number(item.ritCD) > 0 ? Number(item.ritCD) : '',
                    lastOrderDate: item.lastOrderDate || null,
                    lastOrderRit: item.lastOrderRit ?? null,
                    lastDropDate: item.lastDropDate || null,
                    dropRitTotal: item.dropRitTotal ?? null,
                    orderedSpeks: Array.isArray(item.orderedSpeks) ? item.orderedSpeks : [],
                    droppedSpeks: Array.isArray(item.droppedSpeks) ? item.droppedSpeks : [],
                    approvedEl: item.approvedEl || null,
                    pendingEl: null,
                  };
                });
              }

              // Refresh status EL pada baris yang sudah dipilih user
              return prev.map((s) => {
                const cleanLok = s.lokasi.trim().toUpperCase();
                if (!cleanLok) return s;
                const appInfo = nextApprovedMap[cleanLok];
                const pendInfo = nextPendingMap[cleanLok];
                if (appInfo) {
                  return {
                    ...s,
                    approvedEl: {
                      id: appInfo.id,
                      nomorEl: appInfo.nomorEl,
                      lokasi: cleanLok,
                    } as ExceptionLetterDoc,
                    pendingEl: null,
                  };
                }
                if (pendInfo) {
                  return { ...s, pendingEl: pendInfo };
                }
                return s;
              });
            });
          }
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
  }, [lockedWilayah, canFormEdit]);

  const fetchTickets = async () => {
    try {
      setTicketLoading(true);
      const params = new URLSearchParams();
      if (statusFilter && statusFilter !== 'ALL') params.set('status', statusFilter);
      if (ticketSearchFilter.trim()) params.set('search', ticketSearchFilter.trim());
      if (lockedWilayah) params.set('wilayah', lockedWilayah);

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
  }, [statusFilter, ticketSearchFilter, lockedWilayah]);

  const updateSlot = (slotId: string, patch: Partial<OrderSlotState>) => {
    setSlots((prev) => prev.map((s) => (s.id === slotId ? { ...s, ...patch } : s)));
    setFormMessage((prev) => {
      if (!prev || prev.type !== 'error') return prev;
      const isElLookupMsg =
        prev.text.includes('melebihi F-5') || prev.text.includes('Form EL Approved');
      return isElLookupMsg ? prev : null;
    });
  };

  useEffect(() => {
    setFormMessage((prev) => {
      if (!prev) return prev;
      const isElLookupMsg =
        prev.text.includes('melebihi F-5') || prev.text.includes('Form EL Approved');
      if (!isElLookupMsg) return prev;
      const matchLok = prev.text.match(/Lokasi\s+([A-Z0-9]+)/i)?.[1]?.toUpperCase();
      const stillBlocked = slots.some(
        (s) =>
          Boolean(s.lokasi.trim()) &&
          s.usiaVal !== null &&
          s.usiaVal > -5 &&
          (!matchLok || s.lokasi.trim().toUpperCase() === matchLok)
      );
      return stillBlocked ? prev : null;
    });
  }, [slots]);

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
        lastDropDate: null,
        dropRitTotal: null,
        orderedSpeks: [],
        droppedSpeks: [],
        approvedEl: null,
        pendingEl: null,
      });
      return;
    }

    const meta = lokasiList.find((l) => l.lokasi.trim().toUpperCase() === lok.trim().toUpperCase());
    const cleanLok = lok.trim().toUpperCase();
    updateSlot(slotId, {
      lokasi: lok,
      lokasiSearch: lok,
      wilayah: meta?.wilayah || lockedWilayah || '',
      usiaDisplay: '',
      usiaVal: null,
      lastOrderDate: meta?.lastOrderDate || null,
      lastOrderRit: meta?.lastOrderRit ?? null,
      lastDropDate: meta?.lastDropDate || null,
      dropRitTotal: meta?.dropRitTotal ?? null,
      orderedSpeks: meta?.orderedSpeks || [],
      droppedSpeks: meta?.droppedSpeks || [],
      approvedEl: approvedElMap[cleanLok]
        ? ({ id: approvedElMap[cleanLok].id, nomorEl: approvedElMap[cleanLok].nomorEl, lokasi: cleanLok } as ExceptionLetterDoc)
        : null,
      pendingEl: pendingElMap[cleanLok] || null,
    });

    try {
      setLoadingSlotId(slotId);
      const res = await fetch(`/api/sulam/lookup-lokasi?lokasi=${encodeURIComponent(lok)}`);
      const json = await res.json();
      if (json.success && json.data) {
        const d = json.data;
        const parsedUsia =
          d.usia !== null && d.usia !== undefined ? Math.round(Number(d.usia)) : null;
        const usiaClean = parsedUsia !== null ? String(parsedUsia) : '';
        const nextOrderedSpeks: string[] = Array.isArray(d.orderedSpeks)
          ? d.orderedSpeks
          : meta?.orderedSpeks || [];
        const nextDroppedSpeks: string[] = Array.isArray(d.droppedSpeks)
          ? d.droppedSpeks
          : meta?.droppedSpeks || [];
        const resolvedApprovedEl = d.approvedEl || null;
        const resolvedPendingEl = d.pendingEl || null;
        updateSlot(slotId, {
          wilayah: d.wilayah || meta?.wilayah || lockedWilayah || '',
          usiaVal: parsedUsia,
          usiaDisplay: usiaClean,
          lastOrderDate: d.lastOrderDate || meta?.lastOrderDate || null,
          lastOrderRit: d.lastOrderRit ?? meta?.lastOrderRit ?? null,
          lastDropDate: d.lastDropDate || meta?.lastDropDate || null,
          dropRitTotal: d.dropRitTotal ?? meta?.dropRitTotal ?? null,
          orderedSpeks: nextOrderedSpeks,
          droppedSpeks: nextDroppedSpeks,
          approvedEl: resolvedApprovedEl,
          pendingEl: resolvedPendingEl,
        });
        if (parsedUsia !== null && parsedUsia > -5) {
          if (!resolvedApprovedEl) {
            setElTutorialState((prev) => ({
              isOpen: true,
              slotId,
              lokasi: lok,
              usia: parsedUsia,
              triggerSeq: prev.triggerSeq + 1,
            }));
          }
          setFormMessage({
            type: resolvedApprovedEl ? 'success' : 'error',
            text: resolvedApprovedEl
              ? `Lokasi ${lok} sudah memiliki Form EL Approved (${resolvedApprovedEl.nomorEl}), sehingga order sulam diperbolehkan dan otomatis terhubung dengan Form EL tersebut.`
              : resolvedPendingEl
              ? `Lokasi ${lok} sudah melebihi F-5 (Umur Forcing: ${parsedUsia} / EL). Form EL ${resolvedPendingEl.nomorEl} masih berstatus ${resolvedPendingEl.status} (menunggu approval hingga Manager FM).`
              : `Lokasi ${lok} sudah melebihi F-5 (Umur Forcing: ${parsedUsia} / EL), sehingga tidak dapat dilakukan order sulam sebelum mengisi & mendapatkan approval Form EL.`,
          });
        }
      } else if (!res.ok && json?.message) {
        setFormMessage({ type: 'error', text: json.message });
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
        s.lokasiSearch.trim() !== '' ||
        s.tanggalOrder.trim() !== '' ||
        s.kelasBibit.trim() !== '' ||
        s.ritCD !== '' ||
        s.keterangan.trim() !== ''
    );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canFormEdit) {
      setFormMessage({ type: 'error', text: 'Mode View Only: Anda tidak memiliki izin mengajukan Form Order Sulam.' });
      return;
    }

    const filled = getFilledSlots();
    if (filled.length === 0) {
      setFormMessage({ type: 'error', text: 'Isi minimal 1 lokasi order terlebih dahulu!' });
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
        slotErrors.push(`Kotak Lokasi #${i + 1}: Lokasi wajib dipilih dari daftar dropdown.`);
        continue;
      }
      const inDropdown = scopedList.some((item) => item.lokasi.trim().toUpperCase() === cleanLok);
      if (!inDropdown) {
        slotErrors.push(`Lokasi ${cleanLok}: Hanya dapat memilih lokasi yang tersedia pada daftar dropdown.`);
        continue;
      }
      if (s.usiaVal !== null && s.usiaVal > -5) {
        const hasApprovedEl = Boolean(s.approvedEl || approvedElMap[cleanLok]);
        if (!hasApprovedEl) {
          const pending = s.pendingEl || pendingElMap[cleanLok];
          setFormMessage({
            type: 'error',
            text: pending
              ? `Lokasi ${cleanLok} melebihi F-5 (Umur Forcing: ${s.usiaVal} / EL). Form EL ${pending.nomorEl} masih berstatus ${pending.status} — tunggu sampai Approved oleh Manager FM.`
              : `Lokasi ${cleanLok} sudah melebihi F-5 (Umur Forcing: ${s.usiaVal} / EL), silakan klik "Isi Form EL" dan tunggu Approval Form EL hingga selesai terlebih dahulu.`,
          });
          return;
        }
      }
      if (lockedWilayah && s.wilayah.trim() && s.wilayah.trim().toUpperCase() !== lockedWilayah) {
        slotErrors.push(`Lokasi ${cleanLok}: Wilayah ${s.wilayah} di luar wilayah tugas Anda (${lockedWilayah}).`);
        continue;
      }
      const missingFields: string[] = [];
      if (!s.tanggalOrder.trim()) missingFields.push('Tanggal Order');
      if (!s.kelasBibit.trim()) missingFields.push('Kelas Bibit');
      if ((Number(s.ritCD) || 0) <= 0) missingFields.push('Rit CD (> 0)');
      if (!s.keterangan.trim()) missingFields.push('Alasan Sulam');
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

    try {
      setIsSubmitting(true);
      setFormMessage(null);

      const items = filled.map((s) => ({
        lokasi: s.lokasi.trim().toUpperCase(),
        wilayah: s.wilayah.trim().toUpperCase(),
        tanggalOrder: s.tanggalOrder.trim(),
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
          dateStr: formatOrderDateIndoLong(filled[0].tanggalOrder) || getIndonesianDateString(new Date()),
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
    setActiveFormDoc(
      buildSulamPrintDocFromTicket(
        t,
        formatOrderDateIndoLong(t.tanggalOrder) || getIndonesianDateString(new Date(t.createdAt))
      )
    );
    setIsPreviewModalOpen(true);
  };

  const openLinkedElPreview = async (elId?: number | null, preloadedEl?: ExceptionLetterDoc | null) => {
    if (preloadedEl && preloadedEl.alasanDigunakan) {
      setElModalState({ isOpen: true, mode: 'preview', doc: preloadedEl });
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

  const elRequiredSlots = slots.filter((s) => {
    const cleanLok = s.lokasi.trim().toUpperCase();
    return Boolean(cleanLok) && s.usiaVal !== null && s.usiaVal > -5;
  });
  const unapprovedElSlots = elRequiredSlots.filter((s) => {
    const cleanLok = s.lokasi.trim().toUpperCase();
    return !s.approvedEl && !approvedElMap[cleanLok];
  });

  const openCreateElModal = () => {
    const targetSlots = unapprovedElSlots.length > 0 ? unapprovedElSlots : elRequiredSlots;
    const lokasiStr = targetSlots.map((s) => s.lokasi.trim().toUpperCase()).join(', ');
    const wilayahStr = Array.from(
      new Set(targetSlots.map((s) => s.wilayah.trim().toUpperCase()).filter(Boolean))
    ).join(', ');
    const temuanLines = targetSlots.map(
      (s, idx) => `${idx + 1}. Lokasi ${s.lokasi.trim().toUpperCase()} = F${s.usiaVal ?? ''}`
    );
    if (temuanLines.length > 0) temuanLines.push('Disulam');
    const formatQtyDetail = (s: (typeof targetSlots)[number]) => {
      const rit = Number(s.ritCD) || 0;
      const kelas = (s.kelasBibit || '').trim();
      return kelas && kelas !== '-' ? `${rit} Rit CD (${kelas})` : `${rit} Rit CD`;
    };
    const formatQtyLine = (s: (typeof targetSlots)[number]) => {
      const lok = s.lokasi.trim().toUpperCase();
      return `${lok} = ${formatQtyDetail(s)}`;
    };
    const qtyLines = ['Kebutuhan bibit sulam', ...targetSlots.map(formatQtyLine)];
    const firstOrderDate = targetSlots.find((s) => s.tanggalOrder?.trim())?.tanggalOrder?.trim() || '';

    setElTutorialState((prev) => ({ ...prev, isOpen: false }));
    setElModalState({
      isOpen: true,
      mode: 'create',
      doc: {
        tanggal: firstOrderDate || new Date(),
        verifikasiCcp: false,
        ketidaksesuaianProses: true,
        lokasi: lokasiStr,
        wilayah: wilayahStr,
        prosesAktivitas: 'Sulam',
        jenisKetidaksesuaian: temuanLines.join('\n'),
        alasanDigunakan: '',
        quantityText: qtyLines.join('\n'),
        eksepsiKaliKe: 1,
        catatan: '',
        items: targetSlots.map((s, idx) => ({
          lokasi: s.lokasi.trim().toUpperCase(),
          wilayah: s.wilayah.trim().toUpperCase(),
          tanggal: s.tanggalOrder?.trim() || firstOrderDate || undefined,
          usia: s.usiaVal,
          ritCD: Number(s.ritCD) || 0,
          kelasBibit: s.kelasBibit,
          jenisKetidaksesuaian: `${idx + 1}. Lokasi ${s.lokasi.trim().toUpperCase()} = F${s.usiaVal ?? ''}\nDisulam`,
          quantityText:
            targetSlots.length > 1
              ? `Kebutuhan bibit sulam\n${formatQtyDetail(s)}`
              : `Kebutuhan bibit sulam\n${formatQtyLine(s)}`,
        })),
      },
    });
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

  const visibleTickets = lockedWilayah
    ? tickets.filter((t) => extractTicketWilayahList(t).includes(lockedWilayah))
    : tickets;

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
            <span className="text-emerald-600 dark:text-emerald-400 font-bold">4. Manager FM</span>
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
            const scopedLokasiList = lockedWilayah
              ? lokasiList.filter((item) => String(item.wilayah || '').trim().toUpperCase() === lockedWilayah)
              : lokasiList;
            const lokasiQuery = slot.lokasiSearch.trim().toUpperCase();
            const filteredLokasiList = scopedLokasiList.filter((item) =>
              !lokasiQuery ? true : item.lokasi.trim().toUpperCase().startsWith(lokasiQuery)
            );
            const isUnregisteredQuery = Boolean(lokasiQuery && filteredLokasiList.length === 0);
            const isLokOpen = openLokasiSlotId === slot.id;
            const isLocationElBlocked = slot.usiaVal !== null && slot.usiaVal > -5;
            const hasSlotApprovedEl = Boolean(
              slot.approvedEl || approvedElMap[slot.lokasi.trim().toUpperCase()]
            );

            return (
              <div
                key={slot.id}
                className="p-3.5 sm:p-4 rounded-2xl bg-slate-50/70 dark:bg-slate-800/35 border border-slate-200/90 dark:border-slate-700/80 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-200/70 dark:border-slate-700/70">
                  <span className="text-[11px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                    Lokasi Order #{slotIdx + 1}
                  </span>
                  {slots.length > 1 && canFormEdit && (
                    <button
                      type="button"
                      onClick={() => {
                        setSlots((prev) => prev.filter((item) => item.id !== slot.id));
                        setFormMessage((prev) => {
                          if (!prev || prev.type !== 'error') return prev;
                          const isElLookupMsg =
                            prev.text.includes('melebihi F-5') || prev.text.includes('Form EL Approved');
                          return isElLookupMsg ? prev : null;
                        });
                      }}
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
                          const exactMatch = trimmed
                            ? scopedLokasiList.find((l) => l.lokasi.trim().toUpperCase() === trimmed)
                            : undefined;
                          if (exactMatch) {
                            handleLokasiChange(slot.id, exactMatch.lokasi);
                          } else {
                            updateSlot(slot.id, {
                              lokasi: '',
                              lokasiSearch: val,
                              wilayah: '',
                              usiaDisplay: '',
                              usiaVal: null,
                              lastOrderDate: null,
                              lastOrderRit: null,
                              lastDropDate: null,
                              dropRitTotal: null,
                              orderedSpeks: [],
                              droppedSpeks: [],
                              approvedEl: null,
                              pendingEl: null,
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
                        {isUnregisteredQuery ? (
                          <div className="p-3 text-center text-rose-600 dark:text-rose-400 font-semibold text-xs">
                            Kode lokasi tidak terdaftar pada daftar dropdown wilayah tugas Anda
                          </div>
                        ) : filteredLokasiList.length === 0 ? (
                          <div className="p-3 text-center text-slate-400 text-xs">
                            Lokasi tidak ditemukan pada daftar dropdown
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
                              className={`w-full px-3 py-2 text-left text-xs hover:bg-emerald-50 dark:hover:bg-emerald-950/40 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 cursor-pointer transition-colors ${
                                slot.lokasi === item.lokasi
                                  ? 'bg-emerald-50 dark:bg-emerald-950/40 font-bold text-emerald-700 dark:text-emerald-400'
                                  : 'text-slate-700 dark:text-slate-300'
                              }`}
                            >
                              <span className="font-bold shrink-0">{item.lokasi}</span>
                              <div className="flex items-center gap-1 flex-wrap sm:justify-end">
                                {(item.lastOrderDate || (item.lastOrderRit ?? 0) > 0) && (
                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 font-bold whitespace-nowrap">
                                    Order: {formatShortSulamIndoDate(item.lastOrderDate)} • {item.lastOrderRit ?? 0} Rit
                                  </span>
                                )}
                                {(item.lastDropDate || (item.dropRitTotal ?? 0) > 0) && (
                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-300 font-bold whitespace-nowrap">
                                    Drop: {formatShortSulamIndoDate(item.lastDropDate)} • {item.dropRitTotal ?? 0} Rit
                                  </span>
                                )}
                                {item.umurForcing !== null && item.umurForcing !== undefined && (
                                  <span
                                    className={`text-[10px] px-1.5 py-0.5 rounded border font-bold whitespace-nowrap ${
                                      item.umurForcing > -5
                                        ? 'bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                                        : 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                                    }`}
                                  >
                                    Umur Forcing {item.umurForcing}
                                    {item.umurForcing > -5 ? ' (EL)' : ''}
                                  </span>
                                )}
                                {item.wilayah && (
                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 font-semibold whitespace-nowrap">
                                    {item.wilayah}
                                  </span>
                                )}
                              </div>
                            </button>
                          ))
                        )}
                      </div>
                    )}

                    {slot.lokasi &&
                      (slot.lastOrderDate ||
                        (slot.lastOrderRit ?? 0) > 0 ||
                        slot.lastDropDate ||
                        (slot.dropRitTotal ?? 0) > 0) && (
                        <div className="mt-1 flex flex-wrap items-center gap-1">
                          {(slot.lastOrderDate || (slot.lastOrderRit ?? 0) > 0) && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300">
                              <Clock className="w-3 h-3 shrink-0" />
                              Order terakhir: {formatShortSulamIndoDate(slot.lastOrderDate)} • {slot.lastOrderRit ?? 0} Rit
                            </span>
                          )}
                          {(slot.lastDropDate || (slot.dropRitTotal ?? 0) > 0) && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-lg bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800 text-sky-800 dark:text-sky-300">
                              <Clock className="w-3 h-3 shrink-0" />
                              Drop terakhir: {formatShortSulamIndoDate(slot.lastDropDate)} • {slot.dropRitTotal ?? 0} Rit
                            </span>
                          )}
                        </div>
                      )}
                  </div>

                  {/* 2. Wilayah */}
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Wilayah</label>
                    <input
                      type="text"
                      value={slot.wilayah || lockedWilayah}
                      readOnly={
                        Boolean(lockedWilayah) ||
                        lokasiList.some(
                          (l) => l.lokasi.trim().toUpperCase() === slot.lokasi.trim().toUpperCase() && Boolean(l.wilayah)
                        )
                      }
                      onChange={(e) => {
                        if (lockedWilayah) return;
                        updateSlot(slot.id, { wilayah: e.target.value.toUpperCase() });
                      }}
                      placeholder=""
                      className={`w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold text-xs ${
                        Boolean(lockedWilayah) ||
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
                      className={`w-full px-3 py-2 rounded-xl border font-semibold cursor-not-allowed text-xs ${
                        isLocationElBlocked && !hasSlotApprovedEl
                          ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-400 dark:border-rose-700 text-rose-700 dark:text-rose-300'
                          : 'bg-slate-100 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    />
                    {isLocationElBlocked && (
                      <div className="mt-1 space-y-1">
                        {!hasSlotApprovedEl && (
                          <p className="text-[10px] font-bold text-rose-600 dark:text-rose-400 leading-snug">
                            Lokasi {slot.lokasi} sudah melebihi F-5 (Umur Forcing: {slot.usiaVal} / EL), sehingga tidak dapat dilakukan order sulam.
                          </p>
                        )}
                        {hasSlotApprovedEl ? (
                          <button
                            type="button"
                            onClick={() =>
                              openLinkedElPreview(
                                (slot.approvedEl?.id || approvedElMap[slot.lokasi.trim().toUpperCase()]?.id),
                                slot.approvedEl || null
                              )
                            }
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-emerald-700 text-[10px] font-extrabold cursor-pointer"
                          >
                            <Link2 className="w-3 h-3" />
                            <span>
                              EL Approved ({slot.approvedEl?.nomorEl || approvedElMap[slot.lokasi.trim().toUpperCase()]?.nomorEl}) — Siap Diorder
                            </span>
                          </button>
                        ) : (slot.pendingEl || pendingElMap[slot.lokasi.trim().toUpperCase()]) ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-50 border border-amber-300 text-amber-800 text-[10px] font-bold">
                            <Clock className="w-3 h-3" />
                            <span>
                              Form EL {(slot.pendingEl || pendingElMap[slot.lokasi.trim().toUpperCase()])?.nomorEl}:{' '}
                              {(slot.pendingEl || pendingElMap[slot.lokasi.trim().toUpperCase()])?.status}
                            </span>
                          </span>
                        ) : null}
                      </div>
                    )}
                  </div>
                </div>

                {/* Deret 2: Tanggal Order, Kelas Bibit, Rit CD, Alasan Sulam */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
                  {/* 4. Tanggal Order */}
                  <div data-el-tour={`order-tanggal-${slot.id}`}>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-slate-500" />
                      <span>
                        Tanggal Order <span className="text-rose-500">*</span>
                      </span>
                    </label>
                    <SulamDatePicker
                      value={slot.tanggalOrder}
                      onChange={(val) => updateSlot(slot.id, { tanggalOrder: val })}
                      disabled={!canFormEdit}
                    />
                  </div>

                  {/* 5. Kelas Bibit (dengan keterangan Ada Order & Ada Drop di bawah kotak input agar sejajar rapi) */}
                  <div data-el-tour={`order-kelas-${slot.id}`}>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Kelas Bibit <span className="text-rose-500">*</span>
                    </label>
                    <SulamSelectDropdown
                      value={slot.kelasBibit}
                      options={buildOrderAndDropSpekDropdownOptions(slot.orderedSpeks, slot.droppedSpeks)}
                      onChange={(val) => updateSlot(slot.id, { kelasBibit: val })}
                      placeholder="Pilih Kelas Bibit"
                      triggerClassName="py-2 bg-white dark:bg-slate-800 border"
                    />
                    {(slot.orderedSpeks.length > 0 || slot.droppedSpeks.length > 0) && (
                      <div className="mt-1 space-y-0.5 text-[10px] font-bold leading-snug">
                        {slot.orderedSpeks.length > 0 && (
                          <div className="text-emerald-600 dark:text-emerald-400 break-words">
                            Ada order: {slot.orderedSpeks.join(', ')}
                          </div>
                        )}
                        {slot.droppedSpeks.length > 0 && (
                          <div className="text-teal-600 dark:text-teal-400 break-words">
                            Ada drop: {slot.droppedSpeks.join(', ')}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* 5. Rit CD */}
                  <div data-el-tour={`order-rit-${slot.id}`}>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Rit CD <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="number"
                      min="1"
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
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Alasan Sulam <span className="text-rose-500">*</span>
                    </label>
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
              disabled={!canFormEdit || slots.length >= MAX_SULAM_TICKET_ITEMS}
              onClick={() =>
                setSlots((prev) =>
                  prev.length >= MAX_SULAM_TICKET_ITEMS ? prev : [...prev, createEmptyOrderSlot()]
                )
              }
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 py-2 px-4 rounded-xl border border-dashed border-emerald-400 dark:border-emerald-700 bg-emerald-50/60 dark:bg-emerald-950/30 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 disabled:opacity-45 disabled:cursor-not-allowed text-emerald-700 dark:text-emerald-300 font-bold transition-colors cursor-pointer text-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah Lokasi ({slots.length}/{MAX_SULAM_TICKET_ITEMS})</span>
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
                    dateStr:
                      formatOrderDateIndoLong(filled[0].tanggalOrder) ||
                      getIndonesianDateString(new Date()),
                    pemohonName: user?.name || user?.email || 'User Wilayah',
                  });
                  setIsPreviewModalOpen(true);
                }}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 font-bold transition-all shadow-xs cursor-pointer text-xs"
              >
                <Printer className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>Generate Form Fisik (Preview &amp; Cetak)</span>
              </button>

              {unapprovedElSlots.length > 0 && canFormEdit && (
                <button
                  type="button"
                  data-el-tour="order-isi-el-btn"
                  onClick={openCreateElModal}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-rose-300 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 font-bold transition-all shadow-xs cursor-pointer text-xs"
                >
                  <FileWarning className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                  <span>Isi Form EL</span>
                </button>
              )}

              <button
                type="submit"
                disabled={!canFormEdit || isSubmitting || getFilledSlots().length === 0}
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
            <h2 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
              <CheckSquare className="w-5 h-5 text-emerald-600" />
              <span>Daftar Pengajuan Tiket Order Sulam</span>
              {ticketSearchFilter && (
                <button
                  type="button"
                  onClick={() => setTicketSearchFilter('')}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700 hover:bg-emerald-200 cursor-pointer"
                >
                  <span>Tiket: {ticketSearchFilter}</span>
                  <XCircle className="w-3.5 h-3.5" />
                </button>
              )}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Riwayat pengajuan order, cetak dokumen F/NS/PLT/PL.06, serta status approval berjenjang
              {lockedWilayah ? ` • Terkunci wilayah ${lockedWilayah}` : ''}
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
          ) : visibleTickets.length === 0 ? (
            <div className="py-14 text-center text-slate-400 bg-slate-50/50 dark:bg-slate-800/30 rounded-2xl border border-slate-200/60 dark:border-slate-800">
              <Info className="w-8 h-8 mx-auto opacity-30 mb-2" />
              <p className="text-xs font-semibold">Belum ada pengajuan tiket order sulam.</p>
            </div>
          ) : (
            visibleTickets.map((t) => {
              const ticketItems = parseSulamTicketItems(t);
              return (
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
                    {ticketItems.length > 1 && (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                        {ticketItems.length} Lokasi Order
                      </span>
                    )}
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

                    {(t.exceptionLetterId || t.exceptionLetterNo) && (
                      <button
                        type="button"
                        onClick={() => openLinkedElPreview(t.exceptionLetterId, t.exceptionLetter)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 text-rose-700 dark:text-rose-300 font-bold text-[11px] transition-colors cursor-pointer"
                      >
                        <Link2 className="w-3 h-3" />
                        <span>Form EL ({t.exceptionLetterNo || 'EL'})</span>
                      </button>
                    )}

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

                <SulamTicketItemsDisplay ticket={t} />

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

                {/* Ringkasan Progress Approval: Diajukan | Disetujui (tengah Ka Wil & Ka Bag) | Mengetahui (Manager FM) */}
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

                    {/* Level 3: Manager FM + link Form Cetak */}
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
                        <span className="truncate">3. Manager FM</span>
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
              );
            })
          )}
        </div>
      </div>

      {/* 3. SHARED PRINT MODAL F/NS/PLT/PL.06 */}
      <SulamPrintFormModal
        isOpen={isPreviewModalOpen}
        onClose={() => setIsPreviewModalOpen(false)}
        doc={activeFormDoc}
      />

      {/* 3B. MODAL FORM EXCEPTION LETTER (F/QAP/03.02) */}
      <SulamExceptionLetterModal
        isOpen={elModalState.isOpen}
        mode={elModalState.mode}
        initialDoc={elModalState.doc}
        onClose={() => setElModalState((prev) => ({ ...prev, isOpen: false }))}
        onSubmitted={async (savedDoc, message) => {
          setElModalState((prev) => ({ ...prev, isOpen: false }));
          setFormMessage({ type: 'success', text: message });
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('sulam_updated'));
          }
          const res = await fetch('/api/sulam/lookup-lokasi').catch(() => null);
          const json = res ? await res.json().catch(() => null) : null;
          if (json?.success) {
            setApprovedElMap(json.approvedElMap || {});
            setPendingElMap(json.pendingElMap || {});
            if (savedDoc?.nomorEl && savedDoc?.status) {
              setSlots((prev) =>
                prev.map((s) => {
                  const cleanLok = s.lokasi.trim().toUpperCase();
                  return cleanLok && json.pendingElMap?.[cleanLok]
                    ? { ...s, pendingEl: json.pendingElMap[cleanLok] }
                    : s;
                })
              );
            }
          }
        }}
      />

      {/* 3C. TOOLTIP POINTER TUTORIAL FORM EXCEPTION LETTER (FASE 1: FORM ORDER) */}
      <SulamAnchoredTour
        isOpen={elTutorialState.isOpen && !elModalState.isOpen}
        resetKey={elTutorialState.triggerSeq}
        onClose={() => setElTutorialState((prev) => ({ ...prev, isOpen: false }))}
        steps={(() => {
          const cleanLok = elTutorialState.lokasi.trim().toUpperCase() || 'ini';
          const usiaLbl =
            elTutorialState.usia !== null && elTutorialState.usia !== undefined
              ? `F${Math.round(elTutorialState.usia)}`
              : 'melebihi F-5';
          const sid = elTutorialState.slotId;
          const items: AnchoredTourStep[] = [
            {
              id: 'order-tanggal',
              targetSelector: `[data-el-tour="order-tanggal-${sid}"]`,
              badge: 'Fase 1 • Tahap 1',
              title: '1. Pilih Tanggal Order',
              description: `Lokasi ${cleanLok} terdeteksi ${usiaLbl} (melebihi F-5), sedangkan Wilayah dan Usia telah terisi otomatis. Lengkapi dulu Form Order di kartu ini agar otomatis terbawa ke Form EL & pratinjaunya, dimulai dengan memilih Tanggal Order.`,
              preferredPlacement: 'top',
            },
            {
              id: 'order-kelas',
              targetSelector: `[data-el-tour="order-kelas-${sid}"]`,
              badge: 'Fase 1 • Tahap 2',
              title: '2. Pilih Kelas Bibit',
              description:
                'Klik dropdown ini lalu pilih Kelas Bibit sesuai kebutuhan bibit sulam. Pilihan ini akan otomatis mengisi detail kelas bibit pada kolom Quantity Form EL dan lembar cetak.',
              preferredPlacement: 'top',
            },
            {
              id: 'order-rit',
              targetSelector: `[data-el-tour="order-rit-${sid}"]`,
              badge: 'Fase 1 • Tahap 3',
              title: '3. Isi Jumlah Rit CD',
              description:
                'Masukkan jumlah kebutuhan rit pada kolom Rit CD (persiapan untuk Form EL cukup diisi sampai kolom ini saja tanpa perlu mengisi Alasan Sulam dulu).',
              preferredPlacement: 'top',
            },
            {
              id: 'order-isi-el',
              targetSelector: '[data-el-tour="order-isi-el-btn"]',
              badge: 'Fase 1 • Tahap 4',
              title: '4. Klik Tombol Isi Form EL',
              description:
                'Setelah Tanggal Order, Kelas Bibit, dan Rit CD terisi, klik tombol Isi Form EL ini. Data Form Order akan langsung masuk ke Form EL (F/QAP/03.02), dan panduan tooltip akan berlanjut menunjuk kotak pengisian di dalam Form EL.',
              preferredPlacement: 'top',
            },
          ];
          return items;
        })()}
      />

      {/* 4. MODAL EDIT ORDER SULAM (Mendukung multi-lokasi dalam 1 tiket) */}
      <SulamEditTicketModal
        ticket={editingTicket}
        lokasiOptions={lokasiList.map((l) => l.lokasi)}
        onClose={() => setEditingTicket(null)}
        onSaved={(message) => {
          setFormMessage({ type: 'success', text: message });
          setEditingTicket(null);
          fetchTickets();
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('sulam_updated'));
            window.dispatchEvent(new CustomEvent('master_data_updated'));
          }
        }}
      />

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
