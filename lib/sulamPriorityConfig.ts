import {
  ALASAN_SULAM_OPTIONS,
  normalizeSpekBibitLabel,
  SPEK_BIBIT_STANDARD_OPTIONS,
} from '@/lib/sulamClassOptions';

export type SulamSortCategoryKey = 'umurForcing' | 'alasanSulam' | 'spekBibit';
export type SulamSortDirection = 'asc' | 'desc';

export interface SulamSortCategoryRule {
  key: SulamSortCategoryKey;
  label: string;
  enabled: boolean;
  direction: SulamSortDirection;
}

export interface SulamPrioritySettings {
  isCustomized: boolean;
  umurMin: number | null;
  umurMax: number | null;
  alasanSulamList: string[];
  spekBibitList: string[];
  sortCategories: SulamSortCategoryRule[];
}

export const SULAM_PRIORITY_UMUR_MIN = -12;
export const SULAM_PRIORITY_UMUR_MAX = 0;

export const SULAM_PRIORITY_UMUR_OPTIONS: number[] = Array.from(
  { length: SULAM_PRIORITY_UMUR_MAX - SULAM_PRIORITY_UMUR_MIN + 1 },
  (_, idx) => SULAM_PRIORITY_UMUR_MIN + idx
);

export const SULAM_PRIORITY_ALASAN_OPTIONS: string[] = [...ALASAN_SULAM_OPTIONS];
export const SULAM_PRIORITY_SPEK_OPTIONS: string[] = [...SPEK_BIBIT_STANDARD_OPTIONS];

export const DEFAULT_SULAM_SORT_CATEGORIES: SulamSortCategoryRule[] = [
  { key: 'umurForcing', label: 'Umur Forcing', enabled: true, direction: 'desc' },
  { key: 'alasanSulam', label: 'Alasan Sulam', enabled: false, direction: 'asc' },
  { key: 'spekBibit', label: 'Spek Bibit', enabled: false, direction: 'asc' },
];

export function getDefaultSulamPrioritySettings(): SulamPrioritySettings {
  return {
    isCustomized: false,
    umurMin: null,
    umurMax: null,
    alasanSulamList: [],
    spekBibitList: [],
    sortCategories: DEFAULT_SULAM_SORT_CATEGORIES.map((s) => ({ ...s })),
  };
}

function clampOptionalUmur(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const num = Number(val);
  if (!Number.isFinite(num)) return null;
  const rounded = Math.round(num);
  return Math.max(SULAM_PRIORITY_UMUR_MIN, Math.min(SULAM_PRIORITY_UMUR_MAX, rounded));
}

/**
 * Sanitize and validate incoming UI priority & sort rules against allowed schemas and ranges.
 */
export function sanitizeSulamPrioritySettings(raw: unknown): SulamPrioritySettings {
  const defaults = getDefaultSulamPrioritySettings();
  if (!raw || typeof raw !== 'object') return defaults;
  const obj = raw as Record<string, unknown>;

  let umurMin = clampOptionalUmur(obj.umurMin);
  let umurMax = clampOptionalUmur(obj.umurMax);
  if (umurMin !== null && umurMax === null) umurMax = umurMin;
  if (umurMax !== null && umurMin === null) umurMin = umurMax;
  if (umurMin !== null && umurMax !== null && umurMin > umurMax) {
    const tmp = umurMin;
    umurMin = umurMax;
    umurMax = tmp;
  }

  const alasanSulamList = Array.isArray(obj.alasanSulamList)
    ? Array.from(
        new Set(
          obj.alasanSulamList
            .filter((v): v is string => typeof v === 'string')
            .map((v) => v.trim())
            .filter(Boolean)
        )
      )
    : [];

  const spekBibitList = Array.isArray(obj.spekBibitList)
    ? Array.from(
        new Set(
          obj.spekBibitList
            .filter((v): v is string => typeof v === 'string')
            .map((v) => normalizeSpekBibitLabel(v))
            .filter((v) => v && v !== '-')
        )
      )
    : [];

  const validKeys = new Set<SulamSortCategoryKey>(['umurForcing', 'alasanSulam', 'spekBibit']);
  const defaultLabelMap = new Map<SulamSortCategoryKey, string>(
    DEFAULT_SULAM_SORT_CATEGORIES.map((c) => [c.key, c.label])
  );
  const defaultRuleMap = new Map<SulamSortCategoryKey, SulamSortCategoryRule>(
    DEFAULT_SULAM_SORT_CATEGORIES.map((c) => [c.key, c])
  );

  const rawSort = Array.isArray(obj.sortCategories) ? obj.sortCategories : [];
  const seenKeys = new Set<SulamSortCategoryKey>();
  const sortCategories: SulamSortCategoryRule[] = [];

  for (const item of rawSort) {
    if (!item || typeof item !== 'object') continue;
    const key = String((item as any).key || '') as SulamSortCategoryKey;
    if (!validKeys.has(key) || seenKeys.has(key)) continue;
    seenKeys.add(key);
    const direction: SulamSortDirection = (item as any).direction === 'asc' ? 'asc' : 'desc';
    sortCategories.push({
      key,
      label: defaultLabelMap.get(key) || key,
      enabled: Boolean((item as any).enabled),
      direction,
    });
  }

  for (const def of DEFAULT_SULAM_SORT_CATEGORIES) {
    if (!seenKeys.has(def.key)) {
      sortCategories.push({ ...(defaultRuleMap.get(def.key) || def) });
    }
  }

  const hasCriteriaFilter =
    umurMin !== null ||
    umurMax !== null ||
    alasanSulamList.length > 0 ||
    spekBibitList.length > 0;

  const isSortDiffFromDefault = sortCategories.some((cat, idx) => {
    const def = DEFAULT_SULAM_SORT_CATEGORIES[idx];
    return !def || cat.key !== def.key || cat.enabled !== def.enabled || cat.direction !== def.direction;
  });

  return {
    isCustomized: Boolean(hasCriteriaFilter || isSortDiffFromDefault || obj.isCustomized === true),
    umurMin,
    umurMax,
    alasanSulamList,
    spekBibitList,
    sortCategories,
  };
}

export function hasActiveSulamPriorityFilter(settings?: SulamPrioritySettings | null): boolean {
  if (!settings) return false;
  return (
    settings.umurMin !== null ||
    settings.umurMax !== null ||
    settings.alasanSulamList.length > 0 ||
    settings.spekBibitList.length > 0
  );
}

/**
 * Pilihan A (AND across filled criteria):
 * A row is elevated as Priority only if EVERY configured filter section matches;
 * empty/unselected sections impose no restriction.
 */
export function matchesSulamPriorityRule(
  row: {
    umurForcingNum?: number | null;
    keteranganMati?: string | null;
    spekBibit?: string | null;
  },
  settings?: SulamPrioritySettings | null
): boolean {
  if (!settings || !hasActiveSulamPriorityFilter(settings)) return false;

  if (settings.umurMin !== null && settings.umurMax !== null) {
    const u = row.umurForcingNum;
    if (u === null || u === undefined || !Number.isFinite(u)) return false;
    const rounded = Math.round(u);
    if (rounded < settings.umurMin || rounded > settings.umurMax) return false;
  }

  if (settings.alasanSulamList.length > 0) {
    const alasan = (row.keteranganMati || '').trim().toLowerCase();
    if (!alasan || alasan === '-') return false;
    const allowedAlasan = new Set(settings.alasanSulamList.map((a) => a.trim().toLowerCase()));
    if (!allowedAlasan.has(alasan)) return false;
  }

  if (settings.spekBibitList.length > 0) {
    const spek = normalizeSpekBibitLabel(row.spekBibit).toLowerCase();
    if (!spek || spek === '-') return false;
    const allowedSpek = new Set(
      settings.spekBibitList.map((s) => normalizeSpekBibitLabel(s).toLowerCase())
    );
    if (!allowedSpek.has(spek)) return false;
  }

  return true;
}

function compareNullableEmptyLast(aEmpty: boolean, bEmpty: boolean): number | null {
  if (aEmpty && bEmpty) return 0;
  if (aEmpty) return 1;
  if (bEmpty) return -1;
  return null;
}

function compareStringWithDirection(
  aVal: string | null | undefined,
  bVal: string | null | undefined,
  direction: SulamSortDirection
): number {
  const aStr = (aVal || '').trim();
  const bStr = (bVal || '').trim();
  const emptyCmp = compareNullableEmptyLast(!aStr || aStr === '-', !bStr || bStr === '-');
  if (emptyCmp !== null) return emptyCmp;
  const cmp = aStr.localeCompare(bStr, 'id', { numeric: true, sensitivity: 'base' });
  return direction === 'asc' ? cmp : -cmp;
}

function compareNumberWithDirection(
  aVal: number | null | undefined,
  bVal: number | null | undefined,
  direction: SulamSortDirection
): number {
  const aValid = aVal !== null && aVal !== undefined && Number.isFinite(aVal);
  const bValid = bVal !== null && bVal !== undefined && Number.isFinite(bVal);
  const emptyCmp = compareNullableEmptyLast(!aValid, !bValid);
  if (emptyCmp !== null) return emptyCmp;
  const diff = (aVal as number) - (bVal as number);
  return direction === 'asc' ? diff : -diff;
}

/**
 * Default Priority + Category Sort comparator for List Sulam rows when no manual column header sort is active.
 */
export function compareSulamPriorityRows(
  a: {
    lokasi?: string | null;
    umurForcingNum?: number | null;
    keteranganMati?: string | null;
    spekBibit?: string | null;
  },
  b: {
    lokasi?: string | null;
    umurForcingNum?: number | null;
    keteranganMati?: string | null;
    spekBibit?: string | null;
  },
  settings?: SulamPrioritySettings | null
): number {
  if (hasActiveSulamPriorityFilter(settings)) {
    const mA = matchesSulamPriorityRule(a, settings);
    const mB = matchesSulamPriorityRule(b, settings);
    if (mA !== mB) return mA ? -1 : 1;
  }

  const sortRules =
    settings && settings.sortCategories.length > 0
      ? settings.sortCategories
      : DEFAULT_SULAM_SORT_CATEGORIES;

  for (const rule of sortRules) {
    if (!rule.enabled) continue;
    let cmp = 0;
    if (rule.key === 'umurForcing') {
      cmp = compareNumberWithDirection(a.umurForcingNum, b.umurForcingNum, rule.direction);
    } else if (rule.key === 'alasanSulam') {
      cmp = compareStringWithDirection(a.keteranganMati, b.keteranganMati, rule.direction);
    } else if (rule.key === 'spekBibit') {
      cmp = compareStringWithDirection(a.spekBibit, b.spekBibit, rule.direction);
    }
    if (cmp !== 0) return cmp;
  }

  return compareStringWithDirection(a.lokasi, b.lokasi, 'asc');
}

