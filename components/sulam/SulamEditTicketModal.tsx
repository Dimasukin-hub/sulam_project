'use client';

import React, { useState, useEffect } from 'react';
import { Pencil, X, RefreshCw, Plus, Trash2, Calendar } from 'lucide-react';
import SulamSelectDropdown from '@/components/sulam/SulamSelectDropdown';
import SulamDatePicker from '@/components/sulam/SulamDatePicker';
import { ALASAN_SULAM_OPTIONS, SPEK_BIBIT_STANDARD_OPTIONS } from '@/lib/sulamClassOptions';
import {
  MAX_SULAM_TICKET_ITEMS,
  parseSulamTicketItems,
  resolveTicketItemTanggalOrder,
} from '@/lib/sulamTicketItems';

interface EditItemRow {
  rowId: string;
  lokasi: string;
  wilayah: string;
  tanggalOrder: string;
  usiaVal: number | null;
  usiaDisplay: string;
  kelasBibit: string;
  ritCD: number | '';
  keterangan: string;
}

interface SulamEditTicketModalProps {
  ticket: any | null;
  lokasiOptions?: string[];
  onClose: () => void;
  onSaved: (message: string) => void;
}

function makeEditRowId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export default function SulamEditTicketModal({
  ticket,
  lokasiOptions = [],
  onClose,
  onSaved,
}: SulamEditTicketModalProps) {
  const [editRows, setEditRows] = useState<EditItemRow[]>([]);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!ticket) {
      setEditRows([]);
      return;
    }
    const items = parseSulamTicketItems(ticket);
    setEditRows(
      items.map((it) => ({
        rowId: makeEditRowId(),
        lokasi: it.lokasi || '',
        wilayah: it.wilayah || '',
        tanggalOrder: resolveTicketItemTanggalOrder(it, ticket),
        usiaVal: it.usia !== null && it.usia !== undefined ? Math.round(Number(it.usia)) : null,
        usiaDisplay: it.usia !== null && it.usia !== undefined ? String(Math.round(Number(it.usia))) : '',
        kelasBibit: it.kelasBibit || SPEK_BIBIT_STANDARD_OPTIONS[0],
        ritCD: it.ritCD ?? 0,
        keterangan: it.keterangan || '',
      }))
    );
  }, [ticket]);

  if (!ticket) return null;

  const updateRow = (rowId: string, patch: Partial<EditItemRow>) => {
    setEditRows((prev) => prev.map((r) => (r.rowId === rowId ? { ...r, ...patch } : r)));
  };

  const handleRowLokasiChange = async (rowId: string, lok: string) => {
    const clean = lok.trim().toUpperCase();
    updateRow(rowId, { lokasi: clean });
    if (!clean) return;
    try {
      const res = await fetch(`/api/sulam/lookup-lokasi?lokasi=${encodeURIComponent(clean)}`);
      const json = await res.json();
      if (json.success && json.data) {
        const d = json.data;
        setEditRows((prev) =>
          prev.map((r) => {
            if (r.rowId !== rowId) return r;
            const usiaVal = d.usia !== undefined && d.usia !== null ? Math.round(Number(d.usia)) : r.usiaVal;
            return {
              ...r,
              wilayah: d.wilayah || r.wilayah,
              usiaVal,
              usiaDisplay: usiaVal !== null ? String(usiaVal) : r.usiaDisplay,
            };
          })
        );
      }
    } catch {
      // ignore lookup error
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    for (let i = 0; i < editRows.length; i++) {
      if (!editRows[i].lokasi.trim()) {
        alert(`Lokasi #${i + 1}: Kode lokasi wajib diisi!`);
        return;
      }
      if (!editRows[i].tanggalOrder.trim()) {
        alert(`Lokasi #${i + 1} (${editRows[i].lokasi}): Tanggal Order wajib dipilih!`);
        return;
      }
      if (!editRows[i].kelasBibit.trim()) {
        alert(`Lokasi #${i + 1} (${editRows[i].lokasi}): Kelas bibit wajib dipilih!`);
        return;
      }
      if ((Number(editRows[i].ritCD) || 0) <= 0) {
        alert(`Lokasi #${i + 1} (${editRows[i].lokasi}): Rit CD wajib diisi dan lebih dari 0!`);
        return;
      }
      if (!editRows[i].keterangan.trim()) {
        alert(`Lokasi #${i + 1} (${editRows[i].lokasi}): Alasan Sulam wajib dipilih!`);
        return;
      }
    }

    try {
      setIsSaving(true);
      const res = await fetch('/api/sulam/form-order', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: ticket.id,
          items: editRows.map((r) => ({
            lokasi: r.lokasi.trim().toUpperCase(),
            wilayah: r.wilayah.trim().toUpperCase(),
            tanggalOrder: r.tanggalOrder.trim(),
            usia: r.usiaVal,
            kelasBibit: r.kelasBibit.trim(),
            ritCD: Number(r.ritCD) || 0,
            ritFuso: 0,
            keterangan: r.keterangan.trim(),
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        alert(json.message || 'Gagal memperbarui tiket order sulam.');
        return;
      }
      onSaved(json.message || 'Tiket order sulam berhasil diperbarui.');
    } catch {
      alert('Terjadi kesalahan koneksi saat memperbarui tiket.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in"
      onClick={() => !isSaving && onClose()}
    >
      <div
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl max-w-3xl w-full max-h-[90vh] flex flex-col animate-in zoom-in-95 duration-150 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800 shrink-0">
          <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Pencil className="w-4 h-4 text-amber-600" />
            <span>Edit Form Order Sulam ({ticket.nomorTiket})</span>
          </h3>
          <button
            type="button"
            disabled={isSaving}
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 text-xs">
          <div className="p-5 overflow-y-auto space-y-4 flex-1">
            {editRows.map((row, idx) => (
              <div
                key={row.rowId}
                className="p-3.5 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700/80 space-y-3"
              >
                <div className="flex items-center justify-between pb-1.5 border-b border-slate-200/60 dark:border-slate-700/60">
                  <span className="text-[11px] font-black uppercase text-emerald-700 dark:text-emerald-400">
                    Lokasi Order #{idx + 1}
                  </span>
                  {editRows.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setEditRows((prev) => prev.filter((r) => r.rowId !== row.rowId))}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-bold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" /> Hapus
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Lokasi *</label>
                    {lokasiOptions.length > 0 ? (
                      <SulamSelectDropdown
                        value={row.lokasi}
                        options={Array.from(new Set([...(row.lokasi ? [row.lokasi] : []), ...lokasiOptions]))}
                        onChange={(val) => handleRowLokasiChange(row.rowId, val)}
                        placeholder="Pilih Lokasi"
                        searchable
                        searchPlaceholder="Cari lokasi..."
                      />
                    ) : (
                      <input
                        type="text"
                        value={row.lokasi}
                        onChange={(e) => handleRowLokasiChange(row.rowId, e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-slate-900 dark:text-slate-100 uppercase"
                        required
                      />
                    )}
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Wilayah</label>
                    <input
                      type="text"
                      value={row.wilayah}
                      onChange={(e) => updateRow(row.rowId, { wilayah: e.target.value.toUpperCase() })}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold text-slate-900 dark:text-slate-100 uppercase"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Usia Tanaman</label>
                    <input
                      type="text"
                      value={row.usiaDisplay}
                      readOnly
                      className="w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 font-semibold text-slate-600 dark:text-slate-300 cursor-not-allowed"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-slate-500" />
                      <span>Tanggal Order *</span>
                    </label>
                    <SulamDatePicker
                      value={row.tanggalOrder}
                      onChange={(val) => updateRow(row.rowId, { tanggalOrder: val })}
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Kelas Bibit *</label>
                    <SulamSelectDropdown
                      value={row.kelasBibit}
                      options={Array.from(
                        new Set([...SPEK_BIBIT_STANDARD_OPTIONS, ...(row.kelasBibit ? [row.kelasBibit] : [])])
                      )}
                      onChange={(val) => updateRow(row.rowId, { kelasBibit: val })}
                      placeholder="Pilih Kelas Bibit"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Rit CD *</label>
                    <input
                      type="number"
                      min="1"
                      value={row.ritCD}
                      onChange={(e) =>
                        updateRow(row.rowId, {
                          ritCD: e.target.value === '' ? '' : Math.max(0, parseInt(e.target.value, 10) || 0),
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-slate-900 dark:text-slate-100 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Alasan Sulam *</label>
                    <SulamSelectDropdown
                      value={row.keterangan}
                      options={Array.from(
                        new Set([...ALASAN_SULAM_OPTIONS, ...(row.keterangan ? [row.keterangan] : [])])
                      )}
                      onChange={(val) => updateRow(row.rowId, { keterangan: val })}
                      placeholder="Pilih Alasan Sulam"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 shrink-0 bg-slate-50/40 dark:bg-slate-900">
            <button
              type="button"
              disabled={editRows.length >= MAX_SULAM_TICKET_ITEMS || isSaving}
              onClick={() =>
                setEditRows((prev) =>
                  prev.length >= MAX_SULAM_TICKET_ITEMS
                    ? prev
                    : [
                        ...prev,
                        {
                          rowId: makeEditRowId(),
                          lokasi: '',
                          wilayah: '',
                          tanggalOrder: '',
                          usiaVal: null,
                          usiaDisplay: '',
                          kelasBibit: SPEK_BIBIT_STANDARD_OPTIONS[0],
                          ritCD: 0,
                          keterangan: '',
                        },
                      ]
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-dashed border-emerald-400 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300 font-bold hover:bg-emerald-50 dark:hover:bg-emerald-950/30 disabled:opacity-40 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah Lokasi ({editRows.length}/{MAX_SULAM_TICKET_ITEMS})</span>
            </button>

            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                disabled={isSaving}
                onClick={onClose}
                className="px-3.5 py-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold cursor-pointer"
              >
                {isSaving && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                <span>{isSaving ? 'Menyimpan...' : 'Simpan Perubahan'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

