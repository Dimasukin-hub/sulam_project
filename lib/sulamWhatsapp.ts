import crypto from 'crypto';
import type { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { sanitizeAllowedMenus } from '@/lib/menuAccess';
import {
  extractTicketWilayahList,
  parseSulamTicketItems,
  SulamTicketItem,
} from '@/lib/sulamTicketItems';
import { extractElWilayahList, parseElLocations } from '@/lib/sulamExceptionHelper';

export type SulamWaStage = 'kepala_wilayah' | 'ka_bag_planting_pg' | 'manajer_fm';

export interface NotifySulamApprovalParams {
  ticket: any;
  stage: SulamWaStage;
  actorName?: string | null;
  baseUrl?: string | null;
  isRevert?: boolean;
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
  kepala_wilayah: 'Kawil',
  ka_bag_planting_pg: 'Kabag Planting PG',
  manajer_fm: 'Manager FM',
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
  return normalizeFonnteTargets(
    process.env.FONNTE_MANAGER_FM_TARGET || process.env.FONNTE_MANAGER_FE_TARGET
  );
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
  isRevert?: boolean;
}): string {
  const greeting = params.greeting || getWibTimeGreeting();

  if (params.isRevert) {
    if (params.stage === 'kepala_wilayah') {
      const kawilName = formatKawilRecipientLabel(params.wilayahText);
      return [
        'SULAM Pembatalan Approval - Approval Kawil',
        `${greeting} ${kawilName}`,
        `Berikut link order sulam tanaman yang dibatalkan approvalnya untuk Lokasi ${params.lokasiText} pada Wilayah ${params.wilayahText}, dengan Jenis Bibit ${params.spekText}, yang berjumlah ${params.kebutuhanText}. Mohon tinjau & approval ulang segera. Terima Kasih`,
        '',
        'Silakan tinjau & setujui ulang order melalui link berikut:',
        params.linkUrl,
      ].join('\n');
    }

    if (params.stage === 'ka_bag_planting_pg') {
      return [
        'SULAM Pembatalan Approval - Approval Kabag Planting PG',
        `${greeting} Kabag Planting PG`,
        `Berikut link order sulam tanaman yang dibatalkan approvalnya untuk Lokasi ${params.lokasiText} pada Wilayah ${params.wilayahText}, dengan Jenis Bibit ${params.spekText}, yang berjumlah ${params.kebutuhanText}. Mohon tinjau & approval ulang segera. Terima Kasih`,
        '',
        'Silakan tinjau & setujui ulang order melalui link berikut:',
        params.linkUrl,
      ].join('\n');
    }

    return [
      'SULAM Pembatalan Approval - Mengetahui Manager FM',
      `${greeting} Manager FM`,
      `Berikut link order sulam tanaman yang dibatalkan status mengetahuinya untuk Lokasi ${params.lokasiText} pada Wilayah ${params.wilayahText}, dengan Jenis Bibit ${params.spekText}, yang berjumlah ${params.kebutuhanText}. Mohon segera ditinjau ulang. Terima Kasih`,
      '',
      'Silakan tinjau & ketahui ulang order melalui link berikut:',
      params.linkUrl,
    ].join('\n');
  }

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
    'SULAM Order Disetujui - Mengetahui Manager FM',
    `${greeting} Manager FM`,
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
  isRevert = false,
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
          isRevert,
        });

        await sendFonnteWhatsApp({ target: phoneTarget, message });
      }
      return;
    }

    // Stage 2 (ka_bag_planting_pg) or Stage 3 (manajer_fm)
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
      isRevert,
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
    const routePath = '/sulam/approval-order';

    if (targetStage === 'kepala_wilayah') {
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
  const rawCleanRole = String(targetRole || '').trim().toLowerCase();
  const cleanRole = rawCleanRole === 'manajer_fe' ? 'manajer_fm' : rawCleanRole;
  const cleanWil = targetWilayah ? String(targetWilayah).trim().toUpperCase() : '';
  const cleanPreferred = preferredUserName
    ? String(preferredUserName).trim().replace(/\s+/g, ' ').toLowerCase()
    : '';

  let users = await prisma.user.findMany({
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

  if (users.length === 0 && cleanRole === 'manajer_fm') {
    users = await prisma.user.findMany({
      where: { role: 'manajer_fe' },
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
  }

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

function buildElWaMessageText(params: {
  stage: SulamWaStage;
  wilayahText: string;
  lokasiText: string;
  nomorEl: string;
  alasanText: string;
  quantityText: string;
  linkUrl: string;
  greeting?: string;
  isRevert?: boolean;
}): string {
  const greeting = params.greeting || getWibTimeGreeting();

  if (params.isRevert) {
    if (params.stage === 'kepala_wilayah') {
      const kawilName = formatKawilRecipientLabel(params.wilayahText);
      return [
        'SULAM Pembatalan Approval EL - Approval Kawil',
        `${greeting} ${kawilName}`,
        `Berikut link Form Exception Letter (EL) ${params.nomorEl} yang dibatalkan approvalnya untuk Lokasi ${params.lokasiText} pada Wilayah ${params.wilayahText}. Mohon tinjau & approval ulang segera. Terima Kasih`,
        '',
        'Silakan tinjau & setujui ulang Form EL melalui link berikut:',
        params.linkUrl,
      ].join('\n');
    }
    if (params.stage === 'ka_bag_planting_pg') {
      return [
        'SULAM Pembatalan Approval EL - Approval Kabag Planting PG',
        `${greeting} Kabag Planting PG`,
        `Berikut link Form Exception Letter (EL) ${params.nomorEl} yang dibatalkan approvalnya untuk Lokasi ${params.lokasiText} pada Wilayah ${params.wilayahText}. Mohon tinjau & approval ulang segera. Terima Kasih`,
        '',
        'Silakan tinjau & setujui ulang Form EL melalui link berikut:',
        params.linkUrl,
      ].join('\n');
    }
    return [
      'SULAM Pembatalan Approval EL - Approval Manager FM',
      `${greeting} Manager FM`,
      `Berikut link Form Exception Letter (EL) ${params.nomorEl} yang dibatalkan approvalnya untuk Lokasi ${params.lokasiText} pada Wilayah ${params.wilayahText}. Mohon tinjau & approval ulang segera. Terima Kasih`,
      '',
      'Silakan tinjau & setujui ulang Form EL melalui link berikut:',
      params.linkUrl,
    ].join('\n');
  }

  if (params.stage === 'kepala_wilayah') {
    const kawilName = formatKawilRecipientLabel(params.wilayahText);
    return [
      'SULAM Pengajuan Exception Letter (EL) - Approval Kawil',
      `${greeting} ${kawilName}`,
      `Berikut link Form Exception Letter (EL) ${params.nomorEl} untuk Lokasi ${params.lokasiText}, Wilayah ${params.wilayahText}. Mohon approval segera. Terima Kasih`,
      `Kebutuhan: ${params.quantityText}`,
      '',
      'Silakan tinjau & setujui Form EL melalui link berikut:',
      params.linkUrl,
    ].join('\n');
  }

  if (params.stage === 'ka_bag_planting_pg') {
    return [
      'SULAM Exception Letter (EL) Menunggu Konfirmasi - Kabag Planting PG',
      `${greeting} Kabag Planting PG`,
      `Berikut link Form Exception Letter (EL) ${params.nomorEl} untuk Lokasi ${params.lokasiText}, Wilayah ${params.wilayahText}. Mohon konfirmasi & approval segera. Terima Kasih`,
      `Kebutuhan: ${params.quantityText}`,
      '',
      'Silakan tinjau & setujui Form EL melalui link berikut:',
      params.linkUrl,
    ].join('\n');
  }

  return [
    'SULAM Exception Letter (EL) Menunggu Persetujuan - Manager FM',
    `${greeting} Manager FM`,
    `Berikut link Form Exception Letter (EL) ${params.nomorEl} untuk Lokasi ${params.lokasiText}, Wilayah ${params.wilayahText}. Mohon persetujuan & approval segera. Terima Kasih`,
    `Kebutuhan: ${params.quantityText}`,
    '',
    'Silakan tinjau & setujui Form EL melalui link berikut:',
    params.linkUrl,
  ].join('\n');
}

/**
 * Send WhatsApp approval notification for Form Exception Letter (EL).
 * Strictly supports `kepala_wilayah`, `ka_bag_planting_pg`, and `manajer_fm` (never notifies `senior_manager`).
 */
export async function notifySulamElStage(params: {
  elDoc: any;
  stage: SulamWaStage;
  baseUrl?: string | null;
  isRevert?: boolean;
}): Promise<void> {
  try {
    const { elDoc, stage, baseUrl, isRevert = false } = params;
    if (!elDoc?.id || !elDoc?.nomorEl) return;
    const cleanBaseUrl = extractUrlOrigin(baseUrl || resolveSulamBaseUrl());
    const greeting = getWibTimeGreeting(new Date());
    const locList = parseElLocations(elDoc.lokasi);
    const wilayahList = extractElWilayahList(elDoc);
    const lokasiText = locList.length > 0 ? formatIndonesianList(locList) : String(elDoc.lokasi || '-');
    const wilayahText =
      wilayahList.length > 0 ? formatIndonesianList(wilayahList) : String(elDoc.wilayah || '-');
    const quantitySummary =
      String(elDoc.quantityText || '')
        .replace(/\s*\n+\s*/g, '; ')
        .trim() || '-';
    const alasanSummary =
      String(elDoc.alasanDigunakan || '')
        .replace(/\s*\n+\s*/g, ' ')
        .trim() || '-';

    if (stage === 'kepala_wilayah') {
      const targetWilList = wilayahList.length > 0 ? wilayahList : [null];
      for (const wil of targetWilList) {
        const phoneTarget = resolveTargetPhonesForStage('kepala_wilayah', wil);
        if (!phoneTarget) {
          console.warn(
            `[SulamWA] Nomor WA Kawil untuk wilayah ${wil || 'DEFAULT'} belum diatur di .env.`
          );
          continue;
        }
        const token = crypto.randomBytes(24).toString('hex');
        await prisma.sulamWaApprovalToken.create({
          data: {
            token,
            docType: 'EL',
            ticketId: Number(elDoc.id),
            nomorTiket: String(elDoc.nomorEl),
            targetRole: 'kepala_wilayah',
            targetWilayah: wil,
            targetPhone: phoneTarget,
          },
        });
        const linkUrl = `${cleanBaseUrl}/sulam/approval-order?wa_token=${encodeURIComponent(token)}`;
        const message = buildElWaMessageText({
          stage,
          wilayahText: wil || wilayahText,
          lokasiText,
          nomorEl: String(elDoc.nomorEl),
          alasanText: alasanSummary,
          quantityText: quantitySummary,
          linkUrl,
          greeting,
          isRevert,
        });
        await sendFonnteWhatsApp({ target: phoneTarget, message });
      }
      return;
    }

    const phoneTarget = resolveTargetPhonesForStage(stage, null);
    if (!phoneTarget) {
      console.warn(`[SulamWA] Nomor WA ${STAGE_LABEL[stage]} belum diatur di .env.`);
      return;
    }
    const token = crypto.randomBytes(24).toString('hex');
    await prisma.sulamWaApprovalToken.create({
      data: {
        token,
        docType: 'EL',
        ticketId: Number(elDoc.id),
        nomorTiket: String(elDoc.nomorEl),
        targetRole: stage,
        targetWilayah: null,
        targetPhone: phoneTarget,
      },
    });
    const linkUrl = `${cleanBaseUrl}/sulam/approval-order?wa_token=${encodeURIComponent(token)}`;
    const message = buildElWaMessageText({
      stage,
      wilayahText,
      lokasiText,
      nomorEl: String(elDoc.nomorEl),
      alasanText: alasanSummary,
      quantityText: quantitySummary,
      linkUrl,
      greeting,
      isRevert,
    });
    await sendFonnteWhatsApp({ target: phoneTarget, message });
  } catch (err) {
    console.warn('[SulamWA] Non-blocking EL notification error:', err);
  }
}

/**
 * Send WhatsApp rejection/revision notification for Form Exception Letter (EL).
 */
export async function notifySulamElDecision(params: {
  elDoc: any;
  decision: 'TOLAK' | 'REVISI';
  targetStage: SulamWaStage;
  reason?: string | null;
  baseUrl?: string | null;
}): Promise<void> {
  try {
    const { elDoc, decision, targetStage, reason, baseUrl } = params;
    if (!elDoc?.id || !elDoc?.nomorEl) return;
    const cleanBaseUrl = extractUrlOrigin(baseUrl || resolveSulamBaseUrl());
    const greeting = getWibTimeGreeting(new Date());
    const cleanReason =
      String(reason || '').trim() ||
      (decision === 'REVISI' ? 'Diminta revisi oleh approver' : 'Ditolak saat proses approval');
    const locList = parseElLocations(elDoc.lokasi);
    const wilayahList = extractElWilayahList(elDoc);
    const lokasiText = locList.length > 0 ? formatIndonesianList(locList) : String(elDoc.lokasi || '-');
    const wilayahText =
      wilayahList.length > 0 ? formatIndonesianList(wilayahList) : String(elDoc.wilayah || '-');

    const dispatchForTarget = async (wil: string | null) => {
      const phoneTarget = resolveTargetPhonesForStage(targetStage, wil);
      if (!phoneTarget) return;
      const token = crypto.randomBytes(24).toString('hex');
      await prisma.sulamWaApprovalToken.create({
        data: {
          token,
          docType: 'EL',
          ticketId: Number(elDoc.id),
          nomorTiket: String(elDoc.nomorEl),
          targetRole: targetStage,
          targetWilayah: wil,
          targetPhone: phoneTarget,
        },
      });
      const linkUrl = `${cleanBaseUrl}/sulam/approval-order?wa_token=${encodeURIComponent(token)}`;
      const isRevisi = decision === 'REVISI';
      const roleHeading = STAGE_LABEL[targetStage] || 'Approver';
      const recipientLabel =
        targetStage === 'kepala_wilayah' ? formatKawilRecipientLabel(wil || wilayahText) : roleHeading;
      const lines = [
        isRevisi ? `SULAM Revisi Form EL - ${roleHeading}` : `SULAM Form EL Ditolak - ${roleHeading}`,
        `${greeting} ${recipientLabel}`,
        isRevisi
          ? `Berikut link Form Exception Letter (EL) ${elDoc.nomorEl} yang mohon direvisi untuk Lokasi ${lokasiText} pada Wilayah ${wil || wilayahText}. Mohon segera ditindaklanjuti. Terima Kasih`
          : `Berikut link Form Exception Letter (EL) ${elDoc.nomorEl} yang ditolak untuk Lokasi ${lokasiText} pada Wilayah ${wil || wilayahText}. Mohon menjadi perhatian. Terima Kasih`,
        isRevisi ? `Catatan Revisi: ${cleanReason}` : `Alasan Tolak: ${cleanReason}`,
        '',
        'Silakan tinjau Form EL melalui link berikut:',
        linkUrl,
      ].join('\n');
      await sendFonnteWhatsApp({ target: phoneTarget, message: lines });
    };

    if (targetStage === 'kepala_wilayah') {
      const targetWilList = wilayahList.length > 0 ? wilayahList : [null];
      for (const w of targetWilList) {
        await dispatchForTarget(w);
      }
    } else {
      await dispatchForTarget(null);
    }
  } catch (err) {
    console.warn('[SulamWA] Non-blocking EL decision notification error:', err);
  }
}

