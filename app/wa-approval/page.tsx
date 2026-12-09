'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, AlertCircle, CheckCircle2, LogIn } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';

// Mencegah eksekusi ganda pada React StrictMode sehingga token 1x klik tidak terkonsumsi dua kali
const inFlightWaTokenClaims = new Map<string, Promise<any>>();

function claimWaLinkOnce(token: string) {
  const existing = inFlightWaTokenClaims.get(token);
  if (existing) return existing;

  const promise = fetch('/api/sulam/wa-link', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
  }).then(async (res) => {
    const json = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, json };
  });

  inFlightWaTokenClaims.set(token, promise);
  return promise;
}

export default function WaApprovalLandingPage() {
  const router = useRouter();
  const { setUserDirectly } = useAuth();
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [message, setMessage] = useState('Memverifikasi tautan persetujuan WhatsApp...');
  const [targetTicket, setTargetTicket] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const token = params.get('token')?.trim() || '';

    if (!token) {
      setStatus('error');
      setMessage('Token tautan WhatsApp tidak ditemukan.');
      return;
    }

    let cancelled = false;
    claimWaLinkOnce(token)
      .then(({ ok, json }) => {
        if (cancelled) return;
        if (json?.nomorTiket) {
          setTargetTicket(String(json.nomorTiket));
        }

        if (!ok || !json?.success || !json?.user) {
          setStatus('error');
          setMessage(json?.message || 'Tautan tidak dapat digunakan. Silakan masuk melalui halaman login.');
          return;
        }

        setUserDirectly(json.user);
        setStatus('success');
        setMessage(`Berhasil masuk sebagai ${json.user.name}. Mengarahkan ke Approval Order...`);
        const nextUrl = json.redirectTo || '/sulam/approval-order';
        window.location.replace(nextUrl);
      })
      .catch(() => {
        if (cancelled) return;
        setStatus('error');
        setMessage('Gagal terhubung ke server untuk memverifikasi tautan WhatsApp.');
      });

    return () => {
      cancelled = true;
    };
  }, [setUserDirectly]);

  const loginCallback = targetTicket
    ? `/sulam/approval-order?ticket=${encodeURIComponent(targetTicket)}`
    : '/sulam/approval-order';

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-lg p-6 text-center space-y-4">
        {status === 'loading' && (
          <>
            <div className="mx-auto w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 flex items-center justify-center text-[#00873D]">
              <Loader2 className="w-6 h-6 animate-spin" />
            </div>
            <h1 className="text-base font-extrabold text-slate-900 dark:text-white">
              Membuka Approval Order Sulam
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">{message}</p>
          </>
        )}

        {status === 'success' && (
          <>
            <div className="mx-auto w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 flex items-center justify-center text-[#00873D]">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <h1 className="text-base font-extrabold text-slate-900 dark:text-white">
              Akses Berhasil
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-300">{message}</p>
          </>
        )}

        {status === 'error' && (
          <>
            <div className="mx-auto w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/40 flex items-center justify-center text-rose-600">
              <AlertCircle className="w-6 h-6" />
            </div>
            <h1 className="text-base font-extrabold text-slate-900 dark:text-white">
              Tautan Tidak Dapat Dibuka
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{message}</p>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => router.replace(`/login?callbackUrl=${encodeURIComponent(loginCallback)}`)}
                className="inline-flex items-center justify-center gap-2 w-full px-4 py-2.5 rounded-xl bg-[#00873D] hover:bg-[#007332] text-white text-xs font-bold transition-colors cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>Masuk ke Halaman Login</span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

