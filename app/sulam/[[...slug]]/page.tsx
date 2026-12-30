'use client';

import React, { useState, useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { AlertCircle, LogIn } from 'lucide-react';
import Header from '@/components/Header';
import PageLoadingScreen from '@/components/PageLoadingScreen';
import MonitorSulamView from '@/components/sulam/MonitorSulamView';
import FormOrderSulamView from '@/components/sulam/FormOrderSulamView';
import FormDropSulamView from '@/components/sulam/FormDropSulamView';
import FormRealisasiSulamView from '@/components/sulam/FormRealisasiSulamView';
import ApprovalOrderView from '@/components/sulam/ApprovalOrderView';
import PlantingMonitoringView from '@/components/sulam/PlantingMonitoringView';
import MasterStatusLokasiView from '@/components/MasterStatusLokasiView';
import MasterOrderSulamView from '@/components/sulam/MasterOrderSulamView';
import MasterDropBibitSulamView from '@/components/sulam/MasterDropBibitSulamView';
import MasterRealSulamView from '@/components/sulam/MasterRealSulamView';
import MasterSpekBibitSulamView from '@/components/sulam/MasterSpekBibitSulamView';
import UserManagementView from '@/components/UserManagementView';
import PanduanPenggunaView from '@/components/PanduanPenggunaView';
import { useAuth } from '@/components/AuthProvider';
import {
  getDefaultPortalRoute,
  hasMenuAccess,
  hasPortalAccess,
} from '@/lib/menuAccess';
import {
  parseSulamPathname,
  getSulamRoute,
} from '@/lib/portalRoutes';

// Mencegah eksekusi ganda pada React StrictMode sehingga token 1x klik tidak terkonsumsi dua kali
const inFlightSulamWaClaims = new Map<string, Promise<any>>();

function claimSulamWaTokenOnce(token: string) {
  const existing = inFlightSulamWaClaims.get(token);
  if (existing) return existing;

  const promise = fetch('/api/sulam/wa-link', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
  }).then(async (res) => {
    const json = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, json };
  });

  inFlightSulamWaClaims.set(token, promise);
  return promise;
}

export default function SulamPage() {
  const { user, isLoading: authLoading, setUserDirectly } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [waTokenState, setWaTokenState] = useState<'idle' | 'claiming' | 'error'>(() => {
    if (typeof window !== 'undefined') {
      const t = new URLSearchParams(window.location.search).get('wa_token')?.trim();
      if (t) return 'claiming';
    }
    return 'idle';
  });
  const [waTokenError, setWaTokenError] = useState<string | null>(null);
  const [waTokenTicket, setWaTokenTicket] = useState<string | null>(null);
  const canAccessSulam = Boolean(user && hasPortalAccess(user, 'sulam'));
  const canAccessMonitorSulam = hasMenuAccess(user, 'sulam', 'monitor_sulam');
  const canAccessFormInput = hasMenuAccess(user, 'sulam', 'form_input');
  const canAccessOrderSulam = canAccessFormInput || hasMenuAccess(user, 'sulam', 'form_order_sulam');
  const canAccessDropSulam = canAccessFormInput || hasMenuAccess(user, 'sulam', 'form_drop_sulam');
  const canAccessRealisasiSulam = canAccessFormInput || hasMenuAccess(user, 'sulam', 'form_realisasi_sulam');
  const canAccessApprovalOrder = hasMenuAccess(user, 'sulam', 'approval_order');
  const canAccessPlantingMonitoring = hasMenuAccess(user, 'sulam', 'planting_monitoring');
  const canAccessMasterSulam = hasMenuAccess(user, 'sulam', 'master_data');
  const canAccessUserMgmtSulam = hasMenuAccess(user, 'sulam', 'user_management');

  // Proses auto-login link WhatsApp (?wa_token=...) sebelum guard redirect login berjalan
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const token = new URLSearchParams(window.location.search).get('wa_token')?.trim() || '';
    if (!token) return;

    let cancelled = false;
    setWaTokenState('claiming');
    setWaTokenError(null);

    claimSulamWaTokenOnce(token)
      .then(({ ok, json }) => {
        if (cancelled) return;
        if (json?.nomorTiket) {
          setWaTokenTicket(String(json.nomorTiket));
        }
        if (!ok || !json?.success || !json?.user) {
          setWaTokenState('error');
          setWaTokenError(
            json?.message || 'Tautan tidak dapat digunakan. Silakan masuk melalui halaman login.'
          );
          return;
        }
        setUserDirectly(json.user);
        const nextUrl = json.redirectTo || '/sulam/approval-order';
        window.location.replace(nextUrl);
      })
      .catch(() => {
        if (cancelled) return;
        setWaTokenState('error');
        setWaTokenError('Gagal terhubung ke server untuk memverifikasi tautan WhatsApp.');
      });

    return () => {
      cancelled = true;
    };
  }, [setUserDirectly]);

  // Guard login Portal Sulam (sesuai role atau kustomisasi menu oleh Super Admin)
  useEffect(() => {
    const hasWaToken =
      typeof window !== 'undefined' &&
      Boolean(new URLSearchParams(window.location.search).get('wa_token')?.trim());
    if (hasWaToken || waTokenState !== 'idle') return;

    if (!authLoading) {
      if (!user) {
        router.replace(
          `/login?callbackUrl=${encodeURIComponent(
            pathname || '/sulam'
          )}`
        );
      } else if (!canAccessSulam) {
        router.replace('/login?error=unauthorized');
      }
    }
  }, [authLoading, user, canAccessSulam, pathname, router, waTokenState]);

  // Inisialisasi awal berdasarkan URL saat ini
  const initial = parseSulamPathname(pathname || '/sulam');
  const [activeTab, setActiveTab] = useState<string>(initial.activeTab);
  const [formInputSubTab, setFormInputSubTab] = useState<string>(initial.formInputSubTab || 'form_order_sulam');
  const [masterDataSubTab, setMasterDataSubTab] = useState<string>(initial.masterDataSubTab);

  // Rekam portal aktif di sesi & sinkronisasi tab dari URL
  useEffect(() => {
    if (!pathname) return;
    const hasWaToken =
      typeof window !== 'undefined' &&
      Boolean(new URLSearchParams(window.location.search).get('wa_token')?.trim());
    if (hasWaToken || waTokenState !== 'idle') return;

    const parsed = parseSulamPathname(pathname);

    if (!authLoading && user && canAccessSulam) {
      if (
        pathname === '/sulam' ||
        (parsed.activeTab !== 'panduan_pengguna' && !hasMenuAccess(user, 'sulam', parsed.activeTab))
      ) {
        const fallbackRoute = getDefaultPortalRoute(user, 'sulam');
        if (fallbackRoute && fallbackRoute !== pathname) {
          const fallbackParsed = parseSulamPathname(fallbackRoute);
          setActiveTab(fallbackParsed.activeTab);
          setFormInputSubTab(fallbackParsed.formInputSubTab || 'form_order_sulam');
          setMasterDataSubTab(fallbackParsed.masterDataSubTab);
          router.replace(fallbackRoute);
          return;
        }
      }
    }

    if (parsed.redirectTo && parsed.redirectTo !== pathname) {
      router.replace(parsed.redirectTo);
      return;
    }

    setActiveTab(parsed.activeTab);
    setFormInputSubTab(parsed.formInputSubTab || 'form_order_sulam');
    setMasterDataSubTab(parsed.masterDataSubTab);

    if (typeof window !== 'undefined') {
      sessionStorage.setItem('ggf_active_portal', pathname);
    }
  }, [pathname, router, authLoading, user, canAccessSulam, waTokenState]);

  // Dukung tombol Back / Forward browser tanpa reload
  useEffect(() => {
    const handlePopState = () => {
      if (typeof window !== 'undefined') {
        const parsed = parseSulamPathname(window.location.pathname);
        setActiveTab(parsed.activeTab);
        setFormInputSubTab(parsed.formInputSubTab || 'form_order_sulam');
        setMasterDataSubTab(parsed.masterDataSubTab);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Handler navigasi instan: ubah state langsung (0 ms jeda) dan perbarui URL di address bar
  const handleTabChange = (newTab: string) => {
    setActiveTab(newTab);
    const targetRoute = getSulamRoute(
      newTab,
      newTab === 'master_data' || newTab === 'master_data_sulam'
        ? masterDataSubTab
        : newTab === 'form_input'
        ? formInputSubTab
        : undefined
    );
    if (typeof window !== 'undefined') {
      window.history.pushState(null, '', targetRoute);
      sessionStorage.setItem('ggf_active_portal', targetRoute);
    }
  };

  const handleFormInputSubTabChange = (newSubTab: string) => {
    setFormInputSubTab(newSubTab);
    const targetRoute = getSulamRoute('form_input', newSubTab);
    if (typeof window !== 'undefined') {
      window.history.pushState(null, '', targetRoute);
      sessionStorage.setItem('ggf_active_portal', targetRoute);
    }
  };

  const handleMasterDataSubTabChange = (newSubTab: string) => {
    setMasterDataSubTab(newSubTab);
    const targetRoute = getSulamRoute('master_data', newSubTab);
    if (typeof window !== 'undefined') {
      window.history.pushState(null, '', targetRoute);
      sessionStorage.setItem('ggf_active_portal', targetRoute);
    }
  };

  if (waTokenState === 'error') {
    const loginCallback = waTokenTicket
      ? `/sulam/approval-order?ticket=${encodeURIComponent(waTokenTicket)}`
      : '/sulam/approval-order';
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-lg p-6 text-center space-y-4">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/40 flex items-center justify-center text-rose-600">
            <AlertCircle className="w-6 h-6" />
          </div>
          <h1 className="text-base font-extrabold text-slate-900 dark:text-white">
            Tautan Tidak Dapat Dibuka
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {waTokenError || 'Tautan WhatsApp sudah digunakan atau tidak valid.'}
          </p>
          <button
            type="button"
            onClick={() => router.replace(`/login?callbackUrl=${encodeURIComponent(loginCallback)}`)}
            className="inline-flex items-center justify-center gap-2 w-full px-4 py-2.5 rounded-xl bg-[#00873D] hover:bg-[#007332] text-white text-xs font-bold transition-colors cursor-pointer"
          >
            <LogIn className="w-4 h-4" />
            <span>Masuk ke Halaman Login</span>
          </button>
        </div>
      </div>
    );
  }

  // Tampilan loading / pemeriksaan hak akses Portal Sulam
  if (waTokenState === 'claiming' || authLoading || !user || !canAccessSulam) {
    return (
      <PageLoadingScreen
        portal="sulam"
        targetLabel={waTokenState === 'claiming' ? 'Approval Order Sulam' : undefined}
        subtitle={
          !authLoading && user && !canAccessSulam && waTokenState !== 'claiming'
            ? 'Anda tidak memiliki akses Portal Sulam. Mengalihkan'
            : undefined
        }
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col transition-colors duration-200 w-full max-w-full overflow-x-hidden">
      {/* Header Utama Portal Sulam */}
      <Header
        activeTab={activeTab}
        onTabChange={handleTabChange}
        currentPortal="sulam"
        formInputSubTab={formInputSubTab}
        onFormInputSubTabChange={handleFormInputSubTabChange}
        masterDataSubTab={masterDataSubTab}
        onMasterDataSubTabChange={handleMasterDataSubTabChange}
      />

      {/* Main Body Content - Offset Mini Sidebar di Desktop */}
      <div className="flex-1 md:pl-16 flex flex-col w-full min-w-0">
      <main className="flex-1 p-2 sm:p-4 md:p-5 pb-20 sm:pb-8 space-y-4 sm:space-y-6 w-full max-w-full overflow-x-hidden">
        {canAccessMonitorSulam && (
          <div className={activeTab === 'monitor_sulam' ? 'space-y-6 animate-in fade-in duration-150' : 'hidden'}>
            <MonitorSulamView />
          </div>
        )}
        {(canAccessOrderSulam || canAccessDropSulam || canAccessRealisasiSulam) && (
          <div className={activeTab === 'form_input' ? 'space-y-6 animate-in fade-in duration-150' : 'hidden'}>
            {canAccessOrderSulam && (
              <div className={formInputSubTab === 'form_order_sulam' ? 'block' : 'hidden'}>
                <FormOrderSulamView />
              </div>
            )}
            {canAccessDropSulam && (
              <div className={formInputSubTab === 'form_drop_sulam' ? 'block' : 'hidden'}>
                <FormDropSulamView />
              </div>
            )}
            {canAccessRealisasiSulam && (
              <div className={formInputSubTab === 'form_realisasi_sulam' ? 'block' : 'hidden'}>
                <FormRealisasiSulamView />
              </div>
            )}
          </div>
        )}
        {canAccessApprovalOrder && (
          <div className={activeTab === 'approval_order' ? 'space-y-6 animate-in fade-in duration-150' : 'hidden'}>
            <ApprovalOrderView />
          </div>
        )}
        {canAccessPlantingMonitoring && (
          <div className={activeTab === 'planting_monitoring' ? 'space-y-6 animate-in fade-in duration-150' : 'hidden'}>
            <PlantingMonitoringView />
          </div>
        )}
        {canAccessMasterSulam && (
          <div className={(activeTab === 'master_data' || activeTab === 'master_data_sulam') ? 'space-y-6 animate-in fade-in duration-150' : 'hidden'}>
            <div className={masterDataSubTab === 'master_status_lokasi' ? 'block' : 'hidden'}>
              <MasterStatusLokasiView hideUploadAndTemplate={true} portal="sulam" />
            </div>
            <div className={masterDataSubTab === 'master_order' ? 'block' : 'hidden'}>
              <MasterOrderSulamView />
            </div>
            <div className={masterDataSubTab === 'master_drop' ? 'block' : 'hidden'}>
              <MasterDropBibitSulamView />
            </div>
            <div className={masterDataSubTab === 'master_real' ? 'block' : 'hidden'}>
              <MasterRealSulamView />
            </div>
            <div className={masterDataSubTab === 'master_spek' ? 'block' : 'hidden'}>
              <MasterSpekBibitSulamView />
            </div>
          </div>
        )}
        {canAccessUserMgmtSulam && (
          <div className={activeTab === 'user_management' ? 'space-y-6 animate-in fade-in duration-150' : 'hidden'}>
            <UserManagementView portal="sulam" />
          </div>
        )}
        {activeTab === 'panduan_pengguna' && (
          <div className="space-y-6 animate-in fade-in duration-150">
            <PanduanPenggunaView />
          </div>
        )}
      </main>
      </div>
    </div>
  );
}

