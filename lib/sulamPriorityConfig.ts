import {
  ALASAN_SULAM_OPTIONS,
  normalizeSpekBibitLabel,
  SPEK_BIBIT_STANDARD_OPTIONS,
} from '@/lib/sulamClassOptions';

export type SulamSortCategoryKey = 'umurForcing' | 'alasanSulam' | 'spekBibit';
export type SulamSortDirection = 'asc' | 'desc';
export type SulamPriorityLevel = '1' | '2' | '3' | '4' | '5';
export type SulamPrioritas = SulamPriorityLevel | '-';

export interface SulamPriorityTierRule {
  priority: SulamPriorityLevel;
  umurMin: number | null;
  umurMax: number | null;
  alasanSulamList: string[];
  spekBibitList: string[];
}

export interface SulamSortCategoryRule {
  key: SulamSortCategoryKey;
  label: string;
  enabled: boolean;
  direction: SulamSortDirection;
}

export interface SulamPrioritySettings {
  isCustomized: boolean;
  priorities: SulamPriorityTierRule[];
  sortCategories: SulamSortCategoryRule[];
}

export const SULAM_PRIORITY_LEVELS: SulamPriorityLevel[] = ['1', '2', '3', '4', '5'];
export const SULAM_PRIORITY_UMUR_MIN = -17;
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

export function getDefaultSulamPriorityRules(): SulamPriorityTierRule[] {
  return [
    {
      priority: '1',
      umurMin: -5,
      umurMax: -2,
      alasanSulamList: [...SULAM_PRIORITY_ALASAN_OPTIONS],
      spekBibitList: [...SULAM_PRIORITY_SPEK_OPTIONS],
    },
    {
      priority: '2',
      umurMin: -17,
      umurMax: -5,
      alasanSulamList: ['Mati Kering', 'Tanaman Kerdil/Masalah Akar', 'Tanaman Cabang'],
      spekBibitList: ['No. 2 / 3 Crown', 'No. 4 Crown'],
    },
    {
      priority: '3',
      umurMin: -17,
      umurMax: -5,
      alasanSulamList: ['Mati Kering', 'Tanaman Kerdil/Masalah Akar', 'Tanaman Cabang'],
      spekBibitList: [
        'No. 0+ Panjang',
        'No. 0 Pangkas 60cm',
        'No. 1 Panjang',
        'No. 1 Pangkas Prod',
        'No. 2 Panjang',
        'No. 2 Pangkas Prod',
        'No. 3 Pangkas Prod',
      ],
    },
    {
      priority: '4',
      umurMin: -17,
      umurMax: -5,
      alasanSulamList: ['Mati Dickeya', 'Mati Phytoptora'],
      spekBibitList: [...SULAM_PRIORITY_SPEK_OPTIONS],
    },
    {
      priority: '5',
      umurMin: -17,
      umurMax: -5,
      alasanSulamList: ['Pemenuhan Populasi'],
      spekBibitList: [...SULAM_PRIORITY_SPEK_OPTIONS],
    },
  ];
}

export function getDefaultSulamPrioritySettings(): SulamPrioritySettings {
  return {
    isCustomized: false,
    priorities: getDefaultSulamPriorityRules(),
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

function sanitizeTierRule(
  rawRule: Record<string, unknown> | undefined,
  fallback: SulamPriorityTierRule
): SulamPriorityTierRule {
  if (!rawRule) {
    return {
      priority: fallback.priority,
      umurMin: fallback.umurMin,
      umurMax: fallback.umurMax,
      alasanSulamList: [...fallback.alasanSulamList],
      spekBibitList: [...fallback.spekBibitList],
    };
  }

  let umurMin = clampOptionalUmur(rawRule.umurMin);
  let umurMax = clampOptionalUmur(rawRule.umurMax);
  if (umurMin !== null && umurMax === null) umurMax = umurMin;
  if (umurMax !== null && umurMin === null) umurMin = umurMax;

  const alasanSulamList = Array.isArray(rawRule.alasanSulamList)
    ? Array.from(
        new Set(
          rawRule.alasanSulamList
            .filter((v): v is string => typeof v === 'string')
            .map((v) => v.trim())
            .filter(Boolean)
        )
      )
    : [...fallback.alasanSulamList];

  const spekBibitList = Array.isArray(rawRule.spekBibitList)
    ? Array.from(
        new Set(
          rawRule.spekBibitList
            .filter((v): v is string => typeof v === 'string')
            .map((v) => normalizeSpekBibitLabel(v))
            .filter((v) => v && v !== '-')
        )
      )
    : [...fallback.spekBibitList];

  return {
    priority: fallback.priority,
    umurMin,
    umurMax,
    alasanSulamList,
    spekBibitList,
  };
}

function areArraysEqual(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const setA = new Set(a.map((v) => v.trim().toLowerCase()));
  const setB = new Set(b.map((v) => v.trim().toLowerCase()));
  if (setA.size !== setB.size) return false;
  for (const v of setA) {
    if (!setB.has(v)) return false;
  }
  return true;
}

/**
 * Sanitize and validate incoming UI priority & sort rules against allowed schemas and ranges.
 */
export function sanitizeSulamPrioritySettings(raw: unknown): SulamPrioritySettings {
  const defaults = getDefaultSulamPrioritySettings();
  if (!raw || typeof raw !== 'object') return defaults;
  const obj = raw as Record<string, unknown>;

  const rawPriorities = Array.isArray(obj.priorities) ? obj.priorities : [];
  const priorities: SulamPriorityTierRule[] = defaults.priorities.map((defRule) => {
    const found = rawPriorities.find(
      (p: any) => p && String(p.priority) === defRule.priority
    ) as Record<string, unknown> | undefined;
    return sanitizeTierRule(found, defRule);
  });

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

  const isRulesDiffFromDefault = priorities.some((rule, idx) => {
    const def = defaults.priorities[idx];
    return (
      rule.umurMin !== def.umurMin ||
      rule.umurMax !== def.umurMax ||
      !areArraysEqual(rule.alasanSulamList, def.alasanSulamList) ||
      !areArraysEqual(rule.spekBibitList, def.spekBibitList)
    );
  });

  const isSortDiffFromDefault = sortCategories.some((cat, idx) => {
    const def = DEFAULT_SULAM_SORT_CATEGORIES[idx];
    return !def || cat.key !== def.key || cat.enabled !== def.enabled || cat.direction !== def.direction;
  });

  return {
    isCustomized: Boolean(isRulesDiffFromDefault || isSortDiffFromDefault || obj.isCustomized === true),
    priorities,
    sortCategories,
  };
}

export function hasTierRuleCriteria(rule?: SulamPriorityTierRule | null): boolean {
  if (!rule) return false;
  return (
    rule.umurMin !== null ||
    rule.umurMax !== null ||
    rule.alasanSulamList.length > 0 ||
    rule.spekBibitList.length > 0
  );
}

function extractCanonicalAlasanKeys(rawAlasan?: string | null): Set<string> {
  const keys = new Set<string>();
  const raw = (rawAlasan || '').trim().toLowerCase();
  if (!raw || raw === '-') return keys;

  keys.add(raw);

  const hasPhytoptora = raw.includes('phytoptora') || raw.includes('phytophthora');
  const hasDickeya = raw.includes('dickeya');
  if (hasPhytoptora) keys.add('mati phytoptora');
  if (hasDickeya) keys.add('mati dickeya');

  if (
    raw.includes('kering') ||
    (!hasPhytoptora && !hasDickeya && (raw.includes('mati') || raw.includes('ganti')))
  ) {
    keys.add('mati kering');
  }
  if (raw.includes('kerdil') || raw.includes('akar')) {
    keys.add('tanaman kerdil/masalah akar');
  }
  if (raw.includes('cabang')) {
    keys.add('tanaman cabang');
  }
  if (raw.includes('populasi')) {
    keys.add('pemenuhan populasi');
  }
  return keys;
}

/**
 * Evaluate whether a row satisfies all active criteria of a single Priority tier rule.
 */
export function matchesSulamPriorityRule(
  row: {
    umurForcingNum?: number | null;
    keteranganMati?: string | null;
    spekBibit?: string | null;
  },
  rule?: SulamPriorityTierRule | null
): boolean {
  if (!rule || !hasTierRuleCriteria(rule)) return false;

  if (rule.umurMin !== null && rule.umurMax !== null) {
    const u = row.umurForcingNum;
    if (u === null || u === undefined || !Number.isFinite(u)) return false;
    const rounded = Math.round(u);
    const low = Math.min(rule.umurMin, rule.umurMax);
    const high = Math.max(rule.umurMin, rule.umurMax);
    if (rounded < low || rounded > high) return false;
  }

  if (rule.alasanSulamList.length > 0) {
    const alasanKeys = extractCanonicalAlasanKeys(row.keteranganMati);
    if (alasanKeys.size === 0) return false;
    const allowedAlasan = new Set(rule.alasanSulamList.map((a) => a.trim().toLowerCase()));
    let hasMatch = false;
    for (const k of alasanKeys) {
      if (allowedAlasan.has(k)) {
        hasMatch = true;
        break;
      }
    }
    if (!hasMatch) return false;
  }

  if (rule.spekBibitList.length > 0) {
    const spek = normalizeSpekBibitLabel(row.spekBibit).toLowerCase();
    if (!spek || spek === '-') return false;
    const allowedSpek = new Set(
      rule.spekBibitList.map((s) => normalizeSpekBibitLabel(s).toLowerCase())
    );
    if (!allowedSpek.has(spek)) return false;
  }

  return true;
}

/**
 * Assign Priority '1'..'5' or '-' by evaluating Prioritas 1 -> 5 sequentially.
 */
export function computeSulamRowPrioritas(
  row: {
    umurForcingNum?: number | null;
    keteranganMati?: string | null;
    spekBibit?: string | null;
  },
  settings?: SulamPrioritySettings | null
): SulamPrioritas {
  const rules =
    settings && Array.isArray(settings.priorities) && settings.priorities.length > 0
      ? settings.priorities
      : getDefaultSulamPriorityRules();

  for (const rule of rules) {
    if (matchesSulamPriorityRule(row, rule)) {
      return rule.priority;
    }
  }
  return '-';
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

const SULAM_PRIO_ORDER: Record<string, number> = {
  '1': 1,
  '2': 2,
  '3': 3,
  '4': 4,
  '5': 5,
  '-': 6,
  '': 7,
};

/**
 * Default Priority 1-5 + Category Sort comparator for List Sulam rows.
 */
export function compareSulamPriorityRows(
  a: {
    lokasi?: string | null;
    prioritas?: string | null;
    umurForcingNum?: number | null;
    keteranganMati?: string | null;
    spekBibit?: string | null;
  },
  b: {
    lokasi?: string | null;
    prioritas?: string | null;
    umurForcingNum?: number | null;
    keteranganMati?: string | null;
    spekBibit?: string | null;
  },
  settings?: SulamPrioritySettings | null
): number {
  const prioA = a.prioritas || computeSulamRowPrioritas(a, settings);
  const prioB = b.prioritas || computeSulamRowPrioritas(b, settings);
  const rankA = SULAM_PRIO_ORDER[prioA] ?? 99;
  const rankB = SULAM_PRIO_ORDER[prioB] ?? 99;
  if (rankA !== rankB) return rankA - rankB;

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
