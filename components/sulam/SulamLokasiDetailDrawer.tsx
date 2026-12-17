'use client';

import React, { useEffect, useState } from 'react';
import { Activity, AlertCircle, MapPin, Sprout, X } from 'lucide-react';

export interface SulamLokasiDetailDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  lokasi: string | null;
  rowData?: any;
}

interface SulamDetailRecord {
  orderId: number | null;
  wilayah: string | null;
  stsSaatIni: string | null;
  jenisBibit: string;
  kelasBibit: string;
  umurForcing: string;
  spekBibit: string;
  permintaanRit: number;
  dropReal: number;
  sulamReal: number;
  totalHasilBtg: number;
  tglOrder: string | null;
  namaPenginput: string;
  keteranganProses: string;
  keteranganMati: string;
  keteranganRitase: string;
  dropDates: string[];
  realDates: string[];
  dropDetails?: Array<{ date: string; rit: number }>;
  realDetails?: Array<{ date: string; rit: number; btg: number }>;
}

function formatDateDisplay(val: string | null | undefined): string {
  const s = String(val ?? '').trim();
  if (!s || s === '-') return '-';
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(s)) return s;
  if (/^\d{2}-\d{2}-\d{4}$/.test(s)) return s.replace(/-/g, '/');
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
    const [y, m, d] = s.slice(0, 10).split('-');
    return `${d}/${m}/${y}`;
  }
  const dt = new Date(s);
  if (!isNaN(dt.getTime())) {
    const day = String(dt.getUTCDate()).padStart(2, '0');
    const month = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const year = dt.getUTCFullYear();
    return `${day}/${month}/${year}`;
  }
  return s;
}

function formatUmurDisplay(val: string | number | null | undefined): string {
  if (val === null || val === undefined) return '-';
  const raw = String(val).trim();
  if (!raw || raw === '-') return '-';
  const num = Number(raw);
  if (!isNaN(num)) {
    return `${Math.round(num)} Bln`;
  }
  return raw;
}

function formatNumberCell(val: number | null | undefined): string {
  const n = Number(val ?? 0);
  if (!Number.isFinite(n)) return '-';
  return Number.isInteger(n) ? String(n) : String(Number(n.toFixed(2)));
}

export default function SulamLokasiDetailDrawer({
  isOpen,
  onClose,
  lokasi,
  rowData,
}: SulamLokasiDetailDrawerProps) {
  const [detailRows, setDetailRows] = useState<SulamDetailRecord[]>([]);
  const [fallbackWilayah, setFallbackWilayah] = useState<string | null>(null);
  const [fallbackStatus, setFallbackStatus] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !lokasi) {
      setDetailRows([]);
      setFallbackWilayah(null);
      setFallbackStatus(null);
      setError(null);
      return;
    }

    let isMounted = true;
    setLoading(true);
    setError(null);

    fetch(`/api/sulam/lookup-lokasi?lokasi=${encodeURIComponent(lokasi)}`)
      .then((res) => res.json())
      .then((json) => {
        if (!isMounted) return;
        if (json.success && json.data) {
          setFallbackWilayah(json.data.wilayah || null);
          setFallbackStatus(json.data.stsSaatIni || null);
          setDetailRows(
            Array.isArray(json.data.listSulamDetailRows) ? json.data.listSulamDetailRows : []
          );
        } else if (!rowData) {
          setError(json.message || `Detail lokasi ${lokasi} tidak ditemukan.`);
        }
      })
      .catch((err) => {
        if (!isMounted) return;
        if (!rowData) {
          setError(err?.message || 'Gagal memuat detail lokasi sulam.');
        }
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [isOpen, lokasi, rowData]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const matchedApiRow = (() => {
    if (detailRows.length === 0) return null;
    if (rowData?.orderId !== undefined && rowData?.orderId !== null) {
      const byId = detailRows.find((r) => r.orderId === rowData.orderId);
      if (byId) return byId;
    }
    if (rowData?.spekBibit) {
      const targetSpek = String(rowData.spekBibit).trim().toLowerCase();
      const bySpek = detailRows.find(
        (r) => String(r.spekBibit || '').trim().toLowerCase() === targetSpek
      );
      if (bySpek) return bySpek;
    }
    return detailRows[0];
  })();

  const activeRecord: SulamDetailRecord = {
    orderId: matchedApiRow?.orderId ?? rowData?.orderId ?? null,
    wilayah: rowData?.wilayah || matchedApiRow?.wilayah || fallbackWilayah || '-',
    stsSaatIni: rowData?.stsSaatIni || matchedApiRow?.stsSaatIni || fallbackStatus || '-',
    jenisBibit: rowData?.jenisBibit || matchedApiRow?.jenisBibit || '-',
    kelasBibit: rowData?.kelasBibit || matchedApiRow?.kelasBibit || '-',
    umurForcing:
      rowData?.umurForcing !== undefined && rowData?.umurForcing !== '' && rowData?.umurForcing !== '-'
        ? String(rowData.umurForcing)
        : matchedApiRow?.umurForcing || '-',
    spekBibit: rowData?.spekBibit || matchedApiRow?.spekBibit || '-',
    permintaanRit: rowData?.permintaanRit ?? matchedApiRow?.permintaanRit ?? 0,
    dropReal: rowData?.dropReal ?? matchedApiRow?.dropReal ?? 0,
    sulamReal: rowData?.sulamReal ?? matchedApiRow?.sulamReal ?? 0,
    totalHasilBtg: rowData?.totalHasilBtg ?? matchedApiRow?.totalHasilBtg ?? 0,
    tglOrder: rowData?.tglOrder || matchedApiRow?.tglOrder || null,
    namaPenginput: rowData?.namaPenginput || matchedApiRow?.namaPenginput || '-',
    keteranganProses: rowData?.keteranganProses || matchedApiRow?.keteranganProses || '-',
    keteranganMati: rowData?.keteranganMati || matchedApiRow?.keteranganMati || '-',
    keteranganRitase: rowData?.keteranganRitase || matchedApiRow?.keteranganRitase || '-',
    dropDates:
      Array.isArray(matchedApiRow?.dropDates) && matchedApiRow.dropDates.length > 0
        ? matchedApiRow.dropDates
        : Array.isArray(rowData?.dropDates)
        ? rowData.dropDates
        : [],
    realDates:
      Array.isArray(matchedApiRow?.realDates) && matchedApiRow.realDates.length > 0
        ? matchedApiRow.realDates
        : Array.isArray(rowData?.realDates)
        ? rowData.realDates
        : [],
    dropDetails:
      Array.isArray(matchedApiRow?.dropDetails) && matchedApiRow.dropDetails.length > 0
        ? matchedApiRow.dropDetails
        : Array.isArray(rowData?.dropDetails)
        ? rowData.dropDetails
        : [],
    realDetails:
      Array.isArray(matchedApiRow?.realDetails) && matchedApiRow.realDetails.length > 0
        ? matchedApiRow.realDetails
        : Array.isArray(rowData?.realDetails)
        ? rowData.realDetails
        : [],
  };

  const dropItems: Array<{ date: string; rit: number | null }> =
    activeRecord.dropDetails && activeRecord.dropDetails.length > 0
      ? activeRecord.dropDetails.map((d) => ({ date: formatDateDisplay(d.date), rit: d.rit }))
      : activeRecord.dropDates.map((d, idx) => ({
          date: formatDateDisplay(d),
          rit:
            idx === 0 && activeRecord.dropDates.length === 1
              ? Number(activeRecord.dropReal ?? 0)
              : null,
        }));

  const realItems: Array<{ date: string; rit: number | null; btg: number | null }> =
    activeRecord.realDetails && activeRecord.realDetails.length > 0
      ? activeRecord.realDetails.map((r) => ({
          date: formatDateDisplay(r.date),
          rit: r.rit,
          btg: r.btg,
        }))
      : activeRecord.realDates.map((d, idx) => ({
          date: formatDateDisplay(d),
          rit:
            idx === 0 && activeRecord.realDates.length === 1
              ? Number(activeRecord.sulamReal ?? 0)
              : null,
          btg:
            idx === 0 && activeRecord.realDates.length === 1
              ? Number(activeRecord.totalHasilBtg ?? 0)
              : null,
        }));

  const maxDateRows = Math.max(1, dropItems.length, realItems.length);
  const tableRows = Array.from({ length: maxDateRows }, (_, idx) => {
    const orderDateVal = idx === 0 ? formatDateDisplay(activeRecord.tglOrder) : '-';
    const orderRitVal = idx === 0 ? Number(activeRecord.permintaanRit ?? 0) : null;
    const dropEntry =
      dropItems[idx] ||
      (idx === 0 && Number(activeRecord.dropReal ?? 0) > 0
        ? { date: '-', rit: Number(activeRecord.dropReal ?? 0) }
        : null);
    const realEntry =
      realItems[idx] ||
      (idx === 0 &&
      (Number(activeRecord.sulamReal ?? 0) > 0 || Number(activeRecord.totalHasilBtg ?? 0) > 0)
        ? {
            date: '-',
            rit: Number(activeRecord.sulamReal ?? 0),
            btg: Number(activeRecord.totalHasilBtg ?? 0),
          }
        : null);

    return {
      isPrimary: idx === 0,
      tglOrder: orderDateVal,
      orderRit: orderRitVal,
      tglDrop: dropEntry?.date || '-',
      dropRit: dropEntry?.rit ?? null,
      tglSulam: realEntry?.date || '-',
      sulamRit: realEntry?.rit ?? null,
      sulamBtg: realEntry?.btg ?? null,
      namaPenginput: idx === 0 ? activeRecord.namaPenginput || '-' : '-',
      keteranganProses: idx === 0 ? activeRecord.keteranganProses || '-' : '-',
      keteranganMati: idx === 0 ? activeRecord.keteranganMati || '-' : '-',
      keteranganRitase: idx === 0 ? activeRecord.keteranganRitase || '-' : '-',
    };
  });

  const wilayahLabel = activeRecord.wilayah || '-';
  const stsLabel = activeRecord.stsSaatIni || '-';
  const prio = rowData?.prioritas ? String(rowData.prioritas) : '';

  return (
    <div className="fixed inset-0 z-[110] flex justify-end animate-in fade-in duration-200">
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="fixed inset-0 bg-slate-950/60 dark:bg-black/75 backdrop-blur-[2px] transition-opacity cursor-pointer"
        title="Klik di luar untuk menutup"
      />

      {/* Drawer Panel */}
      <div className="relative z-10 w-full max-w-2xl sm:max-w-3xl bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col h-full overflow-hidden animate-in slide-in-from-right duration-300">
        {/* Drawer Header */}
        <div className="px-4 py-3.5 sm:px-6 sm:py-4 border-b border-slate-200 dark:border-slate-800 flex items-start sm:items-center justify-between gap-3 bg-slate-50/95 dark:bg-slate-950/95 backdrop-blur sticky top-0 z-20 shrink-0">
          <div className="flex items-start sm:items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
            <div className="p-2 sm:p-2.5 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 shadow-xs shrink-0">
              <MapPin className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-slate-100 tracking-tight font-mono leading-tight">
                  {lokasi}
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                  {wilayahLabel}
                </span>
                {stsLabel !== '-' && (
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/30">
                    {stsLabel}
                  </span>
                )}
              </div>
              <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                Detail Monitoring Sulam PG1 &bull; List Sulam
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup detail lokasi"
            className="p-2 rounded-xl text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0 flex items-center justify-center"
            title="Tutup (Esc)"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto px-4 pt-5 pb-6 sm:px-6 sm:pt-6 sm:pb-6 space-y-6 scrollbar-thin">
          {loading && !rowData ? (
            <div className="py-24 flex flex-col items-center justify-center gap-3 text-slate-400">
              <div className="w-9 h-9 border-3 border-[#00873D] border-t-transparent rounded-full animate-spin" />
              <span className="text-sm font-semibold text-slate-600 dark:text-slate-400">
                Memuat detail lokasi {lokasi}...
              </span>
            </div>
          ) : error && !rowData ? (
            <div className="p-5 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 text-rose-700 dark:text-rose-300 flex items-start gap-3">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              <div>
                <h4 className="font-bold text-sm">Informasi Lokasi Tidak Ditemukan</h4>
                <p className="text-xs mt-1">{error}</p>
              </div>
            </div>
          ) : (
            <>
              {/* 1. CARD RINGKASAN: Jenis Bibit, Kelas Bibit, Umur Forcing, Spek Bibit */}
              <div>
                <div className="flex items-center gap-2 mb-2.5">
                  <Sprout className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    Status Per Lokasi
                  </h3>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/40 text-center flex flex-col items-center justify-center">
                    <span className="text-[10px] font-semibold text-slate-400 block text-center">Jenis Bibit</span>
                    <span className="text-xs font-bold text-amber-600 dark:text-amber-400 mt-1 block text-center">
                      {activeRecord.jenisBibit || '-'}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/40 text-center flex flex-col items-center justify-center">
                    <span className="text-[10px] font-semibold text-slate-400 block text-center">Kelas Bibit</span>
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200 mt-1 block text-center">
                      {activeRecord.kelasBibit || '-'}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/40 text-center flex flex-col items-center justify-center">
                    <span className="text-[10px] font-semibold text-slate-400 block text-center">Umur Forcing</span>
                    <span className="text-xs font-bold text-[#00873D] dark:text-emerald-400 font-mono mt-1 block text-center">
                      {formatUmurDisplay(activeRecord.umurForcing)}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/40 text-center flex flex-col items-center justify-center">
                    <span className="text-[10px] font-semibold text-slate-400 block text-center">Spek Bibit</span>
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200 mt-1 block text-center">
                      {activeRecord.spekBibit || '-'}
                    </span>
                  </div>
                </div>
              </div>

              {/* 2. TABEL DETAIL ORDER, DROP, SULAM & KETERANGAN */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-2.5 flex-wrap">
                  <div className="flex items-center gap-2">
                    <Activity className="w-4 h-4 text-[#00873D]" />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      Detail Sulam Lokasi
                    </h3>
                  </div>
                  {prio && prio !== '-' && (
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                      Prioritas: {prio}
                    </span>
                  )}
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-x-auto shadow-2xs">
                  <table className="w-full text-center border-collapse text-xs whitespace-nowrap">
                    <thead className="bg-slate-100/90 dark:bg-slate-800/90 text-slate-700 dark:text-slate-200 font-bold border-b border-slate-200 dark:border-slate-700">
                      <tr>
                        <th
                          colSpan={3}
                          className="px-3 py-1.5 border-r border-slate-200 dark:border-slate-700 text-center bg-slate-200/50 dark:bg-slate-700/50"
                        >
                          Tanggal
                        </th>
                        <th rowSpan={2} className="px-3 py-2 border-r border-slate-200 dark:border-slate-700 text-center">
                          Nama Penginput
                        </th>
                        <th rowSpan={2} className="px-3 py-2 border-r border-slate-200 dark:border-slate-700 text-center">
                          Keterangan Proses
                        </th>
                        <th rowSpan={2} className="px-3 py-2 border-r border-slate-200 dark:border-slate-700 text-center">
                          Keterangan Mati
                        </th>
                        <th rowSpan={2} className="px-3 py-2 text-center">
                          Keterangan Ritase
                        </th>
                      </tr>
                      <tr className="border-t border-slate-200/70 dark:border-slate-700/70 text-[11px]">
                        <th className="px-3 py-1 border-r border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 bg-slate-500/5">
                          Order
                        </th>
                        <th className="px-3 py-1 border-r border-slate-200 dark:border-slate-700 text-blue-600 dark:text-blue-400 bg-blue-500/5">
                          Drop
                        </th>
                        <th className="px-3 py-1 border-r border-slate-200 dark:border-slate-700 text-emerald-600 dark:text-emerald-400 bg-emerald-500/5">
                          Sulam
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-800 dark:text-slate-200">
                      {tableRows.map((tr, idx) => (
                        <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                          <td className="px-3 py-2.5 border-r border-slate-200/70 dark:border-slate-800/70 text-center">
                            {tr.tglOrder !== '-' || (tr.orderRit !== null && tr.orderRit > 0) ? (
                              <div className="inline-flex items-center justify-center gap-1.5 flex-wrap">
                                <span className="font-mono text-slate-700 dark:text-slate-200">{tr.tglOrder}</span>
                                {tr.orderRit !== null && (
                                  <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-bold font-mono bg-slate-500/15 text-slate-700 dark:text-slate-200 border border-slate-400/30">
                                    {formatNumberCell(tr.orderRit)} Rit
                                  </span>
                                )}
                              </div>
                            ) : (
                              '-'
                            )}
                          </td>
                          <td className="px-3 py-2.5 border-r border-slate-200/70 dark:border-slate-800/70 text-center">
                            {tr.tglDrop !== '-' || tr.dropRit !== null ? (
                              <div className="inline-flex items-center justify-center gap-1.5 flex-wrap">
                                <span className="font-mono text-blue-700 dark:text-blue-300">{tr.tglDrop}</span>
                                {tr.dropRit !== null && (
                                  <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-bold font-mono bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/30">
                                    {formatNumberCell(tr.dropRit)} Rit
                                  </span>
                                )}
                              </div>
                            ) : (
                              '-'
                            )}
                          </td>
                          <td className="px-3 py-2.5 border-r border-slate-200/70 dark:border-slate-800/70 text-center">
                            {tr.tglSulam !== '-' || tr.sulamRit !== null || tr.sulamBtg !== null ? (
                              <div className="inline-flex items-center justify-center gap-1.5 flex-wrap">
                                <span className="font-mono text-emerald-700 dark:text-emerald-300">{tr.tglSulam}</span>
                                {tr.sulamRit !== null && (
                                  <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-bold font-mono bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                                    {formatNumberCell(tr.sulamRit)} Rit
                                  </span>
                                )}
                                {tr.sulamBtg !== null && (
                                  <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-bold font-mono bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-500/30">
                                    {Number(tr.sulamBtg || 0).toLocaleString('id-ID')} Btg
                                  </span>
                                )}
                              </div>
                            ) : (
                              '-'
                            )}
                          </td>
                          <td className="px-3 py-2.5 border-r border-slate-200/70 dark:border-slate-800/70 text-center font-semibold text-slate-700 dark:text-slate-300">
                            {tr.namaPenginput}
                          </td>
                          <td className="px-3 py-2.5 border-r border-slate-200/70 dark:border-slate-800/70 text-center">
                            {tr.keteranganProses && tr.keteranganProses !== '-' ? (
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                  tr.keteranganProses.trim().toLowerCase() === 'selesai'
                                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                                    : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30'
                                }`}
                              >
                                {tr.keteranganProses}
                              </span>
                            ) : (
                              '-'
                            )}
                          </td>
                          <td className="px-3 py-2.5 border-r border-slate-200/70 dark:border-slate-800/70 text-center text-slate-700 dark:text-slate-300">
                            {tr.keteranganMati}
                          </td>
                          <td className="px-3 py-2.5 text-center text-slate-700 dark:text-slate-300">
                            {tr.keteranganRitase}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

