'use client';

import React from 'react';
import { formatOrderDateDDMMYYYY } from '@/lib/sulamClassOptions';
import { parseSulamTicketItems, SulamTicketItem } from '@/lib/sulamTicketItems';
import { GeneratedFormDoc } from '@/components/sulam/SulamPrintFormModal';

function formatKebutuhanRit(cd?: number | string, fuso?: number | string) {
  const numCD = Number(cd) || 0;
  const numFuso = Number(fuso) || 0;
  const parts: string[] = [];
  if (numCD > 0) parts.push(`${numCD} Rit CD`);
  if (numFuso > 0) parts.push(`${numFuso} Rit Fuso`);
  return parts.length > 0 ? parts.join(', ') : '-';
}

/**
 * Build a unified GeneratedFormDoc from a single or multi-location ticket so Form Cetak
 * displays all ordered locations inside one F/NS/PLT/PL.06 document.
 */
export function buildSulamPrintDocFromTicket(t: any, dateStr: string): GeneratedFormDoc {
  const ticketItems = parseSulamTicketItems(t);
  const items = ticketItems.map((it) => ({
    lokasi: it.lokasi,
    wilayah: it.wilayah || '',
    usiaDisplay: it.usia !== null && it.usia !== undefined ? String(Math.round(Number(it.usia))) : '',
    kelasBibit: it.kelasBibit || '',
    ritCD: it.ritCD || 0,
    ritFuso: it.ritFuso || 0,
    keterangan: it.keterangan || '',
  }));

  const first = items[0] || {
    lokasi: t.lokasi || '',
    wilayah: t.wilayah || '',
    usiaDisplay: t.usia !== null && t.usia !== undefined ? String(Math.round(Number(t.usia))) : '',
    kelasBibit: t.kelasBibit || '',
    ritCD: t.ritCD || 0,
    ritFuso: t.ritFuso || 0,
    keterangan: t.keterangan || '',
  };

  return {
    items,
    lokasi: first.lokasi,
    wilayah: first.wilayah,
    usiaDisplay: first.usiaDisplay,
    kelasBibit: first.kelasBibit,
    ritCD: first.ritCD,
    ritFuso: first.ritFuso,
    keterangan: first.keterangan,
    dateStr,
    pemohonName: t.pemohonName || null,
    kasbunApprovedByName: t.kasbunApprovedByName || null,
    kaDivApprovedByName: t.kaDivApprovedByName || null,
    kaBagPlantingApprovedByName: t.kaBagPlantingApprovedByName || null,
    managerPmApprovedByName: t.managerPmApprovedByName || null,
  };
}

interface SulamTicketItemsDisplayProps {
  ticket: any;
  pemohonName?: string | null;
}

/**
 * Renders ticket location rows consistently in both Form Order Sulam and Approval Order.
 */
export default function SulamTicketItemsDisplay({ ticket, pemohonName }: SulamTicketItemsDisplayProps) {
  const items: SulamTicketItem[] = parseSulamTicketItems(ticket);

  if (items.length <= 1) {
    const it = items[0];
    const tglOrderLabel = formatOrderDateDDMMYYYY(
      it?.tanggalOrder || ticket.tanggalOrder,
      ticket.createdAt
    );
    return (
      <div className="space-y-2.5">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
          <div>
            <span className="text-[10px] uppercase font-bold text-slate-400 block">
              Lokasi &amp; Wilayah
            </span>
            <span className="font-black text-slate-900 dark:text-white">
              {it?.lokasi || ticket.lokasi}{' '}
              <span className="font-semibold text-slate-500">
                ({it?.wilayah || ticket.wilayah || '-'})
              </span>
            </span>
          </div>

          <div>
            <span className="text-[10px] uppercase font-bold text-slate-400 block">Tanggal Order</span>
            <span className="font-bold text-slate-700 dark:text-slate-300">{tglOrderLabel}</span>
          </div>

          <div>
            <span className="text-[10px] uppercase font-bold text-slate-400 block">Usia Tanaman</span>
            <span className="font-bold text-emerald-600 dark:text-emerald-400">
              {it?.usia !== null && it?.usia !== undefined ? String(Math.round(Number(it.usia))) : '-'}
            </span>
          </div>

          <div>
            <span className="text-[10px] uppercase font-bold text-slate-400 block">Kelas Bibit</span>
            <span className="font-semibold text-slate-800 dark:text-slate-200 truncate block">
              {it?.kelasBibit || ticket.kelasBibit || '-'}
            </span>
          </div>

          <div>
            <span className="text-[10px] uppercase font-bold text-slate-400 block">Kebutuhan Bibit</span>
            <span className="font-bold text-slate-700 dark:text-slate-300">
              {formatKebutuhanRit(it?.ritCD ?? ticket.ritCD, it?.ritFuso ?? ticket.ritFuso)}
            </span>
          </div>
        </div>

        {(it?.keterangan || ticket.keterangan || pemohonName) && (
          <p className="text-[11px] text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/50 px-3 py-2 rounded-xl flex flex-wrap items-center justify-between gap-2">
            <span>
              <span className="font-bold text-slate-700 dark:text-slate-300">Alasan Sulam:</span>{' '}
              {it?.keterangan || ticket.keterangan || '-'}
            </span>
            {pemohonName && (
              <span className="text-[10.5px] text-slate-400 font-semibold">Pemohon: {pemohonName}</span>
            )}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="overflow-x-auto rounded-xl border border-slate-200/80 dark:border-slate-800">
        <table className="w-full text-xs text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 dark:bg-slate-800/70 text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 border-b border-slate-200/80 dark:border-slate-800">
              <th className="py-2 px-2.5 text-center w-9">No</th>
              <th className="py-2 px-2.5">Lokasi &amp; Wilayah</th>
              <th className="py-2 px-2.5 text-center whitespace-nowrap">Tanggal Order</th>
              <th className="py-2 px-2.5 text-center">Usia Tanaman</th>
              <th className="py-2 px-2.5">Kelas Bibit</th>
              <th className="py-2 px-2.5">Kebutuhan Bibit</th>
              <th className="py-2 px-2.5">Alasan Sulam</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
            {items.map((it, idx) => (
              <tr key={`${it.lokasi}-${idx}`} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                <td className="py-2 px-2.5 text-center font-mono font-bold text-slate-400">{idx + 1}</td>
                <td className="py-2 px-2.5 font-black text-slate-900 dark:text-white whitespace-nowrap">
                  {it.lokasi}{' '}
                  <span className="font-semibold text-slate-500">({it.wilayah || '-'})</span>
                </td>
                <td className="py-2 px-2.5 text-center font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                  {formatOrderDateDDMMYYYY(it.tanggalOrder || ticket.tanggalOrder, ticket.createdAt)}
                </td>
                <td className="py-2 px-2.5 text-center font-bold text-emerald-600 dark:text-emerald-400">
                  {it.usia !== null && it.usia !== undefined ? String(Math.round(Number(it.usia))) : '-'}
                </td>
                <td className="py-2 px-2.5 font-semibold text-slate-800 dark:text-slate-200">
                  {it.kelasBibit || '-'}
                </td>
                <td className="py-2 px-2.5 font-bold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                  {formatKebutuhanRit(it.ritCD, it.ritFuso)}
                </td>
                <td className="py-2 px-2.5 text-slate-600 dark:text-slate-400">
                  {it.keterangan || '-'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pemohonName && (
        <div className="text-[10.5px] text-slate-400 font-semibold text-right">
          Pemohon: {pemohonName}
        </div>
      )}
    </div>
  );
}

