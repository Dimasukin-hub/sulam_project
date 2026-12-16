import { getGorongGorongRoute, getLabitaRoute, getSulamRoute } from './portalRoutes';

export type PortalKey = 'labita' | 'gorong_gorong' | 'sulam';
export type MenuAccessLevel = 'edit' | 'view';

export interface PortalMenuPermissions {
  /** Exception on Manajemen User: allow editing Admin / Super Admin account details (not menu access). */
  canEditAdminAccounts?: boolean;
  /** Exception on Form Input / Forms: allow editing history transactions. */
  canEditTransactions?: boolean;
  /** Exception on Form Input / Forms: allow deleting history transactions. */
  canDeleteTransactions?: boolean;
}

export interface PortalAccessConfig {
  menus: string[];
  levels?: Record<string, MenuAccessLevel>;
  permissions?: PortalMenuPermissions;
}

export type PortalAccessEntry = string[] | PortalAccessConfig;
export type AllowedMenusMap = Partial<Record<PortalKey, PortalAccessEntry>>;

export interface PortalMenuOption {
  id: string;
  label: string;
}

export const VALID_USER_ROLES = [
  'super_admin',
  'admin',
  'user',
  'user_fe',
  'user_wilayah',
  'user_planting',
  'senior_manager',
  'kasie_tanam',
  'kasie_pembibitan',
  'kasie_transport_bibit',
  'mandor_transport_bibit',
  'kepala_bagian_fe',
  'manajer_fe',
  'manajer_fm',
  'manajer_osd',
  'kepala_wilayah',
  'kasbun_wil',
  'ka_bag_planting_pg',
] as const;

export const FIELD_WILAYAH_ROLES: string[] = [
  'kepala_wilayah',
  'user_wilayah',
  'user',
  'user_fe',
  'kasbun_wil',
  'kasie_tanam',
  'kasie_pembibitan',
  'kasie_transport_bibit',
  'mandor_transport_bibit',
];

export const SULAM_ONLY_ROLES: string[] = [
  'user_planting',
  'kasbun_wil',
  'ka_bag_planting_pg',
];

export const PORTAL_MENUS: Record<PortalKey, PortalMenuOption[]> = {
  labita: [
    { id: 'executive_summary', label: 'Executive Summary' },
    { id: 'pengolahan_lahan_bibit_tanam', label: 'Pengolahan Lahan' },
    { id: 'planting', label: 'Planting' },
    { id: 'user_management', label: 'Manajemen User' },
  ],
  gorong_gorong: [
    { id: 'monitor_gorong_gorong', label: 'Monitor Gorong-Gorong' },
    { id: 'control_board', label: 'Control Board' },
    { id: 'form_input', label: 'Form Input' },
    { id: 'master_data', label: 'Master Data' },
    { id: 'user_management', label: 'Manajemen User' },
  ],
  sulam: [
    { id: 'monitor_sulam', label: 'Monitoring Sulam' },
    { id: 'form_input', label: 'Form Input' },
    { id: 'approval_order', label: 'Approval Order' },
    { id: 'planting_monitoring', label: 'Planting Monitoring' },
    { id: 'master_data', label: 'Master Data' },
    { id: 'user_management', label: 'Manajemen User' },
  ],
};

export function normalizePortalKey(portal?: string | null): PortalKey {
  if (!portal) return 'gorong_gorong';
  const clean = portal.toLowerCase();
  if (clean.includes('labita')) return 'labita';
  if (clean.includes('sulam')) return 'sulam';
  return 'gorong_gorong';
}

export function normalizeMenuId(portal: PortalKey, menuId: string): string {
  if (portal === 'gorong_gorong' && menuId === 'order_wilayah') return 'form_input';
  if (portal === 'sulam' && menuId === 'master_data_sulam') return 'master_data';
  if (
    portal === 'sulam' &&
    (menuId === 'form_order_sulam' || menuId === 'form_drop_sulam' || menuId === 'form_realisasi_sulam')
  ) {
    return 'form_input';
  }
  return menuId;
}

export function extractPortalConfig(
  entry: PortalAccessEntry | unknown,
  portal: PortalKey
): PortalAccessConfig | null {
  if (!entry) return null;
  const validIds = new Set(PORTAL_MENUS[portal].map((m) => m.id));

  const cleanMenus = (rawMenus: unknown[]): string[] =>
    Array.from(
      new Set(
        rawMenus
          .filter((item): item is string => typeof item === 'string')
          .map((item) => normalizeMenuId(portal, item))
          .filter((item) => validIds.has(item))
      )
    );

  if (Array.isArray(entry)) {
    return { menus: cleanMenus(entry) };
  }

  if (typeof entry === 'object' && entry !== null) {
    const obj = entry as Record<string, unknown>;
    if (!Array.isArray(obj.menus)) return null;
    const menus = cleanMenus(obj.menus);
    const menuSet = new Set(menus);

    const levels: Record<string, MenuAccessLevel> = {};
    if (obj.levels && typeof obj.levels === 'object' && !Array.isArray(obj.levels)) {
      for (const [k, v] of Object.entries(obj.levels as Record<string, unknown>)) {
        const normKey = normalizeMenuId(portal, k);
        if (menuSet.has(normKey) && (v === 'edit' || v === 'view')) {
          levels[normKey] = v;
        }
      }
    }

    const permissions: PortalMenuPermissions = {};
    if (obj.permissions && typeof obj.permissions === 'object' && !Array.isArray(obj.permissions)) {
      const p = obj.permissions as Record<string, unknown>;
      if (typeof p.canEditAdminAccounts === 'boolean') permissions.canEditAdminAccounts = p.canEditAdminAccounts;
      if (typeof p.canEditTransactions === 'boolean') permissions.canEditTransactions = p.canEditTransactions;
      if (typeof p.canDeleteTransactions === 'boolean') permissions.canDeleteTransactions = p.canDeleteTransactions;
    }

    const res: PortalAccessConfig = { menus };
    if (Object.keys(levels).length > 0) res.levels = levels;
    if (Object.keys(permissions).length > 0) res.permissions = permissions;
    return res;
  }

  return null;
}

export function sanitizeAllowedMenus(raw: unknown): AllowedMenusMap | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const input = raw as Record<string, unknown>;
  const cleaned: AllowedMenusMap = {};
  const portals: PortalKey[] = ['labita', 'gorong_gorong', 'sulam'];

  for (const portal of portals) {
    if (input[portal] !== undefined) {
      const cfg = extractPortalConfig(input[portal], portal);
      if (cfg) {
        if (!cfg.levels && !cfg.permissions) {
          cleaned[portal] = cfg.menus;
        } else {
          cleaned[portal] = cfg;
        }
      }
    }
  }

  return Object.keys(cleaned).length > 0 ? cleaned : null;
}

export function getDefaultMenusForRole(role: string | null | undefined, portal: PortalKey): string[] {
  const r = (role || '').toLowerCase();
  if (portal === 'labita') {
    if (r === 'super_admin') {
      return ['executive_summary', 'pengolahan_lahan_bibit_tanam', 'planting', 'user_management'];
    }
    return [];
  }

  if (portal === 'gorong_gorong') {
    if (r === 'super_admin' || r === 'admin') {
      return ['monitor_gorong_gorong', 'control_board', 'form_input', 'master_data', 'user_management'];
    }
    if (['kepala_bagian_fe', 'manajer_fe', 'manajer_fm', 'manajer_osd'].includes(r)) {
      return ['monitor_gorong_gorong', 'control_board', 'form_input', 'master_data'];
    }
    if (r === 'kepala_wilayah') {
      return ['monitor_gorong_gorong', 'form_input', 'master_data'];
    }
    if (['user_fe', 'user_wilayah', 'user', 'user_planting'].includes(r)) {
      return ['form_input'];
    }
    return [];
  }

  // portal === 'sulam'
  if (r === 'super_admin' || r === 'admin') {
    return [
      'monitor_sulam',
      'form_input',
      'approval_order',
      'planting_monitoring',
      'master_data',
      'user_management',
    ];
  }
  if (['kasbun_wil', 'kepala_wilayah', 'ka_bag_planting_pg', 'manajer_fm', 'manajer_fe'].includes(r)) {
    return ['monitor_sulam', 'form_input', 'approval_order', 'planting_monitoring'];
  }
  if (r === 'user_wilayah' || r === 'user' || r === 'user_planting') {
    return ['form_input', 'planting_monitoring'];
  }
  return [];
}

export function getDefaultMenuLevelForRole(
  role: string | null | undefined,
  portal: PortalKey,
  menuId: string
): MenuAccessLevel {
  const r = (role || '').toLowerCase();
  const norm = normalizeMenuId(portal, menuId);
  if (r === 'super_admin' || r === 'admin') return 'edit';

  if (portal === 'gorong_gorong') {
    if (['kepala_bagian_fe', 'manajer_fe', 'manajer_fm', 'manajer_osd'].includes(r)) {
      return 'view';
    }
    if (r === 'kepala_wilayah') {
      return norm === 'form_input' ? 'edit' : 'view';
    }
    if (['user_fe', 'user_wilayah', 'user'].includes(r)) {
      return norm === 'form_input' ? 'edit' : 'view';
    }
    return 'view';
  }

  if (portal === 'sulam') {
    if (['kepala_wilayah', 'ka_bag_planting_pg', 'manajer_fm', 'manajer_fe'].includes(r)) {
      return norm === 'approval_order' || norm === 'form_input' ? 'edit' : 'view';
    }
    if (r === 'kasbun_wil') {
      return norm === 'form_input' ? 'edit' : 'view';
    }
    if (r === 'user_wilayah' || r === 'user' || r === 'user_planting') {
      return norm === 'form_input' ? 'edit' : 'view';
    }
    return 'view';
  }

  // labita
  return 'view';
}

export function getDefaultPortalPermissions(
  role: string | null | undefined,
  portal: PortalKey
): Required<PortalMenuPermissions> {
  const r = (role || '').toLowerCase();
  const canEditAdminAccounts = r === 'super_admin';
  const isAdm = r === 'super_admin' || r === 'admin';

  if (portal === 'gorong_gorong') {
    return {
      canEditAdminAccounts,
      canEditTransactions: isAdm,
      canDeleteTransactions: isAdm || r === 'kepala_wilayah',
    };
  }

  if (portal === 'sulam') {
    return {
      canEditAdminAccounts,
      canEditTransactions: isAdm,
      canDeleteTransactions: isAdm,
    };
  }

  // labita
  return {
    canEditAdminAccounts,
    canEditTransactions: isAdm,
    canDeleteTransactions: isAdm,
  };
}

export function hasCustomMenuOverride(
  user: { allowedMenus?: AllowedMenusMap | null } | null | undefined,
  portal: PortalKey
): boolean {
  return Boolean(user?.allowedMenus && extractPortalConfig(user.allowedMenus[portal], portal));
}

export function getEffectiveMenusForPortal(
  user: { role?: string | null; allowedMenus?: AllowedMenusMap | null } | null | undefined,
  portal: PortalKey
): string[] {
  if (!user) return [];
  const cfg = user.allowedMenus ? extractPortalConfig(user.allowedMenus[portal], portal) : null;
  if (cfg) {
    return cfg.menus;
  }
  return getDefaultMenusForRole(user.role, portal);
}

export function getEffectiveMenuLevelsForPortal(
  user: { role?: string | null; allowedMenus?: AllowedMenusMap | null } | null | undefined,
  portal: PortalKey
): Record<string, MenuAccessLevel> {
  if (!user) return {};
  const menus = getEffectiveMenusForPortal(user, portal);
  const cfg = user.allowedMenus ? extractPortalConfig(user.allowedMenus[portal], portal) : null;
  const levels: Record<string, MenuAccessLevel> = {};
  for (const menuId of menus) {
    const customLevel = cfg?.levels?.[menuId];
    levels[menuId] = customLevel === 'edit' || customLevel === 'view'
      ? customLevel
      : getDefaultMenuLevelForRole(user.role, portal, menuId);
  }
  return levels;
}

export function getMenuAccessLevel(
  user: { role?: string | null; allowedMenus?: AllowedMenusMap | null } | null | undefined,
  portal: PortalKey,
  menuId: string
): MenuAccessLevel | null {
  if (!user) return null;
  const normalized = normalizeMenuId(portal, menuId);
  const effectiveMenus = getEffectiveMenusForPortal(user, portal);
  if (!effectiveMenus.includes(normalized)) return null;
  const cfg = user.allowedMenus ? extractPortalConfig(user.allowedMenus[portal], portal) : null;
  const custom = cfg?.levels?.[normalized];
  if (custom === 'edit' || custom === 'view') return custom;
  return getDefaultMenuLevelForRole(user.role, portal, normalized);
}

export function canEditMenu(
  user: { role?: string | null; allowedMenus?: AllowedMenusMap | null } | null | undefined,
  portal: PortalKey,
  menuId: string
): boolean {
  return getMenuAccessLevel(user, portal, menuId) === 'edit';
}

export function isMenuViewOnly(
  user: { role?: string | null; allowedMenus?: AllowedMenusMap | null } | null | undefined,
  portal: PortalKey,
  menuId: string
): boolean {
  return getMenuAccessLevel(user, portal, menuId) === 'view';
}

export function getEffectivePortalPermissions(
  user: { role?: string | null; allowedMenus?: AllowedMenusMap | null } | null | undefined,
  portal: PortalKey
): Required<PortalMenuPermissions> {
  if (!user) {
    return { canEditAdminAccounts: false, canEditTransactions: false, canDeleteTransactions: false };
  }
  const defaults = getDefaultPortalPermissions(user.role, portal);
  const cfg = user.allowedMenus ? extractPortalConfig(user.allowedMenus[portal], portal) : null;
  const custom = cfg?.permissions || {};
  return {
    canEditAdminAccounts:
      typeof custom.canEditAdminAccounts === 'boolean' ? custom.canEditAdminAccounts : defaults.canEditAdminAccounts,
    canEditTransactions:
      typeof custom.canEditTransactions === 'boolean' ? custom.canEditTransactions : defaults.canEditTransactions,
    canDeleteTransactions:
      typeof custom.canDeleteTransactions === 'boolean' ? custom.canDeleteTransactions : defaults.canDeleteTransactions,
  };
}

export function hasMenuAccess(
  user: { role?: string | null; allowedMenus?: AllowedMenusMap | null } | null | undefined,
  portal: PortalKey,
  menuId: string
): boolean {
  if (!user) return false;
  const normalized = normalizeMenuId(portal, menuId);
  return getEffectiveMenusForPortal(user, portal).includes(normalized);
}

export function hasPortalAccess(
  user: { role?: string | null; allowedMenus?: AllowedMenusMap | null } | null | undefined,
  portal: PortalKey
): boolean {
  return getEffectiveMenusForPortal(user, portal).length > 0;
}

export function getMenuRouteForPortal(portal: PortalKey, menuId: string): string {
  const norm = normalizeMenuId(portal, menuId);
  if (portal === 'labita') return getLabitaRoute(norm);
  if (portal === 'sulam') return getSulamRoute(norm);
  return getGorongGorongRoute(norm);
}

export function getDefaultPortalRoute(
  user: { role?: string | null; allowedMenus?: AllowedMenusMap | null } | null | undefined,
  portal: PortalKey
): string | null {
  const effective = getEffectiveMenusForPortal(user, portal);
  if (effective.length === 0) return null;

  const ordered = PORTAL_MENUS[portal].map((m) => m.id).filter((id) => effective.includes(id));
  const first = ordered[0] || effective[0];
  return getMenuRouteForPortal(portal, first);
}

export function arraysHaveSameMembers(a: string[], b: string[]): boolean {
  const setA = new Set(a);
  const setB = new Set(b);
  if (setA.size !== setB.size) return false;
  for (const item of setA) {
    if (!setB.has(item)) return false;
  }
  return true;
}

export function portalConfigEqualsDefaults(
  role: string | null | undefined,
  portal: PortalKey,
  menus: string[],
  levels: Record<string, MenuAccessLevel>,
  permissions: PortalMenuPermissions
): boolean {
  const defaultMenus = getDefaultMenusForRole(role, portal);
  if (!arraysHaveSameMembers(menus, defaultMenus)) return false;

  for (const m of menus) {
    const defLevel = getDefaultMenuLevelForRole(role, portal, m);
    if ((levels[m] || defLevel) !== defLevel) return false;
  }

  const defPerms = getDefaultPortalPermissions(role, portal);
  const effEditAdmin = permissions.canEditAdminAccounts ?? defPerms.canEditAdminAccounts;
  const effEditTrx = permissions.canEditTransactions ?? defPerms.canEditTransactions;
  const effDelTrx = permissions.canDeleteTransactions ?? defPerms.canDeleteTransactions;

  return (
    effEditAdmin === defPerms.canEditAdminAccounts &&
    effEditTrx === defPerms.canEditTransactions &&
    effDelTrx === defPerms.canDeleteTransactions
  );
}
