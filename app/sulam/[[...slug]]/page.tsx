'use client';

import React, { useState, useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import Header from '@/components/Header';
import MonitorSulamView from '@/components/sulam/MonitorSulamView';
import FormOrderSulamView from '@/components/sulam/FormOrderSulamView';
import FormDropSulamView from '@/components/sulam/FormDropSulamView';
import FormRealisasiSulamView from '@/components/sulam/FormRealisasiSulamView';
import ApprovalOrderView from '@/components/sulam/ApprovalOrderView';
import MasterStatusLokasiView from '@/components/MasterStatusLokasiView';
import MasterOrderSulamView from '@/components/sulam/MasterOrderSulamView';
import MasterDropBibitSulamView from '@/components/sulam/MasterDropBibitSulamView';
import MasterRealSulamView from '@/components/sulam/MasterRealSulamView';
import MasterSpekBibitSulamView from '@/components/sulam/MasterSpekBibitSulamView';
import MasterStsSapView from '@/components/sulam/MasterStsSapView';
import UserManagementView from '@/components/UserManagementView';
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

export default function SulamPage() {
  const { user, isLoading: authLoading } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const canAccessSulam = Boolean(user && hasPortalAccess(user, 'sulam'));
  const canAccessMonitorSulam = hasMenuAccess(user, 'sulam', 'monitor_sulam');
  const canAccessFormInput = hasMenuAccess(user, 'sulam', 'form_input');
  const canAccessOrderSulam = canAccessFormInput || hasMenuAccess(user, 'sulam', 'form_order_sulam');
  const canAccessDropSulam = canAccessFormInput || hasMenuAccess(user, 'sulam', 'form_drop_sulam');
  const canAccessRealisasiSulam = canAccessFormInput || hasMenuAccess(user, 'sulam', 'form_realisasi_sulam');
  const canAccessApprovalOrder = hasMenuAccess(user, 'sulam', 'approval_order');
  const canAccessMasterSulam = hasMenuAccess(user, 'sulam', 'master_data');
  const canAccessUserMgmtSulam = hasMenuAccess(user, 'sulam', 'user_management');

  // Guard login Portal Sulam (sesuai role atau kustomisasi menu oleh Super Admin)
  useEffect(() => {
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
  }, [authLoading, user, canAccessSulam, pathname, router]);

  // Inisialisasi awal berdasarkan URL saat ini
  const initial = parseSulamPathname(pathname || '/sulam');
  const [activeTab, setActiveTab] = useState<string>(initial.activeTab);
  const [formInputSubTab, setFormInputSubTab] = useState<string>(initial.formInputSubTab || 'form_order_sulam');
  const [masterDataSubTab, setMasterDataSubTab] = useState<string>(initial.masterDataSubTab);

  // Rekam portal aktif di sesi & sinkronisasi tab dari URL
  useEffect(() => {
    if (!pathname) return;
    const parsed = parseSulamPathname(pathname);

    if (!authLoading && user && canAccessSulam) {
      if (pathname === '/sulam' || !hasMenuAccess(user, 'sulam', parsed.activeTab)) {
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
  }, [pathname, router, authLoading, user, canAccessSulam]);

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

  // Tampilan loading / pemeriksaan hak akses Portal Sulam
  if (authLoading || !user || !canAccessSulam) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="w-8 h-8 text-teal-600 animate-spin" />
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            {!user ? 'Memeriksa sesi pengguna...' : !canAccessSulam ? 'Anda tidak memiliki akses Portal Sulam. Mengalihkan...' : 'Memeriksa hak akses pengguna...'}
          </span>
        </div>
      </div>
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
            <div className={masterDataSubTab === 'master_sts_sap' ? 'block' : 'hidden'}>
              <MasterStsSapView />
            </div>
          </div>
        )}
        {canAccessUserMgmtSulam && (
          <div className={activeTab === 'user_management' ? 'space-y-6 animate-in fade-in duration-150' : 'hidden'}>
            <UserManagementView portal="sulam" />
          </div>
        )}
      </main>
      </div>
    </div>
  );
}

