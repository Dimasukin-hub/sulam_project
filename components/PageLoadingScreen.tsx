'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { parseSulamPathname } from '@/lib/portalRoutes';

export type LoadingPortalKind = 'labita' | 'gorong_gorong' | 'sulam';

interface PageLoadingScreenProps {
  portal?: LoadingPortalKind;
  targetLabel?: string;
  subtitle?: string;
}

const SULAM_LABELS: Record<string, string> = {
  monitor_sulam: 'Monitoring Sulam',
  'form_input:form_order_sulam': 'Form Input - Form Order Sulam',
  'form_input:form_drop_sulam': 'Form Input - Form Drop Sulam',
  'form_input:form_realisasi_sulam': 'Form Input - Form Realisasi Sulam',
  approval_order: 'Approval Order Sulam',
  planting_monitoring: 'Planting Monitoring',
  'master_data:master_status_lokasi': 'Master Data - Master Status Lokasi',
  'master_data:master_order': 'Master Data - Master Data Order Sulam',
  'master_data:master_drop': 'Master Data - Master Data Drop Bibit',
  'master_data:master_real': 'Master Data - Master Data Real Sulam',
  'master_data:master_spek': 'Master Data - Master Data Spek Bibit Sulam',
  user_management: 'Manajemen User Sulam',
};

export function resolvePortalLoadingLabel(
  pathname?: string | null,
  portalHint?: LoadingPortalKind
): string {
  const clean = (pathname || '').replace(/\/+$/, '');

  if (clean.startsWith('/wa-approval')) {
    return 'Approval Order Sulam';
  }

  if (portalHint === 'sulam' || clean.startsWith('/sulam')) {
    if (!clean || clean === '/sulam') return 'Monitoring Sulam';
    const parsed = parseSulamPathname(clean);
    if (parsed.activeTab === 'form_input') {
      return SULAM_LABELS[`form_input:${parsed.formInputSubTab}`] || 'Form Input Sulam';
    }
    if (parsed.activeTab === 'master_data' || parsed.activeTab === 'master_data_sulam') {
      return SULAM_LABELS[`master_data:${parsed.masterDataSubTab}`] || 'Master Data Sulam';
    }
    return SULAM_LABELS[parsed.activeTab] || 'Portal Sulam';
  }

  return 'Portal Sulam';
}

export default function PageLoadingScreen({
  portal,
  targetLabel,
  subtitle,
}: PageLoadingScreenProps) {
  const pathname = usePathname();
  const resolvedTarget = (targetLabel || resolvePortalLoadingLabel(pathname, portal))
    .trim()
    .replace(/\.+$/, '');
  const displaySubtitle = (subtitle || `Membuka ${resolvedTarget}`)
    .trim()
    .replace(/\.+$/, '');

  return (
    <div className="min-h-screen w-full flex items-center justify-center p-4 bg-white dark:bg-slate-950">
      <div className="w-full max-w-[430px] rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_14px_40px_-10px_rgba(15,23,42,0.12)] dark:shadow-2xl px-8 py-10 flex flex-col items-center text-center">
        <img
          src="/assets/logo.png"
          alt="Great Giant Foods"
          className="h-14 w-auto object-contain mb-4 select-none"
        />
        <div
          className="w-11 h-11 rounded-full border-[4px] border-[#00873D]/15 border-t-[#00873D] border-r-[#00873D] animate-spin"
          aria-hidden="true"
        />
        <h2 className="mt-5 text-[18px] font-bold text-slate-800 dark:text-slate-100 tracking-tight">
          Memuat Laman
        </h2>
        <p className="mt-1.5 text-sm font-medium text-slate-500 dark:text-slate-400">
          {displaySubtitle}
        </p>
      </div>
    </div>
  );
}

