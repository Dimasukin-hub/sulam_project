/**
 * Shared Sulam Bibit Class options (Opsi 1A: 8 CR specs + 7 SC specs)
 * and normalization helpers for Excel/DB spec variants.
 */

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
  const rawJenis = (jenisBibit || parsed.jenis || '').trim().toUpperCase();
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
}

/**
 * Build a case-insensitive lookup map of MasterSpekBibitSulam capacities.
 */
export function buildSpekCapMap(
  speks: Array<{ spekBBSulamBtg: string; cd: number; fuso?: number | null }>
): Map<string, SulamSpekCap> {
  const map = new Map<string, SulamSpekCap>();
  for (const sp of speks) {
    const key = sp.spekBBSulamBtg.trim().toLowerCase();
    if (key) {
      map.set(key, { cd: sp.cd, fuso: sp.fuso ?? 0 });
    }
  }
  return map;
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
  };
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


