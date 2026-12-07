'use client';

import React, { useState, useEffect } from 'react';
import {
  Layers,
  Plus,
  Pencil,
  Download,
  Search,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  X,
  XCircle,
  Trash2,
} from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import DeleteConfirmationModal from '@/components/DeleteConfirmationModal';

export default function MasterSpekBibitSulamView() {
  const { canEditMenuAccess, isMenuViewOnlyAccess, getPortalPermissions } = useAuth();
  const canEditMasterSpek = canEditMenuAccess('sulam', 'master_data') && !isMenuViewOnlyAccess('sulam', 'master_data');
  const sulamPerms = getPortalPermissions('sulam');
  const canDeleteMaster = canEditMasterSpek && sulamPerms.canDeleteTransactions;
  const [dataList, setDataList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 50;
  const [search, setSearch] = useState('');

  // Manual Add / Edit modal state
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingSpekId, setEditingSpekId] = useState<number | null>(null);
  const [spekForm, setSpekForm] = useState({
    spekBBSulamBtg: '',
    cd: '' as number | '',
    fuso: '' as number | '',
    spesifikasi: '',
    keterangan: '',
  });
  const [isSaving, setIsSaving] = useState(false);
  const [modalMessage, setModalMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Delete modal state
  const [deletingItem, setDeletingItem] = useState<any | null>(null);
  const [isDeletingItem, setIsDeletingItem] = useState(false);

  const openAddModal = () => {
    setEditingSpekId(null);
    setSpekForm({
      spekBBSulamBtg: '',
      cd: '',
      fuso: '',
      spesifikasi: '',
      keterangan: '',
    });
    setModalMessage(null);
    setIsFormModalOpen(true);
  };

  const openEditModal = (row: any) => {
    setEditingSpekId(row.id);
    setSpekForm({
      spekBBSulamBtg: row.spekBBSulamBtg || '',
      cd: row.cd ?? '',
      fuso: row.fuso ?? '',
      spesifikasi: row.spesifikasi || '',
      keterangan: row.keterangan || '',
    });
    setModalMessage(null);
    setIsFormModalOpen(true);
  };

  const handleSaveManualSpek = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!spekForm.spekBBSulamBtg.trim()) {
      setModalMessage({ type: 'error', text: 'Nama Spek BB Sulam Btg wajib diisi.' });
      return;
    }
    const cdNum = Number(spekForm.cd) || 0;
    const fusoNum = Number(spekForm.fuso) || 0;
    if (cdNum <= 0) {
      setModalMessage({ type: 'error', text: 'Nilai kapasitas CD harus lebih dari 0.' });
      return;
    }

    try {
      setIsSaving(true);
      setModalMessage(null);
      const isEdit = editingSpekId !== null;
      const res = await fetch('/api/sulam/master-spek', {
        method: isEdit ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(isEdit ? { id: editingSpekId } : {}),
          spekBBSulamBtg: spekForm.spekBBSulamBtg.trim(),
          cd: cdNum,
          fuso: fusoNum,
          spesifikasi: spekForm.spesifikasi.trim(),
          keterangan: spekForm.keterangan.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setModalMessage({ type: 'error', text: json.message || 'Gagal menyimpan data spek bibit.' });
        return;
      }

      setModalMessage({ type: 'success', text: json.message || 'Data spek bibit berhasil disimpan.' });
      await fetchData(true);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('sulam_updated'));
        window.dispatchEvent(new CustomEvent('master_data_updated'));
      }
      setTimeout(() => {
        setIsFormModalOpen(false);
        setModalMessage(null);
      }, 900);
    } catch {
      setModalMessage({ type: 'error', text: 'Terjadi kesalahan koneksi saat menyimpan spek bibit.' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingItem) return;
    try {
      setIsDeletingItem(true);
      const res = await fetch(`/api/sulam/master-spek?id=${deletingItem.id}`, {
        method: 'DELETE',
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        alert(json.message || 'Gagal menghapus data master spek bibit.');
        return;
      }
      setDeletingItem(null);
      await fetchData(true);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('sulam_updated'));
        window.dispatchEvent(new CustomEvent('master_data_updated'));
      }
    } catch {
      alert('Terjadi kesalahan koneksi saat menghapus data master spek bibit.');
    } finally {
      setIsDeletingItem(false);
    }
  };

  const fetchData = async (isSilent = false) => {
    try {
      if (!isSilent && dataList.length === 0) setLoading(true);
      const params = new URLSearchParams({
        page: page.toString(),
        limit: pageSize.toString(),
      });
      if (search) params.set('search', search);

      const res = await fetch(`/api/sulam/master-spek?${params.toString()}`);
      const json = await res.json();
      if (json.success) {
        setDataList(json.data || []);
        if (json.pagination) setTotalCount(json.pagination.total);
      }
    } catch (err) {
      console.error('Error fetching master spek bibit sulam:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [page, search]);

  useEffect(() => {
    const handleSync = () => {
      fetchData(true);
    };
    window.addEventListener('sulam_updated', handleSync);
    window.addEventListener('master_data_updated', handleSync);
    return () => {
      window.removeEventListener('sulam_updated', handleSync);
      window.removeEventListener('master_data_updated', handleSync);
    };
  }, [page, search]);

  const totalPages = Math.ceil(totalCount / pageSize) || 1;
  const showActionCol = canEditMasterSpek || canDeleteMaster;

  return (
    <div className="space-y-4">
      {/* Header Info Banner */}
      <div className="bg-gradient-to-r from-emerald-600 via-teal-600 to-teal-700 rounded-2xl p-4 sm:p-5 text-white shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="p-1.5 rounded-lg bg-white/20 backdrop-blur-xs">
              <Layers className="w-4 h-4 text-white" />
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base sm:text-lg font-black tracking-tight">
                Master Data Spek Bibit Sulam
              </h2>
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-white/20 text-white border border-white/30 whitespace-nowrap shrink-0">
                {totalCount} Data
              </span>
            </div>
          </div>
          <p className="text-xs text-white/80 max-w-xl">
            Referensi standar kapasitas per rit (CD dan Fuso) serta spesifikasi bibit sulam yang dikelola langsung secara manual.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {canEditMasterSpek && (
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-white text-emerald-800 hover:bg-emerald-50 transition-colors shadow-xs cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah Spek</span>
            </button>
          )}
          <a
            href={`/api/sulam/master-spek/export${search ? `?search=${encodeURIComponent(search)}` : ''}`}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-emerald-800/60 hover:bg-emerald-800/80 text-white transition-colors border border-emerald-400/30 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Ekspor</span>
          </a>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white dark:bg-slate-900 p-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Cari Spek Bibit..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="w-full pl-9 pr-8 py-2 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 rounded-xl text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
          />
          {search && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setPage(1);
              }}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
            >
              <XCircle className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Main Table (5 Kolom Berurutan) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
        <div className="max-h-[600px] overflow-x-auto overflow-y-auto">
          <table className="w-full text-xs border-separate border-spacing-0">
            <thead className="sticky top-0 z-20 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 uppercase font-bold tracking-wider shadow-xs">
              <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800">
                <th className="py-3 px-3 text-center border-r border-b border-slate-200/80 dark:border-slate-700/80 bg-slate-100 dark:bg-slate-800 min-w-[50px]">No</th>
                <th className="py-3 px-3 text-center border-r border-b border-slate-200/80 dark:border-slate-700/80 bg-slate-100 dark:bg-slate-800 min-w-[180px]">Spek BB Sulam Btg</th>
                <th className="py-3 px-3 text-center border-r border-b border-slate-200/80 dark:border-slate-700/80 bg-slate-100 dark:bg-slate-800 min-w-[100px]">CD</th>
                <th className="py-3 px-3 text-center border-r border-b border-slate-200/80 dark:border-slate-700/80 bg-slate-100 dark:bg-slate-800 min-w-[100px]">Fuso</th>
                <th className="py-3 px-3 text-center border-r border-b border-slate-200/80 dark:border-slate-700/80 bg-slate-100 dark:bg-slate-800 min-w-[200px]">Spesifikasi</th>
                <th className={`py-3 px-3 text-center ${showActionCol ? 'border-r ' : ''}border-b border-slate-200/80 dark:border-slate-700/80 bg-slate-100 dark:bg-slate-800 min-w-[180px]`}>Keterangan</th>
                {showActionCol && (
                  <th className="py-3 px-3 text-center border-b border-slate-200/80 dark:border-slate-700/80 bg-slate-100 dark:bg-slate-800 min-w-[100px]">Aksi</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium">
              {loading ? (
                <tr>
                  <td colSpan={showActionCol ? 7 : 6} className="py-16 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <RefreshCw className="w-6 h-6 animate-spin text-emerald-500" />
                      <p className="text-xs font-semibold">Memuat master spek bibit sulam...</p>
                    </div>
                  </td>
                </tr>
              ) : dataList.length === 0 ? (
                <tr>
                  <td colSpan={showActionCol ? 7 : 6} className="py-16 text-center text-slate-400">
                    <p className="text-xs font-semibold">Tidak ada data spek bibit yang cocok.</p>
                  </td>
                </tr>
              ) : (
                dataList.map((row, idx) => (
                  <tr
                    key={row.id || idx}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors"
                  >
                    <td className="py-2.5 px-3 text-center text-slate-500 border-r border-slate-200/70 dark:border-slate-800/70">
                      {(page - 1) * pageSize + idx + 1}
                    </td>
                    <td className="py-2.5 px-3 text-center font-black text-slate-900 dark:text-white border-r border-slate-200/70 dark:border-slate-800/70">
                      {row.spekBBSulamBtg}
                    </td>
                    <td className="py-2.5 px-3 text-center font-bold text-emerald-700 dark:text-emerald-300 border-r border-slate-200/70 dark:border-slate-800/70">
                      {row.cd ? Number(row.cd).toLocaleString('id-ID') : 0}
                    </td>
                    <td className="py-2.5 px-3 text-center font-bold text-blue-700 dark:text-blue-300 border-r border-slate-200/70 dark:border-slate-800/70">
                      {row.fuso ? Number(row.fuso).toLocaleString('id-ID') : 0}
                    </td>
                    <td className="py-2.5 px-3 text-center text-slate-600 dark:text-slate-400 border-r border-slate-200/70 dark:border-slate-800/70">
                      {row.spesifikasi || '-'}
                    </td>
                    <td className={`py-2.5 px-3 text-center text-slate-600 dark:text-slate-400${showActionCol ? ' border-r border-slate-200/70 dark:border-slate-800/70' : ''}`}>
                      {row.keterangan || '-'}
                    </td>
                    {showActionCol && (
                      <td className="py-2.5 px-3 text-center">
                        <div className="inline-flex items-center gap-1.5">
                          {canEditMasterSpek && (
                            <button
                              type="button"
                              onClick={() => openEditModal(row)}
                              className="inline-flex items-center justify-center p-1.5 rounded-lg border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/60 text-amber-600 dark:text-amber-400 transition-colors cursor-pointer"
                              title="Edit Data"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {canDeleteMaster && (
                            <button
                              type="button"
                              onClick={() => setDeletingItem(row)}
                              className="inline-flex items-center justify-center p-1.5 rounded-lg border border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-rose-600 dark:text-rose-400 transition-colors cursor-pointer"
                              title="Hapus Data"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="py-3.5 px-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-400 font-semibold">
          <div>
            Halaman {page} dari {totalPages}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1 || loading}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors shadow-2xs font-semibold text-xs"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Prev</span>
            </button>
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages || loading}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors shadow-2xs font-semibold text-xs"
            >
              <span>Next</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Modal Tambah / Edit Manual Spek Bibit */}
      {isFormModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs"
          onClick={() => !isSaving && setIsFormModalOpen(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                {editingSpekId !== null ? (
                  <Pencil className="w-4 h-4 text-amber-600" />
                ) : (
                  <Plus className="w-4 h-4 text-emerald-600" />
                )}
                <span>{editingSpekId !== null ? 'Edit Spek Bibit Sulam' : 'Tambah Spek Bibit Sulam'}</span>
              </h3>
              <button
                type="button"
                disabled={isSaving}
                onClick={() => setIsFormModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer disabled:opacity-40"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {modalMessage && (
              <div
                className={`p-3 rounded-xl text-xs flex items-start gap-2 ${
                  modalMessage.type === 'success'
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                    : 'bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
                }`}
              >
                {modalMessage.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <span>{modalMessage.text}</span>
              </div>
            )}

            <form onSubmit={handleSaveManualSpek} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Spek BB Sulam Btg <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={spekForm.spekBBSulamBtg}
                  onChange={(e) => setSpekForm((prev) => ({ ...prev, spekBBSulamBtg: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    CD (Btg/Rit) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={spekForm.cd}
                    onChange={(e) =>
                      setSpekForm((prev) => ({
                        ...prev,
                        cd: e.target.value === '' ? '' : Math.max(0, parseInt(e.target.value, 10) || 0),
                      }))
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    required
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Fuso (Btg/Rit)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={spekForm.fuso}
                    onChange={(e) =>
                      setSpekForm((prev) => ({
                        ...prev,
                        fuso: e.target.value === '' ? '' : Math.max(0, parseInt(e.target.value, 10) || 0),
                      }))
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Spesifikasi</label>
                <input
                  type="text"
                  value={spekForm.spesifikasi}
                  onChange={(e) => setSpekForm((prev) => ({ ...prev, spesifikasi: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Keterangan</label>
                <input
                  type="text"
                  value={spekForm.keterangan}
                  onChange={(e) => setSpekForm((prev) => ({ ...prev, keterangan: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => setIsFormModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold cursor-pointer disabled:opacity-40"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold transition-all shadow-sm cursor-pointer flex items-center gap-1.5"
                >
                  {isSaving && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>{isSaving ? 'Menyimpan...' : editingSpekId !== null ? 'Simpan Perubahan' : 'Simpan Spek'}</span>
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
        title="Hapus Data Master Spek Bibit"
        message={
          deletingItem
            ? `Apakah Anda yakin ingin menghapus data spek bibit "${deletingItem.spekBBSulamBtg}"? Tindakan ini akan menghapus data permanen dari database.`
            : undefined
        }
        isDeleting={isDeletingItem}
      />
    </div>
  );
}

