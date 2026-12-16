/**
 * Shared Sulam Bibit Class options (Opsi 1A: 8 CR specs + 7 SC specs)
 * and normalization helpers for Excel/DB spec variants.
 */

/**
 * Format a timestamp into `DD-MM-YYYY` in Asia/Jakarta (WIB) timezone.
 */
export function formatWibDateDDMMYYYY(dt: Date | string | null | undefined): string {
  if (!dt || dt === '-') return '-';
  const d = typeof dt === 'string' ? new Date(dt) : dt;
  if (isNaN(d.getTime())) return String(dt);
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
    .format(d)
    .replace(/\//g, '-');
}

export const DROP_KELAS_BIBIT_OPTIONS: string[] = [
  'CR - No. 0+ Panjang',
  'CR - No. 0 Pangkas 60cm',
  'CR - No. 1 Panjang',
  'CR - No. 1 Pangkas Prod',
  'CR - No. 2 Panjang',
  'CR - No. 2 Pangkas Prod',
  'CR - No. 3 Pangkas Prod',
  'CR - No. 2 / 3 Crown',
  'SC - No. 0+ Panjang',
  'SC - No. 0 Pangkas 60cm',
  'SC - No. 1 Panjang',
  'SC - No. 1 Pangkas Prod',
  'SC - No. 2 Panjang',
  'SC - No. 2 Pangkas Prod',
  'SC - No. 3 Pangkas Prod',
];

const CANONICAL_SPEK_MAP = new Map<string, string>([
  ['no. 0+ panjang', 'No. 0+ Panjang'],
  ['no. 0 pangkas 60cm', 'No. 0 Pangkas 60cm'],
  ['no. 1 panjang', 'No. 1 Panjang'],
  ['no. 1 pangkas prod', 'No. 1 Pangkas Prod'],
  ['no. 2 panjang', 'No. 2 Panjang'],
  ['no. 2 pangkas prod', 'No. 2 Pangkas Prod'],
  ['no. 3 pangkas prod', 'No. 3 Pangkas Prod'],
  ['no. 2 / 3 crown', 'No. 2 / 3 Crown'],
  ['no. 4 crown', 'No. 4 Crown'],
  // Normalized variants (Digabung -> No. 2 / 3 Crown)
  ['crown no 3', 'No. 2 / 3 Crown'],
  ['crown no. 3', 'No. 2 / 3 Crown'],
  ['crown 3', 'No. 2 / 3 Crown'],
]);

/**
 * Split an optional leading "CR - " or "SC - " prefix from a class/spec string.
 */
export function splitJenisSpekPrefix(value?: string | null): { jenis: string; spek: string } {
  const raw = (value || '').trim();
  if (!raw || raw === '-') return { jenis: '', spek: '-' };
  const match = raw.match(/^(CR|SC)\s*-\s*(.+)$/i);
  if (match) {
    return {
      jenis: match[1].toUpperCase(),
      spek: match[2].trim(),
    };
  }
  return { jenis: '', spek: raw };
}

const CROWN_SPEK_SET = new Set(['no. 2 / 3 crown', 'no. 4 crown']);
const SUCKER_SPEK_SET = new Set([
  'no. 0+ panjang',
  'no. 0 pangkas 60cm',
  'no. 1 panjang',
  'no. 1 pangkas prod',
  'no. 2 panjang',
  'no. 2 pangkas prod',
  'no. 3 pangkas prod',
]);

/**
 * Determine bibit jenis ('CR' for Crown, 'SC' for Sucker) from a standard spec name.
 */
export function inferJenisFromSpekBibit(spek?: string | null): 'CR' | 'SC' | '' {
  const { jenis: prefixJenis, spek: rawSpek } = splitJenisSpekPrefix(spek);
  const cleanSpek = normalizeSpekBibitLabel(rawSpek);
  if (cleanSpek && cleanSpek !== '-') {
    const lower = cleanSpek.toLowerCase();
    if (CROWN_SPEK_SET.has(lower)) return 'CR';
    if (SUCKER_SPEK_SET.has(lower)) return 'SC';
  }
  if (prefixJenis === 'CR' || prefixJenis === 'SC') return prefixJenis;
  return '';
}

/**
 * Resolve pasangan (jenis, spek, pairKey) dengan aturan:
 * - Prefix eksplisit ("CR - ..." / "SC - ...") tetap dihormati jika ada.
 * - Jika tanpa prefix: No. 2 / 3 Crown & No. 4 Crown -> CR (Crown); 7 spek lainnya -> SC (Sucker).
 * - Fallback terakhir ke jenis lokasi (MasterStatusLokasi.jenis).
 */
export function resolveJenisSpekPair(
  rawSpekOrKelas?: string | null,
  fallbackJenis?: string | null
): { jenis: string; spek: string; pairKey: string } {
  const { jenis: prefixJenis, spek: rawSpek } = splitJenisSpekPrefix(rawSpekOrKelas);
  const cleanSpek = normalizeSpekBibitLabel(rawSpek);
  const inferredJenis = inferJenisFromSpekBibit(cleanSpek);
  const effectiveJenis = prefixJenis || inferredJenis || (fallbackJenis || '').trim().toUpperCase();
  const cleanJenis = effectiveJenis && effectiveJenis !== '-' ? effectiveJenis : '';
  const spekKey = cleanSpek && cleanSpek !== '-' ? cleanSpek.toLowerCase() : '';
  const pairKey = spekKey ? `${cleanJenis.toLowerCase()}||${spekKey}` : '';
  return { jenis: cleanJenis, spek: cleanSpek, pairKey };
}

/**
 * Normalize raw Spek BB strings (merging "Crown No 3" / "Crown 3" into "No. 2 / 3 Crown").
 */
export function normalizeSpekBibitLabel(spek?: string | null): string {
  const { spek: cleanSpek } = splitJenisSpekPrefix(spek);
  if (!cleanSpek || cleanSpek === '-') return '-';
  const collapsed = cleanSpek.replace(/\s+/g, ' ').trim();
  const mapped = CANONICAL_SPEK_MAP.get(collapsed.toLowerCase());
  return mapped || collapsed;
}

/**
 * Format the display class label ("CR - <Spek>" / "SC - <Spek>", or normalized "<Spek>" if jenis is missing).
 */
export function formatSulamClassLabel(
  jenisBibit?: string | null,
  spekBibit?: string | null,
  fallbackKelas?: string | null
): string {
  const parsed = splitJenisSpekPrefix(spekBibit);
  const inferredJenis = inferJenisFromSpekBibit(parsed.spek);
  const rawJenis = (jenisBibit || parsed.jenis || inferredJenis || '').trim().toUpperCase();
  const normSpek = normalizeSpekBibitLabel(parsed.spek);

  if (rawJenis === 'CR' || rawJenis === 'SC') {
    if (normSpek !== '-') {
      return `${rawJenis} - ${normSpek}`;
    }
    return rawJenis;
  }

  if (normSpek !== '-') {
    return normSpek;
  }

  const cleanKelas = (fallbackKelas || '').trim();
  return cleanKelas && cleanKelas !== '-' ? cleanKelas : 'Lainnya';
}

/**
 * Check whether the selected drop class matches the registered order class/spec.
 */
export function isSulamClassMismatch(
  selectedClass?: string | null,
  orderSpek?: string | null,
  locationJenis?: string | null
): boolean {
  const cleanSelected = (selectedClass || '').trim();
  const cleanOrder = (orderSpek || '').trim();
  if (!cleanSelected || !cleanOrder || cleanOrder === '-') return false;

  const selParsed = splitJenisSpekPrefix(cleanSelected);
  const ordParsed = splitJenisSpekPrefix(cleanOrder);

  const selNormSpek = normalizeSpekBibitLabel(selParsed.spek);
  const ordNormSpek = normalizeSpekBibitLabel(ordParsed.spek);
  if (selNormSpek.toLowerCase() !== ordNormSpek.toLowerCase()) {
    return true;
  }

  const expectedJenis = (ordParsed.jenis || locationJenis || '').trim().toUpperCase();
  if (selParsed.jenis && expectedJenis && expectedJenis !== '-' && selParsed.jenis !== expectedJenis) {
    return true;
  }

  return false;
}

export interface SulamSpekCap {
  cd: number;
  fuso: number;
  canonicalName?: string;
}

/**
 * Build a case-insensitive lookup map of MasterSpekBibitSulam capacities.
 */
export function buildSpekCapMap(
  speks: Array<{ spekBBSulamBtg: string; cd: number; fuso?: number | null }>
): Map<string, SulamSpekCap> {
  const map = new Map<string, SulamSpekCap>();
  for (const sp of speks) {
    const trimmed = sp.spekBBSulamBtg.trim();
    const key = trimmed.toLowerCase();
    if (key) {
      map.set(key, { cd: sp.cd, fuso: sp.fuso ?? 0, canonicalName: trimmed });
    }
  }
  return map;
}

export const SPEK_BIBIT_STANDARD_OPTIONS: string[] = [
  'No. 0+ Panjang',
  'No. 0 Pangkas 60cm',
  'No. 1 Panjang',
  'No. 1 Pangkas Prod',
  'No. 2 Panjang',
  'No. 2 Pangkas Prod',
  'No. 3 Pangkas Prod',
  'No. 2 / 3 Crown',
  'No. 4 Crown',
];

export const ALASAN_SULAM_OPTIONS: string[] = [
  'Mati Phytoptora',
  'Mati Dickeya',
  'Mati Kering',
  'Tanaman Kerdil/Masalah Akar',
  'Tanaman Cabang',
  'Pemenuhan Populasi',
];

export interface SulamPeriodRange {
  year: number;
  startMonth: number; // 0-11
  endMonth: number; // 0-11
}

export function parseSulamPeriodParams(searchParams: URLSearchParams): SulamPeriodRange | null {
  const yearParam = searchParams.get('year');
  const startMonthParam = searchParams.get('startMonth');
  const endMonthParam = searchParams.get('endMonth');
  if (yearParam === null || startMonthParam === null || endMonthParam === null) return null;
  const year = parseInt(yearParam, 10);
  const startMonth = parseInt(startMonthParam, 10);
  const endMonth = parseInt(endMonthParam, 10);
  if (isNaN(year) || isNaN(startMonth) || isNaN(endMonth)) return null;
  return {
    year,
    startMonth: Math.max(0, Math.min(11, Math.min(startMonth, endMonth))),
    endMonth: Math.max(0, Math.min(11, Math.max(startMonth, endMonth))),
  };
}

export function isDateInSulamPeriod(
  dt: Date | string | null | undefined,
  period: SulamPeriodRange | null
): boolean {
  if (!period) return true;
  if (!dt) return false;
  const dObj = typeof dt === 'string' ? new Date(dt) : dt;
  if (isNaN(dObj.getTime())) return false;
  const y = dObj.getUTCFullYear();
  const m = dObj.getUTCMonth();
  return y === period.year && m >= period.startMonth && m <= period.endMonth;
}

/**
 * Compute drop/converted ritase in CD units.
 * Formula for Fuso: (fusoCapacity / cdCapacity) * qtyFuso, returned as 2-decimal float.
 */
export function computeConvertedDropRit(
  qtyCD: number,
  qtyFuso: number,
  cdCapacity: number,
  fusoCapacity: number
): number {
  const fusoPart =
    qtyFuso > 0
      ? cdCapacity > 0 && fusoCapacity > 0
        ? (fusoCapacity / cdCapacity) * qtyFuso
        : qtyFuso
      : 0;
  return Number((qtyCD + fusoPart).toFixed(2));
}

/**
 * Resolve standard CD and Fuso batang/rit capacity with normalization and defaults (2000 CD / 3500 Fuso).
 */
export function findSpekCapacity(
  spekMap: Map<string, SulamSpekCap>,
  rawSpek?: string | null
): SulamSpekCap {
  const raw = (rawSpek || '').trim();
  const norm = normalizeSpekBibitLabel(raw);
  const cap =
    (raw ? spekMap.get(raw.toLowerCase()) : undefined) ||
    (norm !== '-' ? spekMap.get(norm.toLowerCase()) : undefined);
  return {
    cd: cap && cap.cd > 0 ? cap.cd : 2000,
    fuso: cap && cap.fuso > 0 ? cap.fuso : 3500,
    canonicalName: cap?.canonicalName,
  };
}

/**
 * Canonicalize a spec label against MasterSpekBibitSulam.spekBBSulamBtg without any
 * leading `CR - ` / `SC - ` prefix so `MasterDataDropBibitSulam.bibitOrdered` stores clean spec names.
 */
export function resolveCanonicalDropSpekLabel(
  spekMap: Map<string, SulamSpekCap>,
  rawSpek?: string | null
): string | null {
  const trimmed = (rawSpek || '').trim();
  if (!trimmed || trimmed === '-') return null;
  const { spek } = splitJenisSpekPrefix(trimmed);
  const cap = findSpekCapacity(spekMap, spek);
  const resolvedSpek =
    cap.canonicalName ||
    (normalizeSpekBibitLabel(spek) !== '-' ? normalizeSpekBibitLabel(spek) : spek);
  if (!resolvedSpek || resolvedSpek === '-') return null;
  return resolvedSpek;
}

/**
 * Normalize Sulam wilayah codes (e.g. "aw 1", "AW-01" -> "AW01").
 */
export function normalizeSulamWilayah(wil?: string | null): string {
  const cleaned = (wil || '').trim().toUpperCase();
  if (!cleaned || cleaned === '-') return '';
  const awMatch = cleaned.match(/^AW[\s\-_]*0?([1-9]\d*)$/i);
  if (awMatch) {
    return `AW${awMatch[1].padStart(2, '0')}`;
  }
  return cleaned;
}

/**
 * Bangun peta Lokasi (UPPERCASE) -> kode Wilayah ternormalisasi (mis. "AW01"),
 * memprioritaskan MasterStatusLokasi.strucPlant dan fallback ke MasterDataOrderSulam.wilayah.
 */
export function buildLocationWilayahMap(
  statusRows: Array<{ lokasi: string; strucPlant?: string | null }>,
  orderRows: Array<{ lokasi: string; wilayah?: string | null }> = []
): Map<string, string> {
  const wilMap = new Map<string, string>();
  for (const s of statusRows) {
    const lok = (s.lokasi || '').trim().toUpperCase();
    const norm = normalizeSulamWilayah(s.strucPlant);
    if (lok && norm) wilMap.set(lok, norm);
  }
  for (const o of orderRows) {
    const lok = (o.lokasi || '').trim().toUpperCase();
    if (!lok || wilMap.has(lok)) continue;
    const norm = normalizeSulamWilayah(o.wilayah);
    if (norm) wilMap.set(lok, norm);
  }
  return wilMap;
}

/**
 * Filter baris berdasarkan parameter query `wilayah` (comma-separated)
 * memakai peta Lokasi -> Wilayah ternormalisasi.
 */
export function filterRowsByLocationWilayah<T extends { lokasi: string }>(
  rows: T[],
  wilayahParam: string | null | undefined,
  locationWilayahMap: Map<string, string>
): T[] {
  const raw = (wilayahParam || '').trim();
  if (!raw || raw === 'ALL' || raw === 'Semua Wilayah') return rows;
  const targetWilayah = new Set(
    raw
      .split(',')
      .map((w) => normalizeSulamWilayah(w))
      .filter(Boolean)
  );
  if (targetWilayah.size === 0) return rows;
  return rows.filter((row) => {
    const wil = locationWilayahMap.get((row.lokasi || '').trim().toUpperCase()) || '';
    return wil !== '' && targetWilayah.has(wil);
  });
}

/**
 * Format an ISO date string into compact Indonesian short date (e.g. "08 Des 2026").
 */
export function formatShortSulamIndoDate(iso?: string | null): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

/**
 * Build standard 9-spec dropdown options sorting active `orderedSpeks` to the top with an `Ada Order` badge.
 */
export function buildOrderedSpekDropdownOptions(
  orderedSpeks: string[]
): Array<{ value: string; label: string; badge?: string }> {
  const normOrdered = new Set(orderedSpeks.map((s) => normalizeSpekBibitLabel(s).toLowerCase()));
  const badged: Array<{ value: string; label: string; badge?: string }> = [];
  const regular: Array<{ value: string; label: string; badge?: string }> = [];
  for (const opt of SPEK_BIBIT_STANDARD_OPTIONS) {
    if (normOrdered.has(opt.toLowerCase())) {
      badged.push({ value: opt, label: opt, badge: 'Ada Order' });
    } else {
      regular.push({ value: opt, label: opt });
    }
  }
  return [...badged, ...regular];
}

export interface SulamSpekBadgeDescriptor {
  text: string;
  tone?: 'emerald' | 'teal';
}

const MS_PER_DAY = 1000 * 60 * 60 * 24;

/**
 * Return UTC midnight Date corresponding to today's calendar date in WIB (UTC+7).
 */
export function getWibTodayUtcMidnight(now = new Date()): Date {
  const wibNow = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  return new Date(Date.UTC(wibNow.getUTCFullYear(), wibNow.getUTCMonth(), wibNow.getUTCDate()));
}

/**
 * Compute month age dynamically using `(Today WIB - targetDate) / 30.4` rounded to integer months.
 * Examples:
 * - Today 15-12-2026 & target 01-01-2027 -> -1
 * - Today 15-12-2026 & target 01-01-2026 -> 11
 */
export function computeMonthsFromTodayWib(
  targetDate: Date | string | null | undefined,
  now = new Date()
): number | null {
  if (!targetDate) return null;
  const d = typeof targetDate === 'string' ? new Date(targetDate) : targetDate;
  if (isNaN(d.getTime())) return null;
  const targetUtcMidnight = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  const todayUtcMidnight = getWibTodayUtcMidnight(now).getTime();
  const diffDays = (todayUtcMidnight - targetUtcMidnight) / MS_PER_DAY;
  const rounded = Math.round(diffDays / 30.4);
  return rounded === 0 ? 0 : rounded;
}

/**
 * Return MAX(forcingStd, forcingProd2026) as a valid Date, or the non-null date if only one is set.
 */
export function resolveMaxForcingDate(
  forcingStd?: Date | string | null,
  forcingProd2026?: Date | string | null
): Date | null {
  const toValidDate = (v: Date | string | null | undefined): Date | null => {
    if (!v) return null;
    const d = typeof v === 'string' ? new Date(v) : v;
    return isNaN(d.getTime()) ? null : d;
  };
  const dStd = toValidDate(forcingStd);
  const dProd = toValidDate(forcingProd2026);
  if (dStd && dProd) {
    return dStd.getTime() >= dProd.getTime() ? dStd : dProd;
  }
  return dStd ?? dProd ?? null;
}

/**
 * Apply dynamic Today - tglRawat (`umurRawat`) and Today - MAX(forcingStd, forcingProd2026) (`umurFProd`)
 * on a MasterStatusLokasi record.
 */
export function applyDynamicMasterStatusLokasiAges<
  T extends {
    tglRawat?: Date | string | null;
    forcingStd?: Date | string | null;
    forcingProd2026?: Date | string | null;
    umurRawat?: number | null;
    umurFProd?: number | null;
  }
>(record: T, now = new Date()): T {
  const dynamicUmurRawat = computeMonthsFromTodayWib(record.tglRawat, now);
  const maxForcingDate = resolveMaxForcingDate(record.forcingStd, record.forcingProd2026);
  const dynamicUmurFProd = computeMonthsFromTodayWib(maxForcingDate, now);
  return {
    ...record,
    umurRawat: dynamicUmurRawat !== null ? dynamicUmurRawat : (record.umurRawat ?? null),
    umurFProd: dynamicUmurFProd !== null ? dynamicUmurFProd : (record.umurFProd ?? null),
  };
}

/**
 * Build standard 9-spec dropdown options with combined `Ada Order` + `Ada Drop` badges.
 */
export function buildOrderAndDropSpekDropdownOptions(
  orderedSpeks: string[],
  droppedSpeks: string[]
): Array<{ value: string; label: string; badges?: SulamSpekBadgeDescriptor[] }> {
  const normOrdered = new Set(orderedSpeks.map((s) => normalizeSpekBibitLabel(s).toLowerCase()));
  const normDropped = new Set(droppedSpeks.map((s) => normalizeSpekBibitLabel(s).toLowerCase()));
  const badged: Array<{ value: string; label: string; badges?: SulamSpekBadgeDescriptor[] }> = [];
  const regular: Array<{ value: string; label: string; badges?: SulamSpekBadgeDescriptor[] }> = [];
  for (const opt of SPEK_BIBIT_STANDARD_OPTIONS) {
    const lower = opt.toLowerCase();
    const badges: SulamSpekBadgeDescriptor[] = [];
    if (normOrdered.has(lower)) badges.push({ text: 'Ada Order', tone: 'emerald' });
    if (normDropped.has(lower)) badges.push({ text: 'Ada Drop', tone: 'teal' });
    if (badges.length > 0) {
      badged.push({ value: opt, label: opt, badges });
    } else {
      regular.push({ value: opt, label: opt });
    }
  }
  return [...badged, ...regular];
}

const MONTH_NAMES_ID_FULL = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

/**
 * Parse comma-separated `namaPenginput` query values into a clean list of non-empty names.
 */
export function parseNamaPenginputFilter(raw?: string | null): string[] {
  if (!raw) return [];
  const trimmed = raw.trim();
  if (!trimmed || trimmed === 'ALL' || trimmed === 'Semua Penginput') return [];
  return Array.from(
    new Set(
      trimmed
        .split(',')
        .map((s) => s.trim())
        .filter((s) => s.length > 0 && s !== 'ALL' && s !== 'Semua Penginput')
    )
  );
}

/**
 * Build a case-insensitive Prisma `where` condition matching any selected `namaPenginput`.
 */
export function buildNamaPenginputWhereClause(names: string[]) {
  if (!names || names.length === 0) return null;
  return {
    OR: names.map((name) => ({
      namaPenginput: { equals: name, mode: 'insensitive' as const },
    })),
  };
}

/**
 * Normalize a date string (`YYYY-MM-DD`) or Date object into canonical `YYYY-MM-DD` (UTC date part).
 */
export function normalizeOrderDateYmd(val?: Date | string | null): string | null {
  if (!val) return null;
  if (typeof val === 'string') {
    const clean = val.trim();
    const ymdMatch = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (ymdMatch) return clean;
    const isoPrefix = clean.match(/^(\d{4})-(\d{2})-(\d{2})T/);
    if (isoPrefix) return `${isoPrefix[1]}-${isoPrefix[2]}-${isoPrefix[3]}`;
    const parsed = new Date(clean);
    if (isNaN(parsed.getTime())) return null;
    return `${parsed.getUTCFullYear()}-${String(parsed.getUTCMonth() + 1).padStart(2, '0')}-${String(parsed.getUTCDate()).padStart(2, '0')}`;
  }
  if (isNaN(val.getTime())) return null;
  return `${val.getUTCFullYear()}-${String(val.getUTCMonth() + 1).padStart(2, '0')}-${String(val.getUTCDate()).padStart(2, '0')}`;
}

/**
 * Convert a `YYYY-MM-DD` string or Date into a UTC-midnight Date suitable for Prisma DATE/DateTime storage.
 */
export function parseOrderDateYmdToUtc(val?: Date | string | null): Date | null {
  const ymd = normalizeOrderDateYmd(val);
  if (!ymd) return null;
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0));
  return isNaN(dt.getTime()) ? null : dt;
}

/**
 * Convert a timestamp (such as `createdAt`) to `YYYY-MM-DD` in Asia/Jakarta (WIB).
 */
export function toWibDateYmd(dt?: Date | string | null): string | null {
  if (!dt) return null;
  const d = typeof dt === 'string' ? new Date(dt) : dt;
  if (isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

/**
 * Format an order date (`YYYY-MM-DD` or UTC Date) as `DD Month YYYY` (e.g. `16 Desember 2026`).
 */
export function formatOrderDateIndoLong(val?: Date | string | null): string {
  const ymd = normalizeOrderDateYmd(val);
  if (!ymd) return '';
  const [y, m, d] = ymd.split('-').map(Number);
  if (!y || !m || !d) return '';
  return `${String(d).padStart(2, '0')} ${MONTH_NAMES_ID_FULL[m - 1] || ''} ${y}`;
}

/**
 * Format an order date (`YYYY-MM-DD` or UTC Date) as `DD-MM-YYYY`, falling back to WIB formatting when needed.
 */
export function formatOrderDateDDMMYYYY(
  val?: Date | string | null,
  fallbackCreatedAt?: Date | string | null
): string {
  const ymd = normalizeOrderDateYmd(val);
  if (ymd) {
    const [y, m, d] = ymd.split('-');
    return `${d}-${m}-${y}`;
  }
  if (fallbackCreatedAt) {
    return formatWibDateDDMMYYYY(fallbackCreatedAt);
  }
  return '-';
}


