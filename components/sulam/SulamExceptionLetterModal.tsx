'use client';

import React, { useEffect, useLayoutEffect, useRef, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, FileWarning, Plus, Printer, RefreshCw, Send, Trash2, X } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import SulamDatePicker from '@/components/sulam/SulamDatePicker';
import SulamAnchoredTour, { AnchoredTourStep } from '@/components/sulam/SulamElTutorialModal';
import type { ElLocationDetail } from '@/lib/sulamExceptionHelper';

export interface ExceptionLetterDoc {
  id?: number;
  nomorEl?: string | null;
  noSurat?: string | null;
  tanggal?: string | Date | null;
  verifikasiCcp?: boolean;
  ketidaksesuaianProses?: boolean;
  lokasi: string;
  wilayah?: string | null;
  prosesAktivitas?: string | null;
  jenisKetidaksesuaian?: string | null;
  alasanDigunakan?: string | null;
  quantityText?: string | null;
  eksepsiKaliKe?: number | null;
  catatan?: string | null;
  items?: ElLocationDetail[];
  status?: string | null;
  pemohonName?: string | null;
  kaWilApprovedByName?: string | null;
  kaWilApprovedAt?: string | Date | null;
  kaBagApprovedByName?: string | null;
  kaBagApprovedAt?: string | Date | null;
  managerFmApprovedByName?: string | null;
  managerFmApprovedAt?: string | Date | null;
  snManagerApprovedByName?: string | null;
  snManagerApprovedAt?: string | Date | null;
}

interface SulamExceptionLetterModalProps {
  isOpen: boolean;
  mode: 'create' | 'edit' | 'preview';
  initialDoc: ExceptionLetterDoc | null;
  onClose: () => void;
  onSubmitted?: (savedDoc: ExceptionLetterDoc, message: string) => void;
}

function formatElIndoDate(dt?: string | Date | null): string {
  if (!dt) return '';
  const d = typeof dt === 'string' ? new Date(dt) : dt;
  if (isNaN(d.getTime())) return String(dt);
  const months = [
    'Januari',
    'Februari',
    'Maret',
    'April',
    'Mei',
    'Juni',
    'Juli',
    'Agustus',
    'September',
    'Oktober',
    'November',
    'Desember',
  ];
  const wib = new Date(d.getTime() + 7 * 60 * 60 * 1000);
  const day = String(wib.getUTCDate()).padStart(2, '0');
  const month = months[wib.getUTCMonth()] || '';
  const year = wib.getUTCFullYear();
  return `${day} ${month} ${year}`;
}

function toInputDateValue(dt?: string | Date | null): string {
  if (typeof dt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dt.trim())) {
    return dt.trim();
  }
  const d = dt ? new Date(dt) : new Date();
  if (isNaN(d.getTime())) return new Date().toISOString().slice(0, 10);
  const wib = new Date(d.getTime() + 7 * 60 * 60 * 1000);
  return `${wib.getUTCFullYear()}-${String(wib.getUTCMonth() + 1).padStart(2, '0')}-${String(
    wib.getUTCDate()
  ).padStart(2, '0')}`;
}

function renderElApprovedStamp(name?: string | null) {
  if (!name) return null;
  return (
    <div className="flex flex-col items-center justify-center">
      <img
        src="/api/sulam/approved-seal"
        alt="APPROVED"
        className="w-[66px] h-[68px] object-contain select-none pointer-events-none"
      />
    </div>
  );
}

const MAX_EL_LOCATIONS = 10;

interface ElLokasiOption {
  lokasi: string;
  wilayah: string | null;
}

interface ElCardState {
  id: string;
  verifikasiCcp: boolean;
  ketidaksesuaianProses: boolean;
  noSurat: string;
  tanggalInput: string;
  eksepsiKaliKe: number;
  lokasi: string;
  lokasiSearch: string;
  wilayah: string;
  prosesAktivitas: string;
  jenisKetidaksesuaian: string;
  alasanDigunakan: string;
  quantityText: string;
  catatan: string;
  usia?: number | null;
  ritCD?: number;
  kelasBibit?: string;
}

function makeEmptyElCard(defaultWilayah = '', defaultNoSurat = ''): ElCardState {
  const cleanWil = defaultWilayah.trim().toUpperCase();
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    verifikasiCcp: false,
    ketidaksesuaianProses: true,
    noSurat: defaultNoSurat,
    tanggalInput: toInputDateValue(new Date()),
    eksepsiKaliKe: 1,
    lokasi: '',
    lokasiSearch: '',
    wilayah: cleanWil,
    prosesAktivitas: 'Sulam',
    jenisKetidaksesuaian: '',
    alasanDigunakan: '',
    quantityText: '',
    catatan: '',
  };
}

function buildCardsFromInitialDoc(doc: ExceptionLetterDoc, lockedWilayah: string): ElCardState[] {
  const items = Array.isArray(doc.items) ? doc.items : [];
  const hasPerCardRichFields = items.some(
    (it) =>
      it.alasanDigunakan !== undefined ||
      it.jenisKetidaksesuaian !== undefined ||
      it.quantityText !== undefined ||
      it.catatan !== undefined ||
      it.noSurat !== undefined ||
      it.tanggal !== undefined
  );

  if (hasPerCardRichFields && items.length > 0) {
    return items.slice(0, MAX_EL_LOCATIONS).map((it) => {
      const cleanLok = String(it.lokasi || '').trim().toUpperCase();
      return {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        verifikasiCcp:
          it.verifikasiCcp !== undefined ? Boolean(it.verifikasiCcp) : Boolean(doc.verifikasiCcp),
        ketidaksesuaianProses:
          it.ketidaksesuaianProses !== undefined
            ? Boolean(it.ketidaksesuaianProses)
            : doc.ketidaksesuaianProses === undefined
            ? true
            : Boolean(doc.ketidaksesuaianProses),
        noSurat: it.noSurat ?? (doc.noSurat || doc.nomorEl || ''),
        tanggalInput: toInputDateValue(it.tanggal || doc.tanggal),
        eksepsiKaliKe:
          Number(it.eksepsiKaliKe ?? doc.eksepsiKaliKe) > 0
            ? Number(it.eksepsiKaliKe ?? doc.eksepsiKaliKe)
            : 1,
        lokasi: cleanLok,
        lokasiSearch: cleanLok,
        wilayah: String(it.wilayah || doc.wilayah || lockedWilayah || '').trim().toUpperCase(),
        prosesAktivitas: it.prosesAktivitas || doc.prosesAktivitas || 'Sulam',
        jenisKetidaksesuaian: it.jenisKetidaksesuaian ?? (doc.jenisKetidaksesuaian || ''),
        alasanDigunakan: it.alasanDigunakan ?? (doc.alasanDigunakan || ''),
        quantityText: it.quantityText ?? (doc.quantityText || ''),
        catatan: it.catatan ?? (doc.catatan || ''),
        usia: it.usia ?? null,
        ritCD: it.ritCD ?? 0,
        kelasBibit: it.kelasBibit ?? '',
      };
    });
  }

  const firstLok =
    items[0]?.lokasi?.trim().toUpperCase() ||
    String(doc.lokasi || '')
      .split(/[,;\n]+/)
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean)[0] ||
    '';
  const firstWil =
    items[0]?.wilayah?.trim().toUpperCase() ||
    String(doc.wilayah || lockedWilayah || '')
      .split(/[,;\n]+/)
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean)[0] ||
    '';

  return [
    {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      verifikasiCcp: Boolean(doc.verifikasiCcp),
      ketidaksesuaianProses:
        doc.ketidaksesuaianProses === undefined ? true : Boolean(doc.ketidaksesuaianProses),
      noSurat: doc.noSurat || doc.nomorEl || '',
      tanggalInput: toInputDateValue(doc.tanggal),
      eksepsiKaliKe: Number(doc.eksepsiKaliKe) > 0 ? Number(doc.eksepsiKaliKe) : 1,
      lokasi: firstLok,
      lokasiSearch: firstLok,
      wilayah: firstWil,
      prosesAktivitas: doc.prosesAktivitas || 'Sulam',
      jenisKetidaksesuaian: doc.jenisKetidaksesuaian || '',
      alasanDigunakan: doc.alasanDigunakan || '',
      quantityText: doc.quantityText || '',
      catatan: doc.catatan || '',
      usia: items[0]?.usia ?? null,
      ritCD: items[0]?.ritCD ?? 0,
      kelasBibit: items[0]?.kelasBibit ?? '',
    },
  ];
}

function summarizeCardField(
  cards: ElCardState[],
  getter: (c: ElCardState) => string,
  kind: 'temuan' | 'quantity' | 'text' = 'text'
): string {
  const nonEmpty = cards
    .map((c) => ({ lok: c.lokasi.trim().toUpperCase(), val: getter(c).trim() }))
    .filter((x) => x.val);
  if (nonEmpty.length === 0) return '';

  const normalizeLokWord = (text: string) => text.replace(/\bLok\.\s*/gi, 'Lokasi ');

  if (cards.length <= 1 || nonEmpty.length === 1) {
    return kind === 'temuan' ? normalizeLokWord(nonEmpty[0].val) : nonEmpty[0].val;
  }

  return nonEmpty
    .map((x, idx) => {
      const locHeader = `${idx + 1}. Lokasi ${x.lok || `#${idx + 1}`}`;
      if (kind === 'temuan') {
        const cleaned = normalizeLokWord(x.val);
        if (/^\d+\.\s*Lokasi\b/i.test(cleaned)) {
          return cleaned.replace(/^\d+\.\s*/, `${idx + 1}. `);
        }
        if (/^Lokasi\b/i.test(cleaned)) {
          return `${idx + 1}. ${cleaned}`;
        }
        return `${locHeader}\n${cleaned}`;
      }
      if (kind === 'quantity') {
        const escLok = x.lok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const cleanedQty = x.lok
          ? x.val.replace(new RegExp(`^\\s*${escLok}\\s*=\\s*`, 'gim'), '')
          : x.val;
        return `${locHeader}\n${cleanedQty}`;
      }
      return `${locHeader}\n${x.val}`;
    })
    .join('\n\n');
}

/**
 * Shared Form Exception Letter (F/QAP/03.02) modal supporting multi-card Create, Edit (Revisi), and Print/Preview.
 */
export default function SulamExceptionLetterModal({
  isOpen,
  mode,
  initialDoc,
  onClose,
  onSubmitted,
}: SulamExceptionLetterModalProps) {
  const { user } = useAuth();
  const userRole = String(user?.role || '').trim().toLowerCase();
  const userWilayah = user?.wilayah ? String(user.wilayah).trim().toUpperCase() : '';
  const isSuperOrAdmin = userRole === 'super_admin' || userRole === 'admin';
  const lockedWilayah = !isSuperOrAdmin && userWilayah && userWilayah !== 'ALL' ? userWilayah : '';

  const [cards, setCards] = useState<ElCardState[]>(() => [makeEmptyElCard()]);
  const [lokasiList, setLokasiList] = useState<ElLokasiOption[]>([]);
  const [openLokasiCardId, setOpenLokasiCardId] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);
  const [dropdownPos, setDropdownPos] = useState<{ top: number; left: number; width: number } | null>(
    null
  );
  const cardInputRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const dropdownPopupRef = useRef<HTMLDivElement | null>(null);
  const [showPrintPreviewInEdit, setShowPrintPreviewInEdit] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [autoNomorEl, setAutoNomorEl] = useState('');
  const [isPhase2TourOpen, setIsPhase2TourOpen] = useState(false);
  const [phase2TourSeq, setPhase2TourSeq] = useState(0);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isOpen || !initialDoc) {
      setIsPhase2TourOpen(false);
      return;
    }
    const initialCards = buildCardsFromInitialDoc(initialDoc, lockedWilayah);
    setCards(initialCards);
    setAutoNomorEl(initialDoc.noSurat || initialDoc.nomorEl || '');
    setOpenLokasiCardId(null);
    setShowPrintPreviewInEdit(false);
    setErrorText(null);
    if (mode === 'create') {
      setIsPhase2TourOpen(true);
      setPhase2TourSeq((n) => n + 1);
    } else {
      setIsPhase2TourOpen(false);
    }
  }, [isOpen, initialDoc, lockedWilayah, mode]);

  useEffect(() => {
    if (!isOpen || mode !== 'create') return;
    let active = true;
    fetch('/api/sulam/exception-letter?nextNumber=true', { cache: 'no-store' })
      .then((res) => res.json())
      .then((json) => {
        if (!active || !json?.success || !json?.nextNomorEl) return;
        const nextNo = String(json.nextNomorEl).trim();
        setAutoNomorEl(nextNo);
        setCards((prev) =>
          prev.map((c) => ({
            ...c,
            noSurat: c.noSurat?.trim() ? c.noSurat : nextNo,
          }))
        );
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, [isOpen, mode]);

  useEffect(() => {
    if (!isOpen || (mode !== 'create' && mode !== 'edit')) return;
    let active = true;
    fetch('/api/sulam/lookup-lokasi')
      .then((res) => res.json())
      .then((json) => {
        const rawList = Array.isArray(json?.lokasiList)
          ? json.lokasiList
          : Array.isArray(json?.data)
          ? json.data
          : null;
        if (!active || !json?.success || !rawList) return;
        const mapped: ElLokasiOption[] = rawList
          .map((d: any) => ({
            lokasi: String(d?.lokasi || '').trim().toUpperCase(),
            wilayah: d?.wilayah ? String(d.wilayah).trim().toUpperCase() : null,
          }))
          .filter((d: ElLokasiOption) => Boolean(d.lokasi));
        setLokasiList(mapped);
        setCards((prev) =>
          prev.map((c) => {
            if (!c.lokasi || c.wilayah) return c;
            const found = mapped.find((m) => m.lokasi === c.lokasi.trim().toUpperCase());
            return found?.wilayah ? { ...c, wilayah: found.wilayah } : c;
          })
        );
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, [isOpen, mode]);

  const computeDropdownPos = useCallback((cardId: string) => {
    const el = cardInputRefs.current[cardId];
    if (!el || typeof window === 'undefined') return null;
    const rect = el.getBoundingClientRect();
    const width = Math.max(rect.width, 220);
    const vw = window.innerWidth;
    return {
      top: rect.bottom + 4,
      left: Math.max(12, Math.min(rect.left, vw - width - 12)),
      width,
    };
  }, []);

  useLayoutEffect(() => {
    if (!openLokasiCardId) return;
    const pos = computeDropdownPos(openLokasiCardId);
    if (pos) setDropdownPos(pos);
  }, [openLokasiCardId, computeDropdownPos]);

  useEffect(() => {
    if (!openLokasiCardId) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      const triggerEl = cardInputRefs.current[openLokasiCardId];
      if (triggerEl?.contains(target) || dropdownPopupRef.current?.contains(target)) {
        return;
      }
      setOpenLokasiCardId(null);
    };
    const handleReposition = () => {
      const pos = computeDropdownPos(openLokasiCardId);
      if (pos) setDropdownPos(pos);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [openLokasiCardId, computeDropdownPos]);

  if (!isOpen || !initialDoc) return null;

  const isEditable = mode === 'create' || mode === 'edit';
  const isShowingPaper = mode === 'preview' || showPrintPreviewInEdit;

  const scopedLokasiList = lockedWilayah
    ? lokasiList.filter((item) => (item.wilayah || '').trim().toUpperCase() === lockedWilayah)
    : lokasiList;

  const updateCard = (cardId: string, patch: Partial<ElCardState>) => {
    setCards((prev) => prev.map((c) => (c.id === cardId ? { ...c, ...patch } : c)));
  };

  const printCards: ExceptionLetterDoc[] = isEditable
    ? (() => {
        const firstCard = cards[0] || makeEmptyElCard(lockedWilayah, autoNomorEl);
        const combinedLokasi = cards
          .map((c) => (c.lokasi || c.lokasiSearch).trim().toUpperCase())
          .filter(Boolean)
          .join(', ');
        const combinedWilayah = Array.from(
          new Set(cards.map((c) => c.wilayah.trim().toUpperCase()).filter(Boolean))
        ).join(', ');
        const combinedProses = Array.from(
          new Set(cards.map((c) => c.prosesAktivitas.trim()).filter(Boolean))
        ).join(', ');
        return [
          {
            ...initialDoc,
            noSurat: firstCard.noSurat || autoNomorEl || initialDoc.noSurat || initialDoc.nomorEl,
            nomorEl: firstCard.noSurat || autoNomorEl || initialDoc.nomorEl,
            tanggal: firstCard.tanggalInput
              ? new Date(`${firstCard.tanggalInput}T00:00:00Z`)
              : initialDoc.tanggal,
            verifikasiCcp: cards.some((c) => c.verifikasiCcp),
            ketidaksesuaianProses: cards.some((c) => c.ketidaksesuaianProses),
            lokasi: combinedLokasi || '-',
            wilayah: combinedWilayah || lockedWilayah || '-',
            prosesAktivitas: combinedProses || 'Sulam',
            jenisKetidaksesuaian: summarizeCardField(cards, (c) => c.jenisKetidaksesuaian, 'temuan'),
            alasanDigunakan: summarizeCardField(cards, (c) => c.alasanDigunakan, 'text'),
            quantityText: summarizeCardField(cards, (c) => c.quantityText, 'quantity'),
            eksepsiKaliKe: Math.max(1, Number(firstCard.eksepsiKaliKe) || 1),
            catatan: summarizeCardField(cards, (c) => c.catatan, 'text'),
          },
        ];
      })()
    : (() => {
        const items = Array.isArray(initialDoc.items) ? initialDoc.items : [];
        const hasRich = items.some(
          (it) =>
            it.alasanDigunakan !== undefined ||
            it.jenisKetidaksesuaian !== undefined ||
            it.quantityText !== undefined ||
            it.catatan !== undefined ||
            it.noSurat !== undefined ||
            it.tanggal !== undefined
        );
        if (hasRich && items.length > 1) {
          const itemCards = buildCardsFromInitialDoc(initialDoc, lockedWilayah);
          const combinedLokasi =
            initialDoc.lokasi?.trim() ||
            itemCards
              .map((c) => c.lokasi.trim().toUpperCase())
              .filter(Boolean)
              .join(', ');
          return [
            {
              ...initialDoc,
              noSurat: initialDoc.noSurat || initialDoc.nomorEl || itemCards[0]?.noSurat,
              lokasi: combinedLokasi || '-',
              jenisKetidaksesuaian:
                initialDoc.jenisKetidaksesuaian ||
                summarizeCardField(itemCards, (c) => c.jenisKetidaksesuaian, 'temuan'),
              alasanDigunakan:
                initialDoc.alasanDigunakan ||
                summarizeCardField(itemCards, (c) => c.alasanDigunakan, 'text'),
              quantityText:
                initialDoc.quantityText ||
                summarizeCardField(itemCards, (c) => c.quantityText, 'quantity'),
              catatan: initialDoc.catatan || summarizeCardField(itemCards, (c) => c.catatan, 'text'),
            },
          ];
        }
        return [initialDoc];
      })();

  const handleSaveOrSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorText(null);

    if (cards.length === 0) {
      setErrorText('Minimal 1 Form Lokasi EL wajib diisi.');
      return;
    }

    for (let i = 0; i < cards.length; i++) {
      const c = cards[i];
      const typed = (c.lokasi || c.lokasiSearch).trim().toUpperCase();
      if (!typed) {
        setErrorText(`Lokasi #${i + 1}: Lokasi pada Form Exception Letter wajib dipilih dari dropdown.`);
        return;
      }
      if (!c.lokasi.trim()) {
        setErrorText(`Lokasi #${i + 1}: Hanya dapat memilih lokasi yang tersedia pada daftar dropdown.`);
        return;
      }
      if (
        scopedLokasiList.length > 0 &&
        !scopedLokasiList.some((l) => l.lokasi === c.lokasi.trim().toUpperCase())
      ) {
        setErrorText(
          `Lokasi #${i + 1} (${c.lokasi}): Tidak tersedia pada daftar dropdown wilayah tugas Anda.`
        );
        return;
      }
      if (lockedWilayah && c.wilayah.trim() && c.wilayah.trim().toUpperCase() !== lockedWilayah) {
        setErrorText(
          `Lokasi #${i + 1} (${c.lokasi}): Wilayah ${c.wilayah} di luar wilayah tugas Anda (${lockedWilayah}).`
        );
        return;
      }
      if (!c.alasanDigunakan.trim()) {
        setErrorText(`Lokasi #${i + 1} (${c.lokasi}): Alasan digunakan pada Form EL wajib diisi.`);
        return;
      }
      if (!c.quantityText.trim()) {
        setErrorText(
          `Lokasi #${i + 1} (${c.lokasi}): Jumlah yang akan digunakan (Quantity) wajib diisi.`
        );
        return;
      }
    }

    const firstCard = cards[0];
    const combinedLokasi = cards.map((c) => c.lokasi.trim().toUpperCase()).filter(Boolean).join(', ');
    const combinedWilayah = Array.from(
      new Set(cards.map((c) => c.wilayah.trim().toUpperCase()).filter(Boolean))
    ).join(', ');

    const itemsPayload: ElLocationDetail[] = cards.map((c) => ({
      lokasi: c.lokasi.trim().toUpperCase(),
      wilayah: c.wilayah.trim().toUpperCase(),
      usia: c.usia ?? null,
      ritCD: c.ritCD ?? 0,
      kelasBibit: c.kelasBibit || '',
      verifikasiCcp: c.verifikasiCcp,
      ketidaksesuaianProses: c.ketidaksesuaianProses,
      noSurat: c.noSurat.trim() || null,
      tanggal: c.tanggalInput || null,
      eksepsiKaliKe: Math.max(1, Number(c.eksepsiKaliKe) || 1),
      prosesAktivitas: c.prosesAktivitas.trim() || 'Sulam',
      jenisKetidaksesuaian: c.jenisKetidaksesuaian.trim(),
      alasanDigunakan: c.alasanDigunakan.trim(),
      quantityText: c.quantityText.trim(),
      catatan: c.catatan.trim() || null,
    }));

    setSubmitting(true);
    try {
      const payload = {
        id: initialDoc.id,
        noSurat: firstCard.noSurat.trim() || null,
        tanggal: firstCard.tanggalInput ? `${firstCard.tanggalInput}T00:00:00.000Z` : undefined,
        verifikasiCcp: firstCard.verifikasiCcp,
        ketidaksesuaianProses: firstCard.ketidaksesuaianProses,
        lokasi: combinedLokasi,
        wilayah: combinedWilayah,
        prosesAktivitas: firstCard.prosesAktivitas.trim() || 'Sulam',
        jenisKetidaksesuaian: summarizeCardField(cards, (c) => c.jenisKetidaksesuaian, 'temuan'),
        alasanDigunakan: summarizeCardField(cards, (c) => c.alasanDigunakan, 'text'),
        quantityText: summarizeCardField(cards, (c) => c.quantityText, 'quantity'),
        eksepsiKaliKe: Math.max(1, Number(firstCard.eksepsiKaliKe) || 1),
        catatan: summarizeCardField(cards, (c) => c.catatan, 'text') || null,
        items: itemsPayload,
      };

      const res = await fetch('/api/sulam/exception-letter', {
        method: mode === 'edit' ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setErrorText(json.message || 'Gagal menyimpan Form Exception Letter.');
      } else {
        onSubmitted?.(json.data, json.message);
      }
    } catch {
      setErrorText('Terjadi kesalahan jaringan saat mengirim Form Exception Letter.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
    <div
      className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto animate-in fade-in duration-150"
      onClick={() => !submitting && onClose()}
    >
      <style jsx global>{`
        @media print {
          body * {
            visibility: hidden !important;
          }
          #printable-form-el,
          #printable-form-el * {
            visibility: visible !important;
          }
          #printable-form-el {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            max-width: 100% !important;
            margin: 0 !important;
            padding: 8mm !important;
            box-shadow: none !important;
            background: white !important;
            color: black !important;
          }
          .el-print-page + .el-print-page {
            break-before: page !important;
            page-break-before: always !important;
            margin-top: 0 !important;
          }
          .no-print {
            display: none !important;
          }
        }
      `}</style>

      <div
        className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl max-w-4xl w-full my-auto overflow-hidden border border-slate-200 dark:border-slate-700"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Top Toolbar */}
        <div className="no-print flex items-center justify-between gap-2.5 px-4 py-3 sm:px-6 bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">
          <div className="flex items-center gap-2 min-w-0">
            <FileWarning className="w-4 h-4 sm:w-5 sm:h-5 text-rose-600 shrink-0" />
            <h3 className="text-xs sm:text-sm font-extrabold text-slate-800 dark:text-slate-100 truncate">
              {mode === 'create'
                ? 'Pengisian Form Exception Letter (F/QAP/03.02)'
                : mode === 'edit'
                ? `Edit Form Exception Letter (${initialDoc.nomorEl || ''})`
                : `Pratinjau & Cetak Form Exception Letter (${initialDoc.nomorEl || 'F/QAP/03.02'})`}
            </h3>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isEditable && (
              <button
                type="button"
                data-el-tour="el-preview-btn"
                onClick={() => setShowPrintPreviewInEdit((p) => !p)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-700 dark:text-slate-100 text-[11px] font-bold cursor-pointer hover:bg-slate-50"
              >
                <Printer className="w-3.5 h-3.5 text-emerald-600" />
                <span>{showPrintPreviewInEdit ? 'Kembali ke Form Isi' : 'Pratinjau Cetak'}</span>
              </button>
            )}
            {isShowingPaper && (
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold shadow-xs cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Cetak / Simpan PDF</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg cursor-pointer"
              title="Tutup"
            >
              <X className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>
          </div>
        </div>

        {/* Form Edit / Create Mode */}
        {isEditable && !showPrintPreviewInEdit && (
          <form onSubmit={handleSaveOrSubmit} className="p-4 sm:p-6 space-y-4 max-h-[82vh] overflow-y-auto text-xs">
            {errorText && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-semibold">
                {errorText}
              </div>
            )}

            <div className="space-y-4">
              {cards.map((card, cardIdx) => {
                const isCardOpen = openLokasiCardId === card.id;
                const query = card.lokasiSearch.trim().toUpperCase();
                const matchingCardLocations = scopedLokasiList.filter((item) =>
                  !query ? true : item.lokasi.startsWith(query)
                );
                const isUnregisteredQuery = Boolean(query && matchingCardLocations.length === 0);
                const hasMasterWilayah =
                  Boolean(lockedWilayah) ||
                  scopedLokasiList.some(
                    (l) => l.lokasi === card.lokasi.trim().toUpperCase() && Boolean(l.wilayah)
                  );

                return (
                  <div
                    key={card.id}
                    className={`space-y-4 ${
                      cards.length > 1
                        ? 'p-4 rounded-2xl bg-slate-50/60 dark:bg-slate-800/30 border border-slate-200 dark:border-slate-700'
                        : ''
                    }`}
                  >
                    {cards.length > 1 && (
                      <div className="flex items-center justify-between pb-2 border-b border-slate-200/80 dark:border-slate-700">
                        <span className="text-[11px] font-black uppercase tracking-wider text-rose-600 dark:text-rose-400">
                          Form EL Lokasi #{cardIdx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            if (openLokasiCardId === card.id) setOpenLokasiCardId(null);
                            setCards((prev) => prev.filter((item) => item.id !== card.id));
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Hapus</span>
                        </button>
                      </div>
                    )}

                    {/* Verifikasi CCP & Ketidaksesuaian Proses */}
                    <div
                      data-el-tour={cardIdx === 0 ? 'el-ccp' : undefined}
                      className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700"
                    >
                      <label className="flex items-center gap-2 font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={card.verifikasiCcp}
                          onChange={(e) => updateCard(card.id, { verifikasiCcp: e.target.checked })}
                          className="w-4 h-4 accent-emerald-600 rounded"
                        />
                        <span>Verifikasi CCP</span>
                      </label>
                      <label className="flex items-center gap-2 font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={card.ketidaksesuaianProses}
                          onChange={(e) =>
                            updateCard(card.id, { ketidaksesuaianProses: e.target.checked })
                          }
                          className="w-4 h-4 accent-emerald-600 rounded"
                        />
                        <span>Ketidak-sesuaian Proses/Hasil Kerja Berdasarkan Standard / Spesifikasi</span>
                      </label>
                    </div>

                    {/* No, Tanggal, Surat Eksepsi Kali Ke */}
                    <div
                      data-el-tour={cardIdx === 0 ? 'el-header-meta' : undefined}
                      className="grid grid-cols-1 sm:grid-cols-3 gap-3"
                    >
                      <div>
                        <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">No</label>
                        <input
                          type="text"
                          value={card.noSurat || autoNomorEl}
                          readOnly
                          disabled
                          className="w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-bold text-center cursor-not-allowed"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                          Tanggal
                        </label>
                        <SulamDatePicker
                          value={card.tanggalInput}
                          onChange={(val) => updateCard(card.id, { tanggalInput: val })}
                          textAlign="center"
                          triggerClassName="border border-slate-200 dark:border-slate-700 py-2"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                          Surat Eksepsi Kali Ke
                        </label>
                        <input
                          type="number"
                          min="1"
                          value={card.eksepsiKaliKe}
                          onChange={(e) =>
                            updateCard(card.id, {
                              eksepsiKaliKe: Math.max(1, parseInt(e.target.value, 10) || 1),
                            })
                          }
                          className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 font-bold text-center [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                        />
                      </div>
                    </div>

                    {/* Lokasi, Wilayah, Proses/Aktivitas */}
                    <div
                      data-el-tour={cardIdx === 0 ? 'el-loc-wil' : undefined}
                      className="grid grid-cols-1 sm:grid-cols-3 gap-3"
                    >
                      <div>
                        <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                          Lokasi <span className="text-rose-500">*</span>
                        </label>
                        <div
                          ref={(el) => {
                            cardInputRefs.current[card.id] = el;
                          }}
                          className="relative"
                        >
                          <input
                            type="text"
                            value={isCardOpen ? card.lokasiSearch : card.lokasi || ''}
                            onChange={(e) => {
                              const val = e.target.value.toUpperCase();
                              const trimmed = val.trim();
                              const exactMatch = trimmed
                                ? scopedLokasiList.find((l) => l.lokasi === trimmed)
                                : undefined;
                              if (exactMatch) {
                                updateCard(card.id, {
                                  lokasi: exactMatch.lokasi,
                                  lokasiSearch: exactMatch.lokasi,
                                  wilayah: exactMatch.wilayah || lockedWilayah || '',
                                });
                              } else {
                                updateCard(card.id, {
                                  lokasi: '',
                                  lokasiSearch: val,
                                  wilayah: '',
                                });
                              }
                              const pos = computeDropdownPos(card.id);
                              if (pos) setDropdownPos(pos);
                              setOpenLokasiCardId(card.id);
                            }}
                            onFocus={() => {
                              updateCard(card.id, { lokasiSearch: card.lokasi || '' });
                              const pos = computeDropdownPos(card.id);
                              if (pos) setDropdownPos(pos);
                              setOpenLokasiCardId(card.id);
                            }}
                            placeholder="Pilih Lokasi"
                            className="w-full pl-8 pr-8 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 font-bold text-center focus:outline-none focus:ring-2 focus:ring-emerald-500"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (isCardOpen) {
                                setOpenLokasiCardId(null);
                              } else {
                                updateCard(card.id, { lokasiSearch: card.lokasi || '' });
                                const pos = computeDropdownPos(card.id);
                                if (pos) setDropdownPos(pos);
                                setOpenLokasiCardId(card.id);
                              }
                            }}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5 cursor-pointer"
                          >
                            <ChevronDown
                              className={`w-4 h-4 transition-transform duration-200 ${
                                isCardOpen ? 'rotate-180 text-emerald-600' : ''
                              }`}
                            />
                          </button>
                        </div>
                        {isUnregisteredQuery && (
                          <p className="mt-1 text-[10px] font-semibold text-rose-600 dark:text-rose-400">
                            Kode lokasi tidak ditemukan pada daftar dropdown
                          </p>
                        )}
                      </div>

                      <div>
                        <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                          Wilayah
                        </label>
                        <input
                          type="text"
                          value={card.wilayah || lockedWilayah}
                          readOnly={hasMasterWilayah}
                          onChange={(e) => {
                            if (hasMasterWilayah) return;
                            updateCard(card.id, { wilayah: e.target.value.toUpperCase() });
                          }}
                          className={`w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold text-center ${
                            hasMasterWilayah
                              ? 'bg-slate-100 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 cursor-not-allowed'
                              : 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                          }`}
                        />
                      </div>

                      <div>
                        <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                          Proses/Aktivitas
                        </label>
                        <input
                          type="text"
                          value={card.prosesAktivitas}
                          onChange={(e) => updateCard(card.id, { prosesAktivitas: e.target.value })}
                          className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 font-semibold text-center"
                        />
                      </div>
                    </div>

                    {/* Jenis ketidaksesuaian / temuan */}
                    <div data-el-tour={cardIdx === 0 ? 'el-temuan' : undefined}>
                      <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Jenis ketidaksesuaian / temuan
                      </label>
                      <textarea
                        rows={3}
                        value={card.jenisKetidaksesuaian}
                        onChange={(e) =>
                          updateCard(card.id, { jenisKetidaksesuaian: e.target.value })
                        }
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 font-medium text-justify"
                      />
                    </div>

                    {/* Alasan digunakan & Jumlah yang akan digunakan */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div data-el-tour={cardIdx === 0 ? 'el-alasan' : undefined}>
                        <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                          Alasan digunakan <span className="text-rose-500">*</span>
                        </label>
                        <textarea
                          rows={4}
                          value={card.alasanDigunakan}
                          onChange={(e) => updateCard(card.id, { alasanDigunakan: e.target.value })}
                          className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 font-medium text-justify"
                        />
                      </div>
                      <div data-el-tour={cardIdx === 0 ? 'el-qty' : undefined}>
                        <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                          Jumlah yang akan digunakan (Quantity) <span className="text-rose-500">*</span>
                        </label>
                        <textarea
                          rows={4}
                          value={card.quantityText}
                          onChange={(e) => updateCard(card.id, { quantityText: e.target.value })}
                          className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 font-medium text-justify"
                        />
                      </div>
                    </div>

                    {/* Catatan */}
                    <div data-el-tour={cardIdx === 0 ? 'el-catatan' : undefined}>
                      <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Catatan
                      </label>
                      <textarea
                        rows={2}
                        value={card.catatan}
                        onChange={(e) => updateCard(card.id, { catatan: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 font-medium text-justify"
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {openLokasiCardId && mounted && dropdownPos
              ? (() => {
                  const activeCard = cards.find((c) => c.id === openLokasiCardId);
                  if (!activeCard) return null;
                  const query = activeCard.lokasiSearch.trim().toUpperCase();
                  const filtered = scopedLokasiList.filter((item) =>
                    !query ? true : item.lokasi.startsWith(query)
                  );
                  const isUnregisteredQuery = Boolean(query && filtered.length === 0);
                  return createPortal(
                    <div
                      ref={dropdownPopupRef}
                      style={{ top: dropdownPos.top, left: dropdownPos.left, width: dropdownPos.width }}
                      onClick={(e) => e.stopPropagation()}
                      className="fixed z-[130] max-h-52 overflow-y-auto rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl divide-y divide-slate-100 dark:divide-slate-800"
                    >
                      {isUnregisteredQuery ? (
                        <div className="p-3 text-center text-rose-600 dark:text-rose-400 font-semibold text-xs">
                          Kode lokasi tidak terdaftar pada daftar dropdown wilayah tugas Anda
                        </div>
                      ) : filtered.length === 0 ? (
                        <div className="p-3 text-center text-slate-400 text-xs">
                          Lokasi tidak ditemukan pada daftar dropdown
                        </div>
                      ) : (
                        filtered.map((item) => (
                          <button
                            key={item.lokasi}
                            type="button"
                            onClick={() => {
                              updateCard(activeCard.id, {
                                lokasi: item.lokasi,
                                lokasiSearch: item.lokasi,
                                wilayah: item.wilayah || lockedWilayah || '',
                              });
                              setOpenLokasiCardId(null);
                            }}
                            className={`w-full px-3 py-2 text-left text-xs hover:bg-emerald-50 dark:hover:bg-emerald-950/40 flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                              activeCard.lokasi === item.lokasi
                                ? 'bg-emerald-50 dark:bg-emerald-950/40 font-bold text-emerald-700 dark:text-emerald-400'
                                : 'text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            <span className="font-bold">{item.lokasi}</span>
                            {item.wilayah && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 font-semibold">
                                {item.wilayah}
                              </span>
                            )}
                          </button>
                        ))
                      )}
                    </div>,
                    document.body
                  );
                })()
              : null}

            {/* Footer: Tambah Lokasi (di bawah kotak Catatan) + Batal & Ajukan Form EL */}
            <div className="pt-3 border-t border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <button
                type="button"
                data-el-tour="el-add-lokasi"
                disabled={cards.length >= MAX_EL_LOCATIONS || submitting}
                onClick={() =>
                  setCards((prev) =>
                    prev.length >= MAX_EL_LOCATIONS
                      ? prev
                      : [...prev, makeEmptyElCard(lockedWilayah, prev[0]?.noSurat || autoNomorEl)]
                  )
                }
                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 py-2 px-3.5 rounded-xl border border-dashed border-emerald-400 dark:border-emerald-700 bg-emerald-50/60 dark:bg-emerald-950/30 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 disabled:opacity-45 disabled:cursor-not-allowed text-emerald-700 dark:text-emerald-300 font-bold transition-colors cursor-pointer text-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>
                  Tambah Lokasi ({cards.length}/{MAX_EL_LOCATIONS})
                </span>
              </button>

              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={submitting}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  data-el-tour="el-submit-btn"
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-bold shadow-sm cursor-pointer"
                >
                  {submitting ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Mengirim...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      <span>{mode === 'edit' ? 'Simpan Perubahan Form EL' : 'Ajukan Form EL'}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Print / Paper Document F/QAP/03.02 (1 halaman per kartu, berurutan dalam 1 PDF) */}
        {isShowingPaper && (
          <div className="p-4 sm:p-8 bg-white text-black overflow-x-auto max-h-[82vh] overflow-y-auto">
            <div
              id="printable-form-el"
              className="min-w-[720px] max-w-[820px] mx-auto bg-white text-black font-sans leading-tight text-[11px] space-y-8"
            >
              {printCards.map((docView, pageIdx) => (
                <div key={`el-print-${pageIdx}`} className="el-print-page">
                  {/* Header Box */}
                  <div className="border-2 border-black grid grid-cols-12 items-stretch">
                    <div className="col-span-4 p-2 flex items-center gap-2 border-r-2 border-black">
                      <img
                        src="/assets/Logo GGP.png"
                        alt="Logo Great Giant Pineapple"
                        className="w-11 h-11 object-contain shrink-0"
                      />
                      <div className="text-left leading-tight">
                        <div className="text-[11px] font-bold uppercase tracking-tight">
                          GREAT GIANT PINEAPPLE
                        </div>
                        <div className="text-[10px] font-medium text-slate-800">
                          Quality Assurance Department
                        </div>
                      </div>
                    </div>

                    <div className="col-span-5 p-2 text-center border-r-2 border-black flex items-center justify-center">
                      <h2 className="text-[14px] font-black tracking-wide uppercase">
                        FORM EXCEPTION LETTER
                      </h2>
                    </div>

                    <div className="col-span-3 text-[9.5px] flex flex-col justify-center divide-y divide-black">
                      <div className="flex px-2 py-0.5">
                        <span className="w-16 font-semibold">Doc.No</span>
                        <span>: F/QAP/03.02</span>
                      </div>
                      <div className="flex px-2 py-0.5">
                        <span className="w-16 font-semibold">Rev.No</span>
                        <span>: 2</span>
                      </div>
                      <div className="flex px-2 py-0.5">
                        <span className="w-16 font-semibold">Page</span>
                        <span>
                          : {pageIdx + 1} of {printCards.length}
                        </span>
                      </div>
                      <div className="flex px-2 py-0.5">
                        <span className="w-16 font-semibold">Date</span>
                        <span>: 06 September 2023</span>
                      </div>
                    </div>
                  </div>

                  {/* Checkbox Bar */}
                  <div className="border-2 border-t-0 border-black grid grid-cols-12 text-[10.5px]">
                    <div className="col-span-4 px-2 py-1.5 border-r border-black flex items-center justify-center gap-2">
                      <span className="w-4 h-4 border border-black inline-flex items-center justify-center bg-white">
                        {docView.verifikasiCcp && <Check className="w-3 h-3 stroke-[3]" />}
                      </span>
                      <span className="font-semibold text-center">Verifikasi CCP</span>
                    </div>
                    <div className="col-span-8 px-2 py-1.5 flex items-center justify-center gap-2">
                      <span className="w-4 h-4 border border-black inline-flex items-center justify-center bg-white shrink-0">
                        {docView.ketidaksesuaianProses && <Check className="w-3 h-3 stroke-[3]" />}
                      </span>
                      <span className="font-semibold text-center">
                        Ketidak-sesuaian Proses/Hasil Kerja Berdasarkan Standard / Spesifikasi
                      </span>
                    </div>
                  </div>

                  {/* No / Tanggal / Dikonfirmasi Oleh */}
                  <div className="border-2 border-t-0 border-black grid grid-cols-12 text-[10.5px]">
                    <div className="col-span-4 px-2 py-1.5 border-r border-black flex items-center gap-1">
                      <span className="font-semibold shrink-0">No :</span>
                      <span className="flex-1 text-center font-mono font-bold">
                        {docView.noSurat || docView.nomorEl || '-'}
                      </span>
                    </div>
                    <div className="col-span-4 px-2 py-1.5 border-r border-black flex items-center gap-1">
                      <span className="font-semibold shrink-0">Tanggal:</span>
                      <span className="flex-1 text-center font-semibold">
                        {formatElIndoDate(docView.tanggal) || '-'}
                      </span>
                    </div>
                    <div className="col-span-4 px-2 py-1.5 text-center font-semibold">
                      Dikonfirmasi Oleh: Pemilik Proses
                    </div>
                  </div>

                  {/* Deskripsi Ketidaksesuaian + Ka.Bag Signature */}
                  <div className="border-2 border-t-0 border-black grid grid-cols-12">
                    <div className="col-span-8 border-r border-black flex flex-col">
                      <div className="px-2 py-1 border-b border-black font-semibold text-center bg-slate-50">
                        Deskripsi Ketidaksesuaian
                      </div>
                      <div className="grid grid-cols-12 border-b border-black text-[10.5px]">
                        <div className="col-span-6 px-2 py-1 border-r border-black flex items-center gap-1">
                          <span className="font-semibold shrink-0">Lokasi:</span>
                          <span className="flex-1 text-center font-bold">{docView.lokasi || '-'}</span>
                        </div>
                        <div className="col-span-6 px-2 py-1 flex items-center gap-1">
                          <span className="font-semibold shrink-0">Proses/Aktivitas :</span>
                          <span className="flex-1 text-center font-bold">
                            {docView.prosesAktivitas || 'Sulam'}
                          </span>
                        </div>
                      </div>
                      <div className="p-2.5 flex-1 min-h-[115px] flex flex-col">
                        <div className="font-semibold mb-1.5">Jenis ketidaksesuaian / temuan :</div>
                        <div className="flex-1 flex items-center px-2">
                          <div className="w-full text-justify whitespace-pre-line font-semibold leading-relaxed">
                            {docView.jenisKetidaksesuaian || '-'}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="col-span-4 p-3 flex flex-col items-center justify-between min-h-[155px]">
                      <div className="h-4" />
                      <div className="flex-1 flex flex-col items-center justify-center gap-0.5 text-center">
                        {docView.kaBagApprovedByName ? (
                          <>
                            {renderElApprovedStamp(docView.kaBagApprovedByName)}
                            <span className="text-[9.5px] font-bold text-center">
                              {docView.kaBagApprovedByName}
                            </span>
                          </>
                        ) : null}
                      </div>
                      <div className="w-36 border-t border-black pt-0.5 text-center font-bold text-[10.5px]">
                        Ka.Bag
                      </div>
                    </div>
                  </div>

                  {/* Banner tengah */}
                  <div className="border-2 border-t-0 border-black py-1.5 px-2 text-center font-semibold bg-slate-50">
                    Ketidak-sesuaian di atas kami nyatakan boleh digunakan dengan catatan sbb :
                  </div>

                  {/* Alasan digunakan | Jumlah yang akan digunakan */}
                  <div className="border-2 border-t-0 border-black grid grid-cols-12">
                    <div className="col-span-6 border-r border-black flex flex-col">
                      <div className="py-1 px-2 border-b border-black text-center font-bold bg-slate-50">
                        Alasan digunakan
                      </div>
                      <div className="p-3 min-h-[145px] flex items-center">
                        <div className="w-full text-justify whitespace-pre-line font-medium leading-relaxed">
                          {docView.alasanDigunakan || '-'}
                        </div>
                      </div>
                    </div>

                    <div className="col-span-6 flex flex-col">
                      <div className="py-1 px-2 border-b border-black text-center font-bold bg-slate-50">
                        Jumlah yang akan digunakan
                      </div>
                      <div className="p-3 min-h-[145px] flex flex-col">
                        <div className="font-semibold text-center mb-1.5">Quantity :</div>
                        <div className="flex-1 flex items-center">
                          <div className="w-full text-justify whitespace-pre-line font-semibold leading-relaxed">
                            {docView.quantityText || '-'}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Eksepsi Kali Ke */}
                  <div className="border-2 border-t-0 border-black px-2 py-1.5 flex items-center gap-2">
                    <span className="font-semibold">Surat Eksepsi ini dikeluarkan untuk kali ke:</span>
                    <span className="w-7 h-5 border border-black inline-flex items-center justify-center font-bold text-center">
                      {docView.eksepsiKaliKe || 1}
                    </span>
                  </div>

                  {/* Signature Table */}
                  <table className="w-full border-collapse border-2 border-t-0 border-black text-[10.5px]">
                    <thead>
                      <tr>
                        <th className="border border-black w-20 px-2 py-1" rowSpan={2}></th>
                        <th className="border border-black px-2 py-1 text-center font-bold">
                          Diminta Oleh:
                        </th>
                        <th className="border border-black px-2 py-1 text-center font-bold" colSpan={2}>
                          Menyetujui:
                        </th>
                      </tr>
                      <tr>
                        <th className="border border-black px-2 py-1 text-center font-bold">
                          Ka.Bag/Kawil
                        </th>
                        <th className="border border-black px-2 py-1 text-center font-bold">Manager</th>
                        <th className="border border-black px-2 py-1 text-center font-bold">
                          Sn. Manager
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="h-20">
                        <td className="border border-black px-2 py-1 font-semibold text-center">
                          Signature
                        </td>
                        <td className="border border-black px-2 py-1 text-center align-middle">
                          <div className="flex items-center justify-center">
                            {renderElApprovedStamp(docView.kaWilApprovedByName)}
                          </div>
                        </td>
                        <td className="border border-black px-2 py-1 text-center align-middle">
                          <div className="flex items-center justify-center">
                            {renderElApprovedStamp(docView.managerFmApprovedByName)}
                          </div>
                        </td>
                        <td className="border border-black px-2 py-1 text-center align-middle">
                          <div className="flex items-center justify-center">
                            {renderElApprovedStamp(docView.snManagerApprovedByName)}
                          </div>
                        </td>
                      </tr>
                      <tr className="h-7">
                        <td className="border border-black px-2 py-1 font-semibold text-center">Nama</td>
                        <td className="border border-black px-2 py-1 text-center font-bold">
                          {docView.kaWilApprovedByName || ''}
                        </td>
                        <td className="border border-black px-2 py-1 text-center font-bold">
                          {docView.managerFmApprovedByName || ''}
                        </td>
                        <td className="border border-black px-2 py-1 text-center font-bold">
                          {docView.snManagerApprovedByName || ''}
                        </td>
                      </tr>
                      <tr className="h-7">
                        <td className="border border-black px-2 py-1 font-semibold text-center">
                          Tanggal
                        </td>
                        <td className="border border-black px-2 py-1 text-center font-medium">
                          {docView.kaWilApprovedAt ? formatElIndoDate(docView.kaWilApprovedAt) : ''}
                        </td>
                        <td className="border border-black px-2 py-1 text-center font-medium">
                          {docView.managerFmApprovedAt
                            ? formatElIndoDate(docView.managerFmApprovedAt)
                            : ''}
                        </td>
                        <td className="border border-black px-2 py-1 text-center font-medium">
                          {docView.snManagerApprovedAt
                            ? formatElIndoDate(docView.snManagerApprovedAt)
                            : ''}
                        </td>
                      </tr>
                      <tr>
                        <td colSpan={4} className="border border-black p-2 min-h-[54px]">
                          <div className="font-semibold mb-1">Catatan :</div>
                          <div className="w-full text-justify font-medium whitespace-pre-line min-h-[24px] flex items-center">
                            <span className="w-full text-justify">{docView.catatan || ''}</span>
                          </div>
                        </td>
                      </tr>
                    </tbody>
                  </table>

                  {/* Footer Tembusan */}
                  <div className="mt-2 flex items-center justify-center gap-8 text-[10px] font-medium">
                    <span className="font-semibold">Tembusan:</span>
                    <span>1. Kabag/Manager Terkait</span>
                    <span>2. QA - Plantation / arsip</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>

      {/* Tooltip Pointer Tutorial Form EL (Fase 2: Pengisian, Cetak PDF, Notifikasi, Order Kembali) */}
      <SulamAnchoredTour
        isOpen={Boolean(isOpen && mode === 'create' && isPhase2TourOpen)}
        paused={showPrintPreviewInEdit}
        resetKey={phase2TourSeq}
        onClose={() => setIsPhase2TourOpen(false)}
        steps={[
          {
            id: 'el-ccp',
            targetSelector: '[data-el-tour="el-ccp"]',
            badge: 'Fase 2 • Tahap 1',
            title: '1. Verifikasi CCP & Standar',
            description:
              'Centang kotak Verifikasi CCP bila diperlukan, dan pastikan kotak Ketidak-sesuaian Proses/Hasil Kerja Berdasarkan Standard / Spesifikasi sudah tercentang.',
            preferredPlacement: 'bottom',
          },
          {
            id: 'el-header-meta',
            targetSelector: '[data-el-tour="el-header-meta"]',
            badge: 'Fase 2 • Tahap 2',
            title: '2. No, Tanggal & Eksepsi Kali Ke',
            description:
              'Kolom No terisi otomatis oleh sistem (EL-YYYYMM-XXXX) dan terkunci. Kolom Tanggal otomatis mengikuti Tanggal Order dari Form Order (bisa diubah via kalender), dan Surat Eksepsi Kali Ke diisi urutan pengajuan (default 1).',
            preferredPlacement: 'bottom',
          },
          {
            id: 'el-loc-wil',
            targetSelector: '[data-el-tour="el-loc-wil"]',
            badge: 'Fase 2 • Tahap 3',
            title: '3. Lokasi, Wilayah & Proses',
            description:
              'Lokasi dan Wilayah sudah terisi otomatis dari Form Order (dapat diubah/dicari lewat dropdown sesuai wilayah tugas Anda), sedangkan Proses/Aktivitas default terisi Sulam.',
            preferredPlacement: 'bottom',
          },
          {
            id: 'el-temuan',
            targetSelector: '[data-el-tour="el-temuan"]',
            badge: 'Fase 2 • Tahap 4',
            title: '4. Jenis Ketidaksesuaian / Temuan',
            description:
              'Kolom ini sudah otomatis terisi nomor lokasi, umur forcing dari Form Order, dan status Disulam. Anda dapat melengkapi uraian temuan bila diperlukan.',
            preferredPlacement: 'top',
          },
          {
            id: 'el-alasan',
            targetSelector: '[data-el-tour="el-alasan"]',
            badge: 'Fase 2 • Tahap 5',
            title: '5. Isi Alasan Digunakan (Wajib)',
            description:
              'Tuliskan alasan teknis atau operasional mengapa bibit sulam pada lokasi ini tetap perlu digunakan walaupun sudah melewati batas F-5.',
            preferredPlacement: 'top',
          },
          {
            id: 'el-qty',
            targetSelector: '[data-el-tour="el-qty"]',
            badge: 'Fase 2 • Tahap 6',
            title: '6. Jumlah yang Akan Digunakan (Wajib)',
            description:
              'Kolom Quantity sudah otomatis terisi rincian Kebutuhan bibit sulam beserta Rit CD dan Kelas Bibit dari Form Order. Periksa kembali kesesuaian angkanya.',
            preferredPlacement: 'top',
          },
          {
            id: 'el-catatan',
            targetSelector: '[data-el-tour="el-catatan"]',
            badge: 'Fase 2 • Tahap 7',
            title: '7. Isi Catatan (Opsional)',
            description:
              'Tambahkan catatan pendukung bila diperlukan. Catatan ini akan tampil di bagian bawah lembar cetak resmi F/QAP/03.02.',
            preferredPlacement: 'top',
          },
          {
            id: 'el-add-lokasi',
            targetSelector: '[data-el-tour="el-add-lokasi"]',
            badge: 'Fase 2 • Tahap 8',
            title: '8. Tambah Lokasi (Maksimal 10)',
            description:
              'Klik tombol + Tambah Lokasi ini jika Anda ingin menggabungkan beberapa lokasi terkena EL sekaligus ke dalam satu dokumen Form EL (maksimal 10 lokasi).',
            preferredPlacement: 'top',
          },
          {
            id: 'el-preview-btn',
            targetSelector: '[data-el-tour="el-preview-btn"]',
            badge: 'Fase 2 • Tahap 9',
            title: '9. Pratinjau, Download PDF & Print',
            description:
              'Klik Pratinjau Cetak ini untuk melihat format surat F/QAP/03.02 (atau lewat tombol Form EL pada daftar tiket setelah diajukan). Di layar pratinjau, klik Cetak / Simpan PDF lalu pilih Save as PDF untuk download PDF, atau pilih printer untuk cetak fisik.',
            preferredPlacement: 'bottom',
          },
          {
            id: 'el-submit-btn',
            targetSelector: '[data-el-tour="el-submit-btn"]',
            badge: 'Fase 2 • Tahap 10',
            title: '10. Ajukan Form EL & Alur Notifikasi',
            description:
              'Klik Ajukan Form EL untuk mengirim pengajuan. Notifikasi WA berjalan bertahap: Pengajuan (DIAJUKAN) → WA Ka.Wil → Approve → WA Ka.Bag Planting PG → Approve → WA Manager FM → resmi APPROVED (Sn. Manager opsional tanpa WA). Setelah APPROVED, kembali ke Form Order untuk melengkapi Alasan Sulam dan klik Ajukan Order Sulam.',
            preferredPlacement: 'top',
          },
        ] as AnchoredTourStep[]}
      />
    </>
  );
}
