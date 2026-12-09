import crypto from 'crypto';
import type { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { sanitizeAllowedMenus } from '@/lib/menuAccess';
import {
  extractTicketWilayahList,
  parseSulamTicketItems,
  SulamTicketItem,
} from '@/lib/sulamTicketItems';

export type SulamWaStage = 'kepala_wilayah' | 'ka_bag_planting_pg' | 'manajer_fe';

export interface NotifySulamApprovalParams {
  ticket: any;
  stage: SulamWaStage;
  actorName?: string | null;
  baseUrl?: string | null;
}

const STAGE_LABEL: Record<SulamWaStage, string> = {
  kepala_wilayah: 'Ka Wil',
  ka_bag_planting_pg: 'Ka Bag Planting PG',
  manajer_fe: 'Manager FE',
};

/**
 * Resolve public base URL for WA deep links from env (`APP_URL` / `NEXT_PUBLIC_APP_URL`) or incoming request headers.
 */
export function resolveSulamBaseUrl(request?: NextRequest | null): string {
  const envUrl =
    process.env.APP_URL?.trim() ||
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    '';
  if (envUrl) {
    return envUrl.replace(/\/+$/, '');
  }
  if (request) {
    const fwdHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
    const host = fwdHost || request.headers.get('host')?.trim();
    const fwdProto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();
    if (host) {
      const proto = fwdProto || (host.includes('localhost') || host.startsWith('127.') ? 'http' : 'https');
      return `${proto}://${host}`.replace(/\/+$/, '');
    }
    if (request.nextUrl?.origin) {
      return request.nextUrl.origin.replace(/\/+$/, '');
    }
  }
  return 'http://localhost:3000';
}

/**
 * Normalize one or multiple comma/semicolon-separated phone numbers into Fonnte target string.
 */
export function normalizeFonnteTargets(raw?: string | null): string {
  if (!raw) return '';
  const cleaned = String(raw)
    .split(/[,;\n]+/)
    .map((part) => part.replace(/[^\d+]/g, '').replace(/^\+/, '').trim())
    .filter((num) => num.length >= 8);
  return Array.from(new Set(cleaned)).join(',');
}

/**
 * Resolve destination WhatsApp number(s) from `.env` based on approval stage and wilayah.
 */
export function resolveTargetPhonesForStage(
  stage: SulamWaStage,
  targetWilayah?: string | null
): string {
  if (stage === 'kepala_wilayah') {
    const cleanWil = targetWilayah ? String(targetWilayah).trim().toUpperCase() : '';
    if (cleanWil) {
      const wilEnvKey = `FONNTE_KAWIL_${cleanWil}_TARGET`;
      const wilTarget = normalizeFonnteTargets(process.env[wilEnvKey]);
      if (wilTarget) return wilTarget;
    }
    return normalizeFonnteTargets(process.env.FONNTE_KAWIL_TARGET);
  }
  if (stage === 'ka_bag_planting_pg') {
    return normalizeFonnteTargets(process.env.FONNTE_KABAG_PLANTING_TARGET);
  }
  return normalizeFonnteTargets(process.env.FONNTE_MANAGER_FE_TARGET);
}

/**
 * Send a WhatsApp message using Fonnte API (`https://api.fonnte.com/send`). Never throws.
 */
export async function sendFonnteWhatsApp(params: {
  target: string;
  message: string;
}): Promise<{ ok: boolean; error?: string }> {
  const token = process.env.FONNTE_TOKEN?.trim() || '';
  if (!token) {
    console.warn('[SulamWA] FONNTE_TOKEN belum diatur di .env; notifikasi WA dilewati.');
    return { ok: false, error: 'FONNTE_TOKEN not configured' };
  }
  if (!params.target) {
    return { ok: false, error: 'Target phone empty' };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);

  try {
    const body = new URLSearchParams({
      target: params.target,
      message: params.message,
      countryCode: '62',
    });

    const res = await fetch('https://api.fonnte.com/send', {
      method: 'POST',
      headers: {
        Authorization: token,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
      signal: controller.signal,
    });

    const text = await res.text();
    let json: any = null;
    try {
      json = JSON.parse(text);
    } catch {
      // ignore non-JSON response
    }

    if (!res.ok || (json && json.status === false)) {
      const reason = json?.reason || json?.detail || text || `HTTP ${res.status}`;
      console.warn('[SulamWA] Fonnte send failed:', reason);
      return { ok: false, error: String(reason) };
    }

    return { ok: true };
  } catch (err: any) {
    console.warn('[SulamWA] Error calling Fonnte API:', err?.message || err);
    return { ok: false, error: String(err?.message || err) };
  } finally {
    clearTimeout(timeout);
  }
}

function summarizeItemsForWa(items: SulamTicketItem[], fallbackTicket: any) {
  if (!items || items.length === 0) {
    const ritParts: string[] = [];
    if (Number(fallbackTicket?.ritCD) > 0) ritParts.push(`${fallbackTicket.ritCD} Rit CD`);
    if (Number(fallbackTicket?.ritFuso) > 0) ritParts.push(`${fallbackTicket.ritFuso} Rit Fuso`);
    return {
      wilayahText: String(fallbackTicket?.wilayah || '-'),
      lokasiText: String(fallbackTicket?.lokasi || '-'),
      spekText: String(fallbackTicket?.kelasBibit || '-'),
      kebutuhanText: ritParts.length > 0 ? ritParts.join(', ') : '-',
    };
  }

  const wilList = Array.from(
    new Set(items.map((i) => String(i.wilayah || '').trim().toUpperCase()).filter(Boolean))
  );
  const lokList = items.map((i) => i.lokasi).filter(Boolean);
  const spekList = Array.from(new Set(items.map((i) => i.kelasBibit).filter(Boolean)));
  const totalCD = items.reduce((acc, i) => acc + (Number(i.ritCD) || 0), 0);
  const totalFuso = items.reduce((acc, i) => acc + (Number(i.ritFuso) || 0), 0);

  const ritParts: string[] = [];
  if (totalCD > 0) ritParts.push(`${totalCD} Rit CD`);
  if (totalFuso > 0) ritParts.push(`${totalFuso} Rit Fuso`);

  const lokasiText =
    lokList.length <= 3
      ? lokList.join(', ')
      : `${lokList.slice(0, 3).join(', ')} (+${lokList.length - 3} lokasi lain, total ${lokList.length} lokasi)`;

  return {
    wilayahText: wilList.length > 0 ? wilList.join(', ') : String(fallbackTicket?.wilayah || '-'),
    lokasiText: lokasiText || '-',
    spekText: spekList.length <= 2 ? spekList.join(', ') : `${spekList[0]} (+${spekList.length - 1} spek lain)`,
    kebutuhanText: ritParts.length > 0 ? ritParts.join(', ') : '-',
  };
}

function buildWaMessageText(params: {
  stage: SulamWaStage;
  nomorTiket: string;
  wilayahText: string;
  lokasiText: string;
  spekText: string;
  kebutuhanText: string;
  pemohonText: string;
  approverText?: string;
  linkUrl: string;
}): string {
  if (params.stage === 'kepala_wilayah') {
    return [
      '*[SULAM] Pengajuan Order Baru — Approval Ka Wil*',
      `No. Tiket : ${params.nomorTiket}`,
      `Wilayah   : ${params.wilayahText}`,
      `Lokasi    : ${params.lokasiText}`,
      `Spek Bibit: ${params.spekText}`,
      `Kebutuhan : ${params.kebutuhanText}`,
      `Pemohon   : ${params.pemohonText}`,
      '',
      'Silakan tinjau & setujui order melalui link berikut (tanpa login, berlaku 1x klik):',
      params.linkUrl,
    ].join('\n');
  }

  if (params.stage === 'ka_bag_planting_pg') {
    return [
      '*[SULAM] Menunggu Approval Ka Bag Planting PG*',
      `No. Tiket : ${params.nomorTiket}`,
      `Wilayah   : ${params.wilayahText}`,
      `Lokasi    : ${params.lokasiText}`,
      `Spek Bibit: ${params.spekText}`,
      `Kebutuhan : ${params.kebutuhanText}`,
      `Pemohon   : ${params.pemohonText}`,
      `Acc Ka Wil: ${params.approverText || '-'}`,
      '',
      'Silakan tinjau & setujui order melalui link berikut (tanpa login, berlaku 1x klik):',
      params.linkUrl,
    ].join('\n');
  }

  return [
    '*[SULAM] Order Disetujui — Mengetahui Manager FE*',
    `No. Tiket : ${params.nomorTiket}`,
    `Wilayah   : ${params.wilayahText}`,
    `Lokasi    : ${params.lokasiText}`,
    `Spek Bibit: ${params.spekText}`,
    `Kebutuhan : ${params.kebutuhanText}`,
    `Pemohon   : ${params.pemohonText}`,
    `Disetujui : ${params.approverText || '-'} (Ka Bag Planting PG)`,
    '',
    'Silakan klik link berikut untuk membuka Approval Order (tanpa login, berlaku 1x klik):',
    params.linkUrl,
  ].join('\n');
}

/**
 * Generate single-click WA link tokens and dispatch Fonnte WhatsApp notifications
 * for the given approval stage. Designed as non-blocking best-effort delivery.
 */
export async function notifySulamApprovalStage({
  ticket,
  stage,
  actorName,
  baseUrl,
}: NotifySulamApprovalParams): Promise<void> {
  try {
    if (!ticket?.id || !ticket?.nomorTiket) return;
    const cleanBaseUrl = (baseUrl || resolveSulamBaseUrl()).replace(/\/+$/, '');
    const allItems = parseSulamTicketItems(ticket);
    const pemohonText = String(ticket.pemohonName || actorName || 'Kasbun Wil');

    if (stage === 'kepala_wilayah') {
      const wilayahList = extractTicketWilayahList(ticket);
      const targets: Array<{ wil: string | null; items: SulamTicketItem[] }> =
        wilayahList.length > 0
          ? wilayahList.map((w) => ({
              wil: w,
              items: allItems.filter((it) => String(it.wilayah || '').trim().toUpperCase() === w),
            }))
          : [{ wil: null, items: allItems }];

      for (const entry of targets) {
        const phoneTarget = resolveTargetPhonesForStage('kepala_wilayah', entry.wil);
        if (!phoneTarget) {
          console.warn(
            `[SulamWA] Nomor WA Ka Wil untuk wilayah ${entry.wil || 'DEFAULT'} belum diatur di .env.`
          );
          continue;
        }

        const token = crypto.randomBytes(24).toString('hex');
        await prisma.sulamWaApprovalToken.create({
          data: {
            token,
            ticketId: Number(ticket.id),
            nomorTiket: String(ticket.nomorTiket),
            targetRole: 'kepala_wilayah',
            targetWilayah: entry.wil,
            targetPhone: phoneTarget,
          },
        });

        const summary = summarizeItemsForWa(
          entry.items.length > 0 ? entry.items : allItems,
          ticket
        );
        const linkUrl = `${cleanBaseUrl}/wa-approval?token=${encodeURIComponent(token)}`;
        const message = buildWaMessageText({
          stage,
          nomorTiket: String(ticket.nomorTiket),
          wilayahText: entry.wil || summary.wilayahText,
          lokasiText: summary.lokasiText,
          spekText: summary.spekText,
          kebutuhanText: summary.kebutuhanText,
          pemohonText,
          linkUrl,
        });

        await sendFonnteWhatsApp({ target: phoneTarget, message });
      }
      return;
    }

    // Stage 2 (ka_bag_planting_pg) or Stage 3 (manajer_fe)
    const phoneTarget = resolveTargetPhonesForStage(stage, null);
    if (!phoneTarget) {
      console.warn(`[SulamWA] Nomor WA ${STAGE_LABEL[stage]} belum diatur di .env.`);
      return;
    }

    const token = crypto.randomBytes(24).toString('hex');
    await prisma.sulamWaApprovalToken.create({
      data: {
        token,
        ticketId: Number(ticket.id),
        nomorTiket: String(ticket.nomorTiket),
        targetRole: stage,
        targetWilayah: null,
        targetPhone: phoneTarget,
      },
    });

    const summary = summarizeItemsForWa(allItems, ticket);
    const linkUrl = `${cleanBaseUrl}/wa-approval?token=${encodeURIComponent(token)}`;
    const approverText =
      stage === 'ka_bag_planting_pg'
        ? String(ticket.kaDivApprovedByName || actorName || 'Ka Wil')
        : String(ticket.kaBagPlantingApprovedByName || actorName || 'Ka Bag Planting PG');

    const message = buildWaMessageText({
      stage,
      nomorTiket: String(ticket.nomorTiket),
      wilayahText: summary.wilayahText,
      lokasiText: summary.lokasiText,
      spekText: summary.spekText,
      kebutuhanText: summary.kebutuhanText,
      pemohonText,
      approverText,
      linkUrl,
    });

    await sendFonnteWhatsApp({ target: phoneTarget, message });
  } catch (err) {
    console.warn('[SulamWA] Non-blocking notification error:', err);
  }
}

/**
 * Look up the active User account dynamically in the database for a WA token's role & wilayah.
 * Returns null if the role account has not yet been created in Manajemen User.
 */
export async function resolveTargetUserForWaToken(
  targetRole: string,
  targetWilayah?: string | null
) {
  const cleanRole = String(targetRole || '').trim().toLowerCase();
  const cleanWil = targetWilayah ? String(targetWilayah).trim().toUpperCase() : '';

  const users = await prisma.user.findMany({
    where: { role: cleanRole },
    orderBy: { id: 'asc' },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      wilayah: true,
      avatar: true,
      allowedMenus: true,
    },
  });

  if (users.length === 0) return null;

  let chosen = users[0];
  if (cleanRole === 'kepala_wilayah' && cleanWil) {
    const exactMatch = users.find(
      (u) => String(u.wilayah || '').trim().toUpperCase() === cleanWil
    );
    const allWilMatch = users.find((u) => {
      const w = String(u.wilayah || '').trim().toUpperCase();
      return !w || w === 'ALL';
    });
    chosen = exactMatch || allWilMatch || users[0];
  }

  return {
    id: chosen.id,
    name: chosen.name,
    email: chosen.email,
    role: chosen.role,
    wilayah: chosen.wilayah || null,
    avatar: chosen.avatar || null,
    allowedMenus: sanitizeAllowedMenus(chosen.allowedMenus),
  };
}

