'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  Database,
  Upload,
  Download,
  Search,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  X,
  XCircle,
  FileText,
  Trash2,
} from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import DeleteConfirmationModal from '@/components/DeleteConfirmationModal';
import { STS_SAP_COLUMNS, formatSapDateDisplay } from '@/lib/stsSapColumns';

export default function MasterStsSapView() {
  const { canEditMenuAccess, isMenuViewOnlyAccess, getPortalPermissions } = useAuth();
  const canUploadMasterData = canEditMenuAccess('sulam', 'master_data');
  const isMasterViewOnly = isMenuViewOnlyAccess('sulam', 'master_data');
  const sulamPerms = getPortalPermissions('sulam');
  const canDeleteMaster = !isMasterViewOnly && canUploadMasterData && sulamPerms.canDeleteTransactions;
  const [dataList, setDataList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 50;
  const [search, setSearch] = useState('');

  // Upload modal state
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [uploadMode, setUploadMode] = useState<'full_replace' | 'partial'>('full_replace');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadMessage, setUploadMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Delete modal state
  const [deletingItem, setDeletingItem] = useState<any | null>(null);
  const [isDeletingItem, setIsDeletingItem] = useState(false);

  const handleConfirmDelete = async () => {
    if (!deletingItem) return;
    try {
      setIsDeletingItem(true);
      const res = await fetch(`/api/sulam/master-sts-sap?id=${deletingItem.id}`, {
        method: 'DELETE',
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        alert(json.message || 'Gagal menghapus data master Sts SAP.');
        return;
      }
      setDeletingItem(null);
      await fetchData(true);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('sulam_updated'));
        window.dispatchEvent(new CustomEvent('master_data_updated'));
      }
    } catch {
      alert('Terjadi kesalahan koneksi saat menghapus data Sts SAP.');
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

      const res = await fetch(`/api/sulam/master-sts-sap?${params.toString()}`);
      const json = await res.json();
      if (json.success) {
        setDataList(json.data || []);
        if (json.pagination) setTotalCount(json.pagination.total);
      }
    } catch (err) {
      console.error('Error fetching Sts SAP:', err);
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

  const closeUploadModal = () => {
    if (isUploading) return;
    setIsUploadOpen(false);
    setUploadFile(null);
    setUploadMessage(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadFile) return;

    try {
      setIsUploading(true);
      setUploadMessage(null);
      const formData = new FormData();
      formData.append('file', uploadFile);
      formData.append('mode', uploadMode);

      const res = await fetch('/api/sulam/master-sts-sap', {
        method: 'POST',
        body: formData,
      });
      const rawText = await res.text();
      let json: any = {};
      try {
        json = rawText ? JSON.parse(rawText) : {};
      } catch {
        json = {};
      }

      if (res.ok && json.success) {
        setUploadMessage({ type: 'success', text: json.message || 'Berhasil mengunggah data.' });
        setUploadFile(null);
        if (fileInputRef.current) fileInputRef.current.value = '';
        if (page !== 1) setPage(1);
        else fetchData(true);
        window.dispatchEvent(new Event('sulam_updated'));
        window.dispatchEvent(new Event('master_data_updated'));
        setTimeout(() => {
          setIsUploadOpen(false);
          setUploadMessage(null);
        }, 1500);
      } else {
        setUploadMessage({ type: 'error', text: json.message || `Gagal mengunggah data (${res.status}).` });
      }
    } catch (err: any) {
      setUploadMessage({ type: 'error', text: err.message || 'Terjadi kesalahan sistem.' });
    } finally {
      setIsUploading(false);
    }
  };

  const totalPages = Math.ceil(totalCount / pageSize) || 1;

  return (
    <div className="space-y-4">
      {/* Header Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-md shadow-emerald-500/20 shrink-0">
            <Database className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
                Master Data Sts SAP
              </h1>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 whitespace-nowrap shrink-0">
                {totalCount} Data
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-0.5">
              Data status SAP lengkap (88 kolom) sebagai sumber referensi Status Lokasi terkini pada List Sulam
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {canUploadMasterData && (
            <button
              type="button"
              onClick={() => setIsUploadOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-all shadow-sm shadow-emerald-600/20 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload Excel</span>
            </button>
          )}

          <a
            href={(() => {
              const p = new URLSearchParams();
              if (search) p.set('search', search);
              return `/api/sulam/master-sts-sap/export?${p.toString()}`;
            })()}
            download
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-bold transition-all shadow-2xs cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export</span>
          </a>

          {canUploadMasterData && (
            <a
              href="/api/sulam/master-sts-sap/template"
              download
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-slate-100 text-xs font-semibold transition-all shadow-2xs cursor-pointer"
              title="Download Template Excel (88 Kolom)"
            >
              <FileText className="w-3.5 h-3.5 text-emerald-600" />
              <span className="hidden sm:inline">Template</span>
            </a>
          )}
        </div>
      </div>

      {/* Search Bar */}
      <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Cari Lokasi"
            className="w-full pl-8 pr-8 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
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
              <XCircle className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
          Menampilkan {dataList.length} dari {totalCount} data (88 kolom SAP)
        </span>
      </div>

      {/* Main Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
        <div className="max-h-[600px] overflow-x-auto overflow-y-auto">
          <table className="w-full text-xs border-separate border-spacing-0">
            <thead className="sticky top-0 z-20 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 uppercase font-bold tracking-wider shadow-xs">
              <tr>
                <th className="py-3 px-3 text-center border-r border-b border-slate-200/80 dark:border-slate-700/80 bg-slate-100 dark:bg-slate-800 min-w-[50px] whitespace-nowrap">
                  No
                </th>
                {STS_SAP_COLUMNS.map((col) => (
                  <th
                    key={col.key}
                    className="py-3 px-3 text-center border-r border-b border-slate-200/80 dark:border-slate-700/80 bg-slate-100 dark:bg-slate-800 whitespace-nowrap"
                    style={{ minWidth: `${Math.max(85, (col.width || 14) * 7)}px` }}
                  >
                    {col.header}
                  </th>
                ))}
                {canDeleteMaster && (
                  <th className="py-3 px-3 text-center border-b border-slate-200/80 dark:border-slate-700/80 bg-slate-100 dark:bg-slate-800 min-w-[70px] whitespace-nowrap">
                    Aksi
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium">
              {loading ? (
                <tr>
                  <td colSpan={STS_SAP_COLUMNS.length + 1 + (canDeleteMaster ? 1 : 0)} className="py-16 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <RefreshCw className="w-6 h-6 animate-spin text-emerald-500" />
                      <p className="text-xs font-semibold">Memuat data Sts SAP...</p>
                    </div>
                  </td>
                </tr>
              ) : dataList.length === 0 ? (
                <tr>
                  <td colSpan={STS_SAP_COLUMNS.length + 1 + (canDeleteMaster ? 1 : 0)} className="py-16 text-center text-slate-400">
                    <p className="text-xs font-semibold">Belum ada data Sts SAP. Unggah Excel untuk mengisi data.</p>
                  </td>
                </tr>
              ) : (
                dataList.map((row, idx) => (
                  <tr key={row.id || idx} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors">
                    <td className="py-2.5 px-3 text-center text-slate-500 border-r border-slate-200/70 dark:border-slate-800/70">
                      {(page - 1) * pageSize + idx + 1}
                    </td>
                    {STS_SAP_COLUMNS.map((col) => {
                      const raw = row[col.key];
                      let display = '-';
                      if (col.type === 'date') {
                        display = raw ? formatSapDateDisplay(raw) : '-';
                      } else if (col.type === 'number') {
                        display = raw !== null && raw !== undefined ? Number(raw).toLocaleString('id-ID') : '-';
                      } else {
                        display = raw ? String(raw) : '-';
                      }
                      const isLokasi = col.key === 'lokasi';
                      return (
                        <td
                          key={col.key}
                          className={`py-2.5 px-3 text-center border-r border-slate-200/70 dark:border-slate-800/70 whitespace-nowrap ${
                            isLokasi
                              ? 'font-black text-slate-900 dark:text-white'
                              : col.key === 'statusLokasi'
                              ? 'font-bold text-emerald-700 dark:text-emerald-300'
                              : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {display}
                        </td>
                      );
                    })}
                    {canDeleteMaster && (
                      <td className="py-2.5 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => setDeletingItem(row)}
                          className="inline-flex items-center justify-center p-1.5 rounded-lg border border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-rose-600 dark:text-rose-400 transition-colors cursor-pointer"
                          title="Hapus Data"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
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

      {/* Upload Modal */}
      {isUploadOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Upload className="w-4 h-4 text-emerald-600" />
                <span>Unggah Master Data Sts SAP</span>
              </h3>
              <button
                type="button"
                onClick={closeUploadModal}
                disabled={isUploading}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer disabled:opacity-40"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {uploadMessage && (
              <div
                className={`p-3 rounded-xl text-xs flex items-start gap-2 ${
                  uploadMessage.type === 'success'
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                    : 'bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
                }`}
              >
                {uploadMessage.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <span>{uploadMessage.text}</span>
              </div>
            )}

            <form onSubmit={handleUploadSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">Metode Unggah</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setUploadMode('full_replace')}
                    className={`py-2 px-3 rounded-xl border font-bold text-center transition-all cursor-pointer ${
                      uploadMode === 'full_replace'
                        ? 'border-emerald-500 bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500/40'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Replace All
                  </button>
                  <button
                    type="button"
                    onClick={() => setUploadMode('partial')}
                    className={`py-2 px-3 rounded-xl border font-bold text-center transition-all cursor-pointer ${
                      uploadMode === 'partial'
                        ? 'border-emerald-500 bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500/40'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Tambah Data
                  </button>
                </div>
                <p className="text-[11px] text-slate-400 mt-1.5">
                  {uploadMode === 'full_replace'
                    ? 'Menghapus seluruh data Sts SAP lama dan menggantinya dengan data baru.'
                    : 'Menambahkan baris baru ke tabel Sts SAP tanpa merusak data yang sudah ada.'}
                </p>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Pilih Berkas Excel (.xlsx, .xls)
                </label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx, .xls"
                  onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                  className="w-full text-xs text-slate-600 dark:text-slate-300 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-emerald-600 file:text-white hover:file:bg-emerald-700 cursor-pointer"
                  required
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={closeUploadModal}
                  disabled={isUploading}
                  className="px-4 py-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 font-semibold cursor-pointer disabled:opacity-40"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isUploading || !uploadFile}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold transition-all shadow-sm cursor-pointer flex items-center gap-1.5"
                >
                  {isUploading ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Mengunggah...</span>
                    </>
                  ) : (
                    <>
                      <Upload className="w-3.5 h-3.5" />
                      <span>Mulai Unggah</span>
                    </>
                  )}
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
        title="Hapus Data Master Sts SAP"
        itemLabel={deletingItem ? `${deletingItem.lokasi || 'Baris #' + deletingItem.id}` : undefined}
        isDeleting={isDeletingItem}
      />
    </div>
  );
}
