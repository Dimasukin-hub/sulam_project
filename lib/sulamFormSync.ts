import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { extractSessionUser } from '@/lib/sulamRoleHelper';
import {
  canEditMenu,
  getEffectivePortalPermissions,
  hasCustomMenuOverride,
  sanitizeAllowedMenus,
} from '@/lib/menuAccess';
import {
  computeMonthsFromTodayWib,
  normalizeSpekBibitLabel,
  resolveMaxForcingDate,
} from '@/lib/sulamClassOptions';
import { syncAllSulamData } from '@/lib/sulamMasterSync';

export { syncAllSulamData, syncAllSulamData as syncListSulamTable };

export type SulamFormMenuId =
  | 'monitor_sulam'
  | 'approval_order'
  | 'master_data'
  | 'form_order_sulam'
  | 'form_drop_sulam'
  | 'form_realisasi_sulam';
export type SulamFormAction = 'create' | 'edit' | 'delete';

export interface ResolvedSulamActor {
  id?: number;
  displayName: string;
  email: string;
  role: string;
  wilayah: string | null;
  allowedMenus: ReturnType<typeof sanitizeAllowedMenus>;
}

/**
 * Resolve the authenticated user from ggf_session cookie and refresh name/role/wilayah/permissions from DB.
 */
export async function resolveSulamSessionActor(request: NextRequest): Promise<ResolvedSulamActor | null> {
  const rawSession = extractSessionUser(request);
  if (!rawSession) return null;
  if (rawSession.id || rawSession.name) {
    const dbUser = await prisma.user.findFirst({
      where: rawSession.id
        ? { id: Number(rawSession.id) }
        : { email: String(rawSession.name).toLowerCase() },
      select: { id: true, name: true, email: true, role: true, wilayah: true, allowedMenus: true },
    });
    if (dbUser) {
      return {
        id: dbUser.id,
        displayName: dbUser.name || dbUser.email,
        email: dbUser.email,
        role: dbUser.role,
        wilayah: dbUser.wilayah ? dbUser.wilayah.trim().toUpperCase() : null,
        allowedMenus: sanitizeAllowedMenus(dbUser.allowedMenus),
      };
    }
  }
  return {
    id: rawSession.id,
    displayName: rawSession.name || rawSession.role || 'User',
    email: rawSession.name || '',
    role: rawSession.role,
    wilayah: null,
    allowedMenus: rawSession.allowedMenus,
  };
}

/**
 * Return true if the actor or role string corresponds to Super Admin (`super_admin`) or Admin FE (`admin`).
 */
export function isSulamSuperOrAdminRole(role?: string | null): boolean {
  const clean = String(role || '').trim().toLowerCase();
  return clean === 'super_admin' || clean === 'admin';
}

/**
 * Normalize an actor's assigned wilayah for wilayah-locking.
 * Returns null for Super Admin, Admin FE, or users with empty/"ALL" wilayah.
 */
export function normalizeActorWilayah(role?: string | null, wilayah?: string | null): string | null {
  if (isSulamSuperOrAdminRole(role)) return null;
  const clean = String(wilayah || '').trim().toUpperCase();
  if (!clean || clean === 'ALL') return null;
  return clean;
}

/**
 * Resolve the current session actor and their locked wilayah (null if unrestricted).
 */
export async function getLockedActorWilayah(
  request: NextRequest
): Promise<{ actor: ResolvedSulamActor | null; lockedWilayah: string | null }> {
  const actor = await resolveSulamSessionActor(request);
  const lockedWilayah = actor ? normalizeActorWilayah(actor.role, actor.wilayah) : null;
  return { actor, lockedWilayah };
}

/**
 * Verify whether the request's session cookie (refreshed from DB) allows write access to the target Sulam form menu
 * and obeys View Only / per-account transaction permissions.
 * Edit and delete actions on Sulam transaction forms require `super_admin` or `admin` (Admin FE) with edit permission.
 */
export async function isAuthorizedForSulamForm(
  request: NextRequest,
  menuId: SulamFormMenuId,
  defaultAllowedRoles: string[],
  fallbackBodyRole?: string | null,
  action: SulamFormAction = 'create'
): Promise<{ allowed: boolean; role: string }> {
  const actor = await resolveSulamSessionActor(request);
  if (actor) {
    const cleanRole = String(actor.role || '').trim().toLowerCase();
    if (cleanRole === 'super_admin') {
      return { allowed: true, role: actor.role };
    }

    const isAdminActor = isSulamSuperOrAdminRole(cleanRole);
    const canEditThisMenu = canEditMenu(actor, 'sulam', menuId);

    // Edit & Hapus transaksi form hanya diperbolehkan untuk Super Admin & Admin FE (selama bukan View Only)
    if (action === 'edit' || action === 'delete') {
      return { allowed: isAdminActor && canEditThisMenu, role: actor.role };
    }

    if (isAdminActor) {
      return { allowed: canEditThisMenu, role: actor.role };
    }

    if (!canEditThisMenu) {
      return { allowed: false, role: actor.role };
    }

    if (hasCustomMenuOverride(actor, 'sulam')) {
      return { allowed: true, role: actor.role };
    }

    const allowed = defaultAllowedRoles.includes(actor.role) || canEditThisMenu;
    return { allowed, role: actor.role };
  }

  if (fallbackBodyRole) {
    const allowed =
      action === 'edit' || action === 'delete'
        ? isSulamSuperOrAdminRole(fallbackBodyRole)
        : defaultAllowedRoles.includes(fallbackBodyRole);
    return {
      allowed,
      role: fallbackBodyRole,
    };
  }

  return { allowed: action === 'create', role: '' };
}

/**
 * Look up standard CD and Fuso capacity (batang/rit) from MasterSpekBibitSulam.
 * Falls back to 2000 (CD) and 3500 (Fuso) when no matching spec exists.
 */
export async function resolveSulamSpekRit(
  kelasBibit?: string | null
): Promise<{ stdRitCD: number; stdRitFuso: number; canonicalSpek: string | null }> {
  let stdRitCD = 2000;
  let stdRitFuso = 3500;
  let canonicalSpek: string | null = null;
  if (kelasBibit && kelasBibit.trim()) {
    const normalizedSpek = normalizeSpekBibitLabel(kelasBibit);
    const spek = await prisma.masterSpekBibitSulam.findFirst({
      where: {
        OR: [
          { spekBBSulamBtg: { equals: kelasBibit.trim(), mode: 'insensitive' } },
          ...(normalizedSpek !== '-'
            ? [{ spekBBSulamBtg: { equals: normalizedSpek, mode: 'insensitive' as const } }]
            : []),
        ],
      },
    });
    if (spek) {
      if (spek.cd > 0) stdRitCD = spek.cd;
      if (spek.fuso > 0) stdRitFuso = spek.fuso;
      if (spek.spekBBSulamBtg?.trim()) canonicalSpek = spek.spekBBSulamBtg.trim();
    }
  }
  return { stdRitCD, stdRitFuso, canonicalSpek };
}

/**
 * Look up the active bibit spec & standard CD capacity for a location or explicit drop/order reference.
 */
export async function resolveLocationRealSpec(
  lokasi: string,
  explicitSpek?: string | null,
  orderId?: number | null
): Promise<{ bibitOrdered: string; stdRit: number }> {
  let bibitOrdered = '-';
  let stdRit = 2000;
  if (explicitSpek && explicitSpek.trim() && explicitSpek.trim() !== '-') {
    bibitOrdered = normalizeSpekBibitLabel(explicitSpek);
    const { stdRitCD } = await resolveSulamSpekRit(bibitOrdered);
    return { bibitOrdered, stdRit: stdRitCD };
  }
  if (orderId) {
    const ord = await prisma.masterDataOrderSulam.findUnique({ where: { id: orderId } });
    if (ord?.spekBibit) {
      bibitOrdered = ord.spekBibit;
      const { stdRitCD } = await resolveSulamSpekRit(bibitOrdered);
      return { bibitOrdered, stdRit: stdRitCD };
    }
  }
  const latestOrd = await prisma.masterDataOrderSulam.findFirst({
    where: { lokasi: lokasi.trim().toUpperCase() },
    orderBy: [{ tanggalOrder: 'desc' }, { id: 'desc' }],
  });
  if (latestOrd?.spekBibit) {
    bibitOrdered = latestOrd.spekBibit;
    const { stdRitCD } = await resolveSulamSpekRit(bibitOrdered);
    return { bibitOrdered, stdRit: stdRitCD };
  }
  const ls = await prisma.listSulam.findFirst({
    where: { lokasi: lokasi.trim().toUpperCase() },
    orderBy: [{ tglOrder: 'desc' }, { id: 'desc' }],
  });
  if (ls?.spekBibit) {
    bibitOrdered = ls.spekBibit;
    const { stdRitCD } = await resolveSulamSpekRit(bibitOrdered);
    stdRit = stdRitCD;
  }
  return { bibitOrdered, stdRit };
}

/**
 * Parse a numeric ID from either URL query param `?id=...` or request JSON body `{ id }`.
 */
export async function extractRecordId(request: NextRequest): Promise<number | null> {
  const { searchParams } = new URL(request.url);
  const qId = searchParams.get('id');
  if (qId && !isNaN(Number(qId))) return Number(qId);
  try {
    const body = await request.json();
    if (body && body.id && !isNaN(Number(body.id))) return Number(body.id);
  } catch {
    // ignore empty/non-JSON DELETE body
  }
  return null;
}

/**
 * Verify that the authenticated Sulam session has edit access on `master_data` and delete transaction permission.
 */
export async function verifySulamMasterDelete(
  request: NextRequest
): Promise<{ authorized: boolean; status?: number; message?: string }> {
  const actor = await resolveSulamSessionActor(request);
  if (!actor) {
    return {
      authorized: false,
      status: 401,
      message: 'Sesi login tidak ditemukan. Silakan login kembali.',
    };
  }
  const canEditMaster = canEditMenu(
    { role: actor.role, allowedMenus: actor.allowedMenus },
    'sulam',
    'master_data'
  );
  const perms = getEffectivePortalPermissions(
    { role: actor.role, allowedMenus: actor.allowedMenus },
    'sulam'
  );
  if (!canEditMaster || !perms.canDeleteTransactions) {
    return {
      authorized: false,
      status: 403,
      message: 'Akses ditolak. Akun Anda tidak memiliki izin menghapus Master Data Sulam.',
    };
  }
  return { authorized: true };
}

/**
 * Verify that `rawLokasi` starts with `0` and exists in the Sulam dropdown pool
 * (`MasterStatusLokasi` or `ListSulam`).
 */
export async function validateRegisteredSulamLokasi(
  rawLokasi?: string | null
): Promise<{
  ok: boolean;
  lokasi: string;
  wilayah: string | null;
  umurForcing: number | null;
  reason?: string;
}> {
  const clean = String(rawLokasi || '').trim().toUpperCase();
  if (!clean) {
    return {
      ok: false,
      lokasi: '',
      wilayah: null,
      umurForcing: null,
      reason: 'Lokasi wajib dipilih dari daftar dropdown!',
    };
  }
  if (!clean.startsWith('0')) {
    return {
      ok: false,
      lokasi: clean,
      wilayah: null,
      umurForcing: null,
      reason: `Lokasi "${clean}" tidak valid — kode lokasi harus diawali angka 0 dan dipilih dari daftar dropdown.`,
    };
  }

  const [statusLokasi, listSulam] = await Promise.all([
    prisma.masterStatusLokasi.findFirst({
      where: { lokasi: clean },
      select: {
        lokasi: true,
        strucPlant: true,
        umurFProd: true,
        forcingGabungan: true,
        forcing2027: true,
        forcingProd2026: true,
        forcingStd: true,
      },
    }),
    prisma.listSulam.findFirst({
      where: { lokasi: clean },
      select: { lokasi: true, wilayah: true, umurForcing: true, tglFMax: true },
      orderBy: [{ tglOrder: 'desc' }, { id: 'desc' }],
    }),
  ]);

  if (!statusLokasi && !listSulam) {
    return {
      ok: false,
      lokasi: clean,
      wilayah: null,
      umurForcing: null,
      reason: `Lokasi "${clean}" tidak ditemukan pada daftar dropdown lokasi.`,
    };
  }

  let usia: number | null =
    computeMonthsFromTodayWib(
      resolveMaxForcingDate(statusLokasi?.forcingStd, statusLokasi?.forcingProd2026)
    ) ??
    statusLokasi?.umurFProd ??
    listSulam?.umurForcing ??
    null;
  const roundedUsia =
    usia !== null && usia !== undefined && Number.isFinite(Number(usia))
      ? Math.round(Number(usia))
      : null;

  const rawWil = statusLokasi?.strucPlant || listSulam?.wilayah || null;
  const wil = rawWil ? rawWil.trim().toUpperCase() : null;

  return {
    ok: true,
    lokasi: clean,
    wilayah: wil,
    umurForcing: roundedUsia,
  };
}

/**
 * Query distinct non-empty `namaPenginput` values from one of the Sulam Master tables,
 * deduplicated case-insensitively and sorted alphabetically.
 */
export async function getDistinctMasterPenginput(
  table: 'masterDataOrderSulam' | 'masterDataDropBibitSulam' | 'masterDataRealSulam'
): Promise<string[]> {
  let rows: Array<{ namaPenginput: string | null }> = [];
  if (table === 'masterDataOrderSulam') {
    rows = await prisma.masterDataOrderSulam.findMany({
      where: { namaPenginput: { not: null } },
      select: { namaPenginput: true },
      distinct: ['namaPenginput'],
    });
  } else if (table === 'masterDataDropBibitSulam') {
    rows = await prisma.masterDataDropBibitSulam.findMany({
      where: { namaPenginput: { not: null } },
      select: { namaPenginput: true },
      distinct: ['namaPenginput'],
    });
  } else {
    rows = await prisma.masterDataRealSulam.findMany({
      where: { namaPenginput: { not: null } },
      select: { namaPenginput: true },
      distinct: ['namaPenginput'],
    });
  }

  const seen = new Map<string, string>();
  for (const r of rows) {
    const clean = r.namaPenginput ? r.namaPenginput.trim() : '';
    if (!clean || clean === '-') continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) seen.set(key, clean);
  }
  return Array.from(seen.values()).sort((a, b) => a.localeCompare(b, 'id'));
}


