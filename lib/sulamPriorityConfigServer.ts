import { prisma } from '@/lib/prisma';
import {
  getDefaultSulamPrioritySettings,
  sanitizeSulamPrioritySettings,
  SulamPrioritySettings,
} from '@/lib/sulamPriorityConfig';

const DEFAULT_CONFIG_KEY = 'default';

async function readConfigRowJson(): Promise<string | null> {
  const delegate = (prisma as any).sulamPriorityConfig;
  if (delegate && typeof delegate.findUnique === 'function') {
    const row = await delegate.findUnique({ where: { configKey: DEFAULT_CONFIG_KEY } });
    return row?.rulesJson ?? null;
  }
  const rows = (await prisma.$queryRawUnsafe(
    'SELECT "rulesJson" FROM sulam."SulamPriorityConfig" WHERE "configKey" = $1 LIMIT 1',
    DEFAULT_CONFIG_KEY
  )) as Array<{ rulesJson?: string }>;
  return rows[0]?.rulesJson ?? null;
}

async function writeConfigRowJson(rulesJson: string, updatedBy?: string | null): Promise<void> {
  const delegate = (prisma as any).sulamPriorityConfig;
  if (delegate && typeof delegate.upsert === 'function') {
    await delegate.upsert({
      where: { configKey: DEFAULT_CONFIG_KEY },
      create: {
        configKey: DEFAULT_CONFIG_KEY,
        rulesJson,
        updatedBy: updatedBy || null,
      },
      update: {
        rulesJson,
        updatedBy: updatedBy || null,
      },
    });
    return;
  }
  await prisma.$executeRawUnsafe(
    `INSERT INTO sulam."SulamPriorityConfig" ("configKey", "rulesJson", "updatedBy", "createdAt", "updatedAt")
     VALUES ($1, $2, $3, NOW(), NOW())
     ON CONFLICT ("configKey")
     DO UPDATE SET "rulesJson" = EXCLUDED."rulesJson", "updatedBy" = EXCLUDED."updatedBy", "updatedAt" = NOW()`,
    DEFAULT_CONFIG_KEY,
    rulesJson,
    updatedBy || null
  );
}

/**
 * Load persisted Sulam UI Priority & Sort configuration from PostgreSQL (falling back to defaults).
 */
export async function loadSulamPrioritySettings(): Promise<SulamPrioritySettings> {
  try {
    const rulesJson = await readConfigRowJson();
    if (!rulesJson) {
      return getDefaultSulamPrioritySettings();
    }
    const parsed = JSON.parse(rulesJson);
    return sanitizeSulamPrioritySettings(parsed);
  } catch (err) {
    console.warn('[loadSulamPrioritySettings] Fallback to default settings:', err);
    return getDefaultSulamPrioritySettings();
  }
}

/**
 * Persist sanitized Sulam Priority & Sort configuration to PostgreSQL.
 */
export async function saveSulamPrioritySettings(
  rawSettings: unknown,
  updatedBy?: string | null
): Promise<SulamPrioritySettings> {
  const sanitized = sanitizeSulamPrioritySettings(rawSettings);
  await writeConfigRowJson(JSON.stringify(sanitized), updatedBy);
  return sanitized;
}

/**
 * Reset Sulam Priority & Sort configuration back to default rules.
 */
export async function resetSulamPrioritySettings(
  updatedBy?: string | null
): Promise<SulamPrioritySettings> {
  const defaults = getDefaultSulamPrioritySettings();
  await writeConfigRowJson(JSON.stringify(defaults), updatedBy);
  return defaults;
}

