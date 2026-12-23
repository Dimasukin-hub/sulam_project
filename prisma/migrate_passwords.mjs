import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';

const PASSWORD_ENC_PREFIX = 'enc:v1:';

function loadEnvFile(envPath) {
  if (!fs.existsSync(envPath)) return;
  const raw = fs.readFileSync(envPath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

function getSessionSecret() {
  const configured =
    process.env.SESSION_SECRET?.trim() || process.env.AUTH_SESSION_SECRET?.trim();
  if (configured) return configured;

  return crypto
    .createHmac('sha256', 'ggf-session-secret-fallback')
    .update(process.env.DATABASE_URL || 'ggf-local-dev-secret')
    .digest('hex');
}

function getPasswordEncryptionKey() {
  const configured = process.env.PASSWORD_ENCRYPTION_KEY?.trim();
  if (configured) {
    return crypto.createHash('sha256').update(configured, 'utf8').digest();
  }
  return crypto
    .createHmac('sha256', 'ggf-password-aes-v1')
    .update(getSessionSecret())
    .digest();
}

function encryptPassword(plain) {
  const key = getPasswordEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PASSWORD_ENC_PREFIX}${iv.toString('base64url')}:${tag.toString('base64url')}:${encrypted.toString('base64url')}`;
}

async function main() {
  loadEnvFile(path.join(process.cwd(), '.env'));
  const prisma = new PrismaClient();
  try {
    const users = await prisma.user.findMany({
      select: { id: true, password: true },
    });
    let migrated = 0;
    let alreadyEncrypted = 0;
    for (const u of users) {
      if (u.password && u.password.startsWith(PASSWORD_ENC_PREFIX)) {
        alreadyEncrypted++;
        continue;
      }
      if (u.password) {
        await prisma.user.update({
          where: { id: u.id },
          data: { password: encryptPassword(u.password) },
        });
        migrated++;
      }
    }
    console.log(
      JSON.stringify({ total: users.length, migrated, alreadyEncrypted })
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
