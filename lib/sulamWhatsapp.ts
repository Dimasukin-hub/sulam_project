import crypto from 'crypto';
import type { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { sanitizeAllowedMenus } from '@/lib/menuAccess';
import {
  extractTicketWilayahList,
  parseSulamTicketItems,
  SulamTicketItem,
} from '@/lib/sulamTicketItems';

export type SulamWaStage = 'kasbun_wil' | 'kepala_wilayah' | 'ka_bag_planting_pg' | 'manajer_fe';

export interface NotifySulamApprovalParams {
  ticket: any;
  stage: SulamWaStage;
  actorName?: string | null;
  baseUrl?: string | null;
}

export interface NotifySulamDecisionParams {
  ticket: any;
  decision: 'TOLAK' | 'REVISI';
  targetStage: SulamWaStage;
  reason?: string | null;
  actorName?: string | null;
  baseUrl?: string | null;
}

const STAGE_LABEL: Record<SulamWaStage, string> = {
  kasbun_wil: 'Kasbun Wil',
  kepala_wilayah: 'Kawil',
  ka_bag_planting_pg: 'Kabag Planting PG',
  manajer_fe: 'Manager FE',
};

function extractUrlOrigin(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  try {
    const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    return new URL(normalized).origin;
  } catch {
    return trimmed;
  }
}

/**
 * Resolve public base origin URL for WA deep links from env (`APP_URL` / `NEXT_PUBLIC_APP_URL`) or request headers.
 * Strips any sub-path (e.g. `/sulam/approval-order`) so `/wa-approval?token=...` never becomes an unknown sub-route.
 */
export function resolveSulamBaseUrl(request?: NextRequest | null): string {
  const envUrl =
    process.env.APP_URL?.trim() ||
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    '';
  if (envUrl) {
    return extractUrlOrigin(envUrl);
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

export function getWibTimeGreeting(date = new Date()): string {
  const wibHour = (date.getUTCHours() + 7) % 24;
  if (wibHour >= 4 && wibHour < 11) return 'Selamat Pagi';
  if (wibHour >= 11 && wibHour < 15) return 'Selamat Siang';
  if (wibHour >= 15 && wibHour < 18) return 'Selamat Sore';
  return 'Selamat Malam';
}

export function formatKawilRecipientLabel(wilayah?: string | null): string {
  const clean = String(wilayah || '').trim().toUpperCase();
  const match = clean.match(/AW0?(\d+)/i);
  if (match) {
    return `Kawil ${parseInt(match[1], 10)}`;
  }
  return 'Kawil';
}

export function formatKasbunRecipientLabel(
  wilayah?: string | null,
  recipientName?: string | null
): string {
  const clean = String(wilayah || '').trim().toUpperCase();
  const match = clean.match(/AW0?(\d+)/i);
  const base = match ? `Kasbun Wil ${parseInt(match[1], 10)}` : 'Kasbun Wil';
  const cleanName = String(recipientName || '').trim();
  return cleanName ? `${base} (${cleanName})` : base;
}

export function formatIndonesianList(parts: string[]): string {
  const cleaned = parts.map((p) => String(p || '').trim()).filter(Boolean);
  if (cleaned.length === 0) return '';
  if (cleaned.length === 1) return cleaned[0];
  if (cleaned.length === 2) return `${cleaned[0]} dan ${cleaned[1]}`;
  return `${cleaned.slice(0, -1).join(', ')}, dan ${cleaned[cleaned.length - 1]}`;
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
  if (stage === 'kasbun_wil') {
    return parseNamedFonnteTargets(
      targetWilayah
        ? process.env[`FONNTE_KASBUN_${String(targetWilayah).trim().toUpperCase()}_TARGET`] ||
            process.env.FONNTE_KASBUN_TARGET
        : process.env.FONNTE_KASBUN_TARGET
    );
  }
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
    return normalizeFonnteTargets(
      process.env.FONNTE_KABAG_PLANTING_TARGET ||
        process.env.FONNTE_KABAG_PLANTING_PG_TARGET ||
        process.env.FONNTE_KA_BAG_PLANTING_TARGET
    );
  }
  return normalizeFonnteTargets(process.env.FONNTE_MANAGER_FE_TARGET);
}

/**
 * Parse env entries supporting both plain numbers and `Nama:NomorWA` pairs separated by commas/semicolons/newlines.
 * When `preferredNames` are provided, returns only numbers whose name matches one of them (case-insensitive),
 * falling back to unlabeled plain numbers if no named match exists.
 */
export function parseNamedFonnteTargets(
  raw?: string | null,
  preferredNames?: Array<string | null | undefined>
): string {
  if (!raw) return '';
  const entries = String(raw)
    .split(/[,;\n]+/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const colonIdx = part.lastIndexOf(':');
      const pipeIdx = part.lastIndexOf('|');
      const sepIdx = Math.max(colonIdx, pipeIdx);
      if (sepIdx > 0) {
        const left = part.slice(0, sepIdx).trim();
        const right = part.slice(sepIdx + 1).trim();
        const num = normalizeFonnteTargets(right);
        if (left && num) {
          return { name: left, number: num };
        }
      }
      const num = normalizeFonnteTargets(part);
      return num ? { name: null as string | null, number: num } : null;
    })
    .filter((entry): entry is { name: string | null; number: string } => Boolean(entry));

  if (entries.length === 0) return '';

  const normalizeName = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();
  const cleanPreferred = (preferredNames || [])
    .filter((n): n is string => Boolean(n && n.trim()))
    .map(normalizeName);

  if (cleanPreferred.length > 0) {
    const preferredSet = new Set(cleanPreferred);
    const matched = entries.filter((e) => e.name && preferredSet.has(normalizeName(e.name)));
    if (matched.length > 0) {
      return Array.from(new Set(matched.map((m) => m.number))).join(',');
    }
    const unnamed = entries.filter((e) => !e.name).map((e) => e.number);
    return Array.from(new Set(unnamed)).join(',');
  }

  return Array.from(new Set(entries.map((e) => e.number))).join(',');
}

async function resolveKasbunTargetForTicket(
  ticket: any,
  wilayah?: string | null
): Promise<{ phoneTarget: string; recipientName: string }> {
  const cleanWil = wilayah ? String(wilayah).trim().toUpperCase() : '';
  const rawPemohonName = String(ticket?.pemohonName || '').trim();
  const norm = (v?: string | null) => String(v || '').trim().replace(/\s+/g, ' ').toLowerCase();

  const candidateUsers = await prisma.user.findMany({
    where: {
      OR: [
        { role: 'kasbun_wil' },
        ...(rawPemohonName ? [{ name: { equals: rawPemohonName, mode: 'insensitive' as const } }] : []),
      ],
    },
    select: { id: true, name: true, email: true, role: true, wilayah: true },
  });

  const matchedUser =
    candidateUsers.find(
      (u) =>
        u.role === 'kasbun_wil' &&
        (!cleanWil || String(u.wilayah || '').trim().toUpperCase() === cleanWil) &&
        Boolean(rawPemohonName) &&
        (norm(u.name) === norm(rawPemohonName) || norm(u.email) === norm(rawPemohonName))
    ) ||
    candidateUsers.find(
      (u) =>
        Boolean(rawPemohonName) &&
        (norm(u.name) === norm(rawPemohonName) || norm(u.email) === norm(rawPemohonName))
    ) ||
    candidateUsers.find(
      (u) =>
        u.role === 'kasbun_wil' &&
        (!cleanWil || String(u.wilayah || '').trim().toUpperCase() === cleanWil)
    );

  const canonicalName = matchedUser?.name || rawPemohonName || 'Kasbun Wil';
  const envVal =
    (cleanWil ? process.env[`FONNTE_KASBUN_${cleanWil}_TARGET`] : undefined) ||
    process.env.FONNTE_KASBUN_TARGET;

  const phoneTarget = parseNamedFonnteTargets(envVal, [
    matchedUser?.name,
    rawPemohonName,
    matchedUser?.email,
  ]);

  return {
    phoneTarget,
    recipientName: canonicalName,
  };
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
      console.warn(`[SulamWA] Fonnte send failed target=${params.target}:`, reason);
      return { ok: false, error: String(reason) };
    }

    console.info(`[SulamWA] Fonnte sent ok target=${params.target}:`, json?.detail || text);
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

  const lokasiText = lokList.join(', ');

  return {
    wilayahText: wilList.length > 0 ? wilList.join(', ') : String(fallbackTicket?.wilayah || '-'),
    lokasiText: lokasiText || '-',
    spekText: spekList.length > 0 ? spekList.join(', ') : String(fallbackTicket?.kelasBibit || '-'),
    kebutuhanText: ritParts.length > 0 ? ritParts.join(', ') : '-',
  };
}

function buildWaMessageText(params: {
  stage: SulamWaStage;
  wilayahText: string;
  lokasiText: string;
  spekText: string;
  kebutuhanText: string;
  linkUrl: string;
  greeting?: string;
}): string {
  const greeting = params.greeting || getWibTimeGreeting();

  if (params.stage === 'kepala_wilayah') {
    const kawilName = formatKawilRecipientLabel(params.wilayahText);
    return [
      'SULAM Pengajuan Order Baru - Approval Kawil',
      `${greeting} ${kawilName}`,
      `Berikut link order sulam tanaman untuk Lokasi ${params.lokasiText}, Wilayah ${params.wilayahText}, dengan Jenis Bibit ${params.spekText}, yang berjumlah ${params.kebutuhanText}. Mohon approval segera. Terima Kasih`,
      '',
      'Silakan tinjau & setujui order melalui link berikut:',
      params.linkUrl,
    ].join('\n');
  }

  if (params.stage === 'ka_bag_planting_pg') {
    return [
      'SULAM Menunggu Approval - Kabag Planting PG',
      `${greeting} Kabag Planting PG`,
      `Berikut link order sulam tanaman untuk Lokasi ${params.lokasiText}, Wilayah ${params.wilayahText}, dengan Jenis Bibit ${params.spekText}, yang berjumlah ${params.kebutuhanText}. Mohon approval segera. Terima Kasih`,
      '',
      'Silakan tinjau & setujui order melalui link berikut:',
      params.linkUrl,
    ].join('\n');
  }

  return [
    'SULAM Order Disetujui - Mengetahui Manager FE',
    `${greeting} Manager FE`,
    `Berikut link order sulam tanaman untuk Lokasi ${params.lokasiText}, Wilayah ${params.wilayahText}, dengan Jenis Bibit ${params.spekText}, yang berjumlah ${params.kebutuhanText}. Mohon segera ditinjau. Terima Kasih`,
    '',
    'Silakan tinjau & ketahui order melalui link berikut:',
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
  baseUrl,
}: NotifySulamApprovalParams): Promise<void> {
  try {
    if (!ticket?.id || !ticket?.nomorTiket) return;
    const cleanBaseUrl = extractUrlOrigin(baseUrl || resolveSulamBaseUrl());
    const allItems = parseSulamTicketItems(ticket);
    const greeting = getWibTimeGreeting(new Date());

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
            `[SulamWA] Nomor WA Kawil untuk wilayah ${entry.wil || 'DEFAULT'} belum diatur di .env.`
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

        const summary = summarizeDecisionItemsForWa(
          entry.items.length > 0 ? entry.items : allItems,
          ticket
        );
        const linkUrl = `${cleanBaseUrl}/sulam/approval-order?wa_token=${encodeURIComponent(token)}`;
        const message = buildWaMessageText({
          stage,
          wilayahText: entry.wil || summary.wilayahText,
          lokasiText: summary.lokasiText,
          spekText: summary.spekText,
          kebutuhanText: summary.kebutuhanText,
          linkUrl,
          greeting,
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

    const summary = summarizeDecisionItemsForWa(allItems, ticket);
    const linkUrl = `${cleanBaseUrl}/sulam/approval-order?wa_token=${encodeURIComponent(token)}`;

    const message = buildWaMessageText({
      stage,
      wilayahText: summary.wilayahText,
      lokasiText: summary.lokasiText,
      spekText: summary.spekText,
      kebutuhanText: summary.kebutuhanText,
      linkUrl,
      greeting,
    });

    await sendFonnteWhatsApp({ target: phoneTarget, message });
  } catch (err) {
    console.warn('[SulamWA] Non-blocking notification error:', err);
  }
}

export function summarizeDecisionItemsForWa(items: SulamTicketItem[], fallbackTicket: any) {
  if (!items || items.length === 0) {
    const ritParts: string[] = [];
    if (Number(fallbackTicket?.ritCD) > 0) ritParts.push(`${fallbackTicket.ritCD} Rit CD`);
    if (Number(fallbackTicket?.ritFuso) > 0) ritParts.push(`${fallbackTicket.ritFuso} Rit Fuso`);
    return {
      wilayahText: String(fallbackTicket?.wilayah || '-'),
      lokasiText: String(fallbackTicket?.lokasi || '-'),
      spekText: String(fallbackTicket?.kelasBibit || '-'),
      kebutuhanText: ritParts.length > 0 ? formatIndonesianList(ritParts) : '-',
    };
  }

  const wilList = Array.from(
    new Set(items.map((i) => String(i.wilayah || '').trim().toUpperCase()).filter(Boolean))
  );
  const lokList = items.map((i) => String(i.lokasi || '').trim()).filter(Boolean);
  const spekList = items.map((i) => String(i.kelasBibit || '').trim()).filter(Boolean);

  const hasAnyFuso = items.some((i) => Number(i.ritFuso) > 0);
  const hasAnyCd = items.some((i) => Number(i.ritCD) > 0);

  let kebutuhanText = '-';
  if (!hasAnyFuso) {
    const cdCounts = items.map((i) => String(Number(i.ritCD) || 0));
    kebutuhanText = `${formatIndonesianList(cdCounts)} Rit CD`;
  } else if (!hasAnyCd) {
    const fusoCounts = items.map((i) => String(Number(i.ritFuso) || 0));
    kebutuhanText = `${formatIndonesianList(fusoCounts)} Rit Fuso`;
  } else {
    const itemRits = items.map((i) => {
      const cd = Number(i.ritCD) || 0;
      const fuso = Number(i.ritFuso) || 0;
      if (cd > 0 && fuso > 0) return `${cd} Rit CD & ${fuso} Rit Fuso`;
      if (fuso > 0) return `${fuso} Rit Fuso`;
      return `${cd} Rit CD`;
    });
    kebutuhanText = formatIndonesianList(itemRits);
  }

  return {
    wilayahText: wilList.length > 0 ? formatIndonesianList(wilList) : String(fallbackTicket?.wilayah || '-'),
    lokasiText: lokList.length > 0 ? formatIndonesianList(lokList) : String(fallbackTicket?.lokasi || '-'),
    spekText: spekList.length > 0 ? formatIndonesianList(spekList) : String(fallbackTicket?.kelasBibit || '-'),
    kebutuhanText,
  };
}

export function buildWaDecisionMessageText(params: {
  targetStage: SulamWaStage;
  decision: 'TOLAK' | 'REVISI';
  recipientName?: string | null;
  nomorTiket?: string;
  wilayahText: string;
  lokasiText: string;
  spekText: string;
  kebutuhanText: string;
  reason: string;
  actorName?: string;
  linkUrl: string;
  greeting?: string;
}): string {
  const greeting = params.greeting || getWibTimeGreeting();
  const isRevisi = params.decision === 'REVISI';
  const roleHeading = STAGE_LABEL[params.targetStage] || 'Approver';
  const headerTitle = isRevisi
    ? `SULAM Revisi Order - ${roleHeading}`
    : `SULAM Order Ditolak - ${roleHeading}`;

  let recipientLabel = roleHeading;
  if (params.targetStage === 'kepala_wilayah') {
    recipientLabel = formatKawilRecipientLabel(params.wilayahText);
  } else if (params.targetStage === 'kasbun_wil') {
    recipientLabel = formatKasbunRecipientLabel(params.wilayahText, params.recipientName);
  }

  const bodySentence = isRevisi
    ? `Berikut link order sulam tanaman yang mohon direvisi untuk Lokasi ${params.lokasiText} pada Wilayah ${params.wilayahText}, dengan Jenis Bibit ${params.spekText}, yang berjumlah ${params.kebutuhanText}. Mohon segera ditindaklanjuti. Terima Kasih`
    : `Berikut link order sulam tanaman yang ditolak untuk Lokasi ${params.lokasiText} pada Wilayah ${params.wilayahText}, dengan Jenis Bibit ${params.spekText}, yang berjumlah ${params.kebutuhanText}. Mohon menjadi perhatian. Terima Kasih`;
  const reasonLine = isRevisi
    ? `Catatan Revisi: ${params.reason}`
    : `Alasan Tolak: ${params.reason}`;

  return [
    headerTitle,
    `${greeting} ${recipientLabel}`,
    bodySentence,
    reasonLine,
    '',
    'Silakan tinjau order melalui link berikut:',
    params.linkUrl,
  ].join('\n');
}

/**
 * Generate WA link tokens and dispatch Fonnte WhatsApp notifications when an order
 * is rejected (TOLAK) or returned for revision (REVISI), notifying the previous stage.
 */
export async function notifySulamDecision({
  ticket,
  decision,
  targetStage,
  reason,
  actorName,
  baseUrl,
}: NotifySulamDecisionParams): Promise<void> {
  try {
    if (!ticket?.id || !ticket?.nomorTiket) return;
    const cleanBaseUrl = extractUrlOrigin(baseUrl || resolveSulamBaseUrl());
    const allItems = parseSulamTicketItems(ticket);
    const greeting = getWibTimeGreeting(new Date());
    const cleanReason =
      String(reason || '').trim() ||
      (decision === 'REVISI' ? 'Diminta revisi oleh approver' : 'Ditolak saat proses approval');
    const cleanActor = String(actorName || '').trim() || 'Approver';
    const routePath = targetStage === 'kasbun_wil' ? '/sulam/form-order' : '/sulam/approval-order';

    if (targetStage === 'kepala_wilayah' || targetStage === 'kasbun_wil') {
      const wilayahList = extractTicketWilayahList(ticket);
      const targets: Array<{ wil: string | null; items: SulamTicketItem[] }> =
        wilayahList.length > 0
          ? wilayahList.map((w) => ({
              wil: w,
              items: allItems.filter((it) => String(it.wilayah || '').trim().toUpperCase() === w),
            }))
          : [{ wil: null, items: allItems }];

      for (const entry of targets) {
        let phoneTarget = '';
        let recipientName: string | null = null;

        if (targetStage === 'kasbun_wil') {
          const resolved = await resolveKasbunTargetForTicket(ticket, entry.wil);
          phoneTarget = resolved.phoneTarget;
          recipientName = resolved.recipientName;
          if (!phoneTarget) {
            console.warn(
              `[SulamWA] Nomor WA Kasbun "${recipientName}" untuk wilayah ${entry.wil || 'DEFAULT'} belum ditemukan di .env FONNTE_KASBUN_${entry.wil || 'DEFAULT'}_TARGET.`
            );
            continue;
          }
        } else {
          phoneTarget = resolveTargetPhonesForStage('kepala_wilayah', entry.wil);
          if (!phoneTarget) {
            console.warn(
              `[SulamWA] Nomor WA Kawil untuk wilayah ${entry.wil || 'DEFAULT'} belum diatur di .env.`
            );
            continue;
          }
        }

        const token = crypto.randomBytes(24).toString('hex');
        await prisma.sulamWaApprovalToken.create({
          data: {
            token,
            ticketId: Number(ticket.id),
            nomorTiket: String(ticket.nomorTiket),
            targetRole: targetStage,
            targetWilayah: entry.wil,
            targetPhone: phoneTarget,
          },
        });

        const summary = summarizeDecisionItemsForWa(
          entry.items.length > 0 ? entry.items : allItems,
          ticket
        );
        const linkUrl = `${cleanBaseUrl}${routePath}?wa_token=${encodeURIComponent(token)}`;
        const message = buildWaDecisionMessageText({
          targetStage,
          decision,
          recipientName,
          nomorTiket: String(ticket.nomorTiket),
          wilayahText: entry.wil || summary.wilayahText,
          lokasiText: summary.lokasiText,
          spekText: summary.spekText,
          kebutuhanText: summary.kebutuhanText,
          reason: cleanReason,
          actorName: cleanActor,
          linkUrl,
          greeting,
        });

        await sendFonnteWhatsApp({ target: phoneTarget, message });
      }
      return;
    }

    const phoneTarget = resolveTargetPhonesForStage(targetStage, null);
    if (!phoneTarget) {
      console.warn(`[SulamWA] Nomor WA ${STAGE_LABEL[targetStage]} belum diatur di .env.`);
      return;
    }

    const token = crypto.randomBytes(24).toString('hex');
    await prisma.sulamWaApprovalToken.create({
      data: {
        token,
        ticketId: Number(ticket.id),
        nomorTiket: String(ticket.nomorTiket),
        targetRole: targetStage,
        targetWilayah: null,
        targetPhone: phoneTarget,
      },
    });

    const summary = summarizeDecisionItemsForWa(allItems, ticket);
    const linkUrl = `${cleanBaseUrl}${routePath}?wa_token=${encodeURIComponent(token)}`;
    const message = buildWaDecisionMessageText({
      targetStage,
      decision,
      nomorTiket: String(ticket.nomorTiket),
      wilayahText: summary.wilayahText,
      lokasiText: summary.lokasiText,
      spekText: summary.spekText,
      kebutuhanText: summary.kebutuhanText,
      reason: cleanReason,
      actorName: cleanActor,
      linkUrl,
      greeting,
    });

    await sendFonnteWhatsApp({ target: phoneTarget, message });
  } catch (err) {
    console.warn('[SulamWA] Non-blocking decision notification error:', err);
  }
}

/**
 * Look up the active User account dynamically in the database for a WA token's role, wilayah, and optional preferred user name.
 * Returns null if the role account has not yet been created in Manajemen User.
 */
export async function resolveTargetUserForWaToken(
  targetRole: string,
  targetWilayah?: string | null,
  preferredUserName?: string | null
) {
  const cleanRole = String(targetRole || '').trim().toLowerCase();
  const cleanWil = targetWilayah ? String(targetWilayah).trim().toUpperCase() : '';
  const cleanPreferred = preferredUserName
    ? String(preferredUserName).trim().replace(/\s+/g, ' ').toLowerCase()
    : '';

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
  if (cleanRole === 'kasbun_wil') {
    const wilFiltered = cleanWil
      ? users.filter((u) => {
          const w = String(u.wilayah || '').trim().toUpperCase();
          return w === cleanWil || !w || w === 'ALL';
        })
      : users;
    const pool = wilFiltered.length > 0 ? wilFiltered : users;

    if (cleanPreferred) {
      const norm = (s?: string | null) => String(s || '').trim().replace(/\s+/g, ' ').toLowerCase();
      chosen =
        pool.find((u) => norm(u.name) === cleanPreferred || norm(u.email) === cleanPreferred) ||
        users.find((u) => norm(u.name) === cleanPreferred || norm(u.email) === cleanPreferred) ||
        pool[0];
    } else {
      chosen =
        pool.find((u) => String(u.wilayah || '').trim().toUpperCase() === cleanWil) ||
        pool[0];
    }
  } else if (cleanRole === 'kepala_wilayah' && cleanWil) {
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

