import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { prisma } from './prisma';
import { AllowedMenusMap, sanitizeAllowedMenus } from './menuAccess';

export type UserRole =
  | 'super_admin'
  | 'admin'
  | 'user'
  | 'user_fe'
  | 'user_wilayah'
  | 'user_planting'
  | 'senior_manager'
  | 'kasie_tanam'
  | 'kasie_pembibitan'
  | 'kasie_transport_bibit'
  | 'mandor_transport_bibit'
  | 'kepala_bagian_fe'
  | 'manajer_fe'
  | 'manajer_fm'
  | 'manajer_osd'
  | 'kepala_wilayah';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  username?: string;
  role: UserRole;
  wilayah?: string | null;
  avatar?: string | null;
  allowedMenus?: AllowedMenusMap | null;
}

// Akun Default (Fallback & Quick Login)
export const DEFAULT_USERS: Array<AuthUser & { password: string }> = [
  {
    id: 0,
    name: 'Super Admin',
    email: 'superadmin',
    password: 'superadmin123',
    role: 'super_admin',
    avatar: null,
  },
  {
    id: 100,
    name: 'Super Admin GGF',
    email: 'superadmin@ggf.co.id',
    password: 'superadmin123',
    role: 'super_admin',
    avatar: null,
  },
  {
    id: 1,
    name: 'Admin FE',
    email: 'admin',
    password: 'admin123',
    role: 'admin',
    avatar: null,
  },
  {
    id: 2,
    name: 'Admin FE GGF',
    email: 'admin@ggf.co.id',
    password: 'admin123',
    role: 'admin',
    avatar: null,
  },
  {
    id: 3,
    name: 'user',
    email: 'user',
    password: 'user123',
    role: 'user',
    avatar: null,
  },
  {
    id: 4,
    name: 'User GGF',
    email: 'user@ggf.co.id',
    password: 'user123',
    role: 'user',
    avatar: null,
  },
  {
    id: 5,
    name: 'Mandor Wilayah',
    email: 'wilayah',
    password: 'wilayah123',
    role: 'user_wilayah',
    wilayah: 'AW01',
    avatar: null,
  },
  {
    id: 6,
    name: 'Verifikator FE',
    email: 'fe',
    password: 'fe123',
    role: 'user_fe',
    wilayah: null,
    avatar: null,
  },
  {
    id: 7,
    name: 'Kepala Bagian FE',
    email: 'kabag_fe',
    password: 'kabag123',
    role: 'kepala_bagian_fe',
    avatar: null,
  },
  {
    id: 8,
    name: 'Manajer FE',
    email: 'manajer_fe',
    password: 'manajer123',
    role: 'manajer_fe',
    avatar: null,
  },
  {
    id: 9,
    name: 'Manajer FM',
    email: 'manajer_fm',
    password: 'manajer123',
    role: 'manajer_fm',
    avatar: null,
  },
  {
    id: 10,
    name: 'Manajer OSD',
    email: 'manajer_osd',
    password: 'manajer123',
    role: 'manajer_osd',
    avatar: null,
  },
  {
    id: 11,
    name: 'Kepala Wilayah',
    email: 'kawil',
    password: 'kawil123',
    role: 'kepala_wilayah',
    wilayah: 'AW03',
    avatar: null,
  },
];

let hasSeededUsers = false;

export async function ensureDefaultUsersInDb() {
  if (hasSeededUsers) return;
  try {
    const superAdminUser = await prisma.user.findFirst({
      where: {
        OR: [
          { email: 'superadmin' },
          { email: 'superadmin@ggf.co.id' },
          { name: 'superadmin' },
          { name: 'Super Admin' },
        ],
      },
    });

    if (!superAdminUser) {
      await prisma.user.create({
        data: {
          name: 'Super Admin',
          email: 'superadmin',
          password: encryptPassword('superadmin123'),
          role: 'super_admin',
        },
      });
    }

    const adminUser = await prisma.user.findFirst({
      where: {
        OR: [
          { email: 'admin' },
          { email: 'admin@ggf.co.id' },
          { name: 'admin' },
        ],
      },
    });

    if (!adminUser) {
      await prisma.user.create({
        data: {
          name: 'admin',
          email: 'admin',
          password: encryptPassword('admin123'),
          role: 'admin',
        },
      });
    }

    const regUser = await prisma.user.findFirst({
      where: {
        OR: [
          { email: 'user' },
          { email: 'user@ggf.co.id' },
          { name: 'user' },
        ],
      },
    });

    if (!regUser) {
      await prisma.user.create({
        data: {
          name: 'user',
          email: 'user',
          password: encryptPassword('user123'),
          role: 'user',
        },
      });
    }

    const wilayahUser = await prisma.user.findFirst({
      where: {
        OR: [{ email: 'wilayah' }, { name: 'User Wilayah' }],
      },
    });
    if (!wilayahUser) {
      await prisma.user.create({
        data: {
          name: 'User Wilayah',
          email: 'wilayah',
          password: encryptPassword('wilayah123'),
          role: 'user_wilayah',
        },
      });
    }

    const feUser = await prisma.user.findFirst({
      where: {
        OR: [{ email: 'fe' }, { name: 'User FE' }],
      },
    });
    if (!feUser) {
      await prisma.user.create({
        data: {
          name: 'User FE',
          email: 'fe',
          password: encryptPassword('fe123'),
          role: 'user_fe',
        },
      });
    }

    const managementUsers = [
      { name: 'Kepala Bagian FE', email: 'kabag_fe', password: 'kabag123', role: 'kepala_bagian_fe' },
      { name: 'Manajer FE', email: 'manajer_fe', password: 'manajer123', role: 'manajer_fe' },
      { name: 'Manajer FM', email: 'manajer_fm', password: 'manajer123', role: 'manajer_fm' },
      { name: 'Manajer OSD', email: 'manajer_osd', password: 'manajer123', role: 'manajer_osd' },
      { name: 'Kepala Wilayah', email: 'kawil', password: 'kawil123', role: 'kepala_wilayah' },
    ];

    for (const mu of managementUsers) {
      const existing = await prisma.user.findFirst({
        where: {
          OR: [{ email: mu.email }, { name: mu.name }],
        },
      });
      if (!existing) {
        await prisma.user.create({
          data: {
            name: mu.name,
            email: mu.email,
            password: encryptPassword(mu.password),
            role: mu.role,
          },
        });
      }
    }

    hasSeededUsers = true;
  } catch (error) {
    console.warn('ensureDefaultUsersInDb warning:', error);
  }
}

export async function findUserByEmail(identifier: string) {
  const clean = identifier.toLowerCase().trim();
  await ensureDefaultUsersInDb();

  try {
    const user = await prisma.user.findFirst({
      where: {
        OR: [
          { email: { equals: clean, mode: 'insensitive' as const } },
          { name: { equals: clean, mode: 'insensitive' as const } },
          ...(clean === 'superadmin' ? [{ email: { equals: 'superadmin@ggf.co.id', mode: 'insensitive' as const } }] : []),
          ...(clean === 'admin' ? [{ email: { equals: 'admin@ggf.co.id', mode: 'insensitive' as const } }] : []),
          ...(clean === 'user' ? [{ email: { equals: 'user@ggf.co.id', mode: 'insensitive' as const } }] : []),
        ],
      },
    });

    if (user) {
      return {
        id: user.id,
        name: user.name,
        email: user.email,
        password: user.password,
        role: user.role as any,
        wilayah: (user as any).wilayah || null,
        avatar: (user as any).avatar || null,
        allowedMenus: sanitizeAllowedMenus((user as any).allowedMenus),
      };
    }
  } catch (error) {
    console.warn('Prisma DB error, falling back to in-memory users:', error);
  }

  // Fallback ke default users jika DB belum terisi
  const fallback = DEFAULT_USERS.find(
    (u) =>
      u.email.toLowerCase() === clean ||
      u.name.toLowerCase() === clean ||
      (clean === 'superadmin' && (u.email === 'superadmin@ggf.co.id' || u.email === 'superadmin')) ||
      (clean === 'admin' && (u.email === 'admin@ggf.co.id' || u.email === 'admin')) ||
      (clean === 'user' && (u.email === 'user@ggf.co.id' || u.email === 'user')) ||
      (clean === 'wilayah' && u.email === 'wilayah') ||
      (clean === 'fe' && u.email === 'fe')
  );
  return fallback || null;
}

export const findUserByIdentifier = findUserByEmail;

export async function createUser(data: {
  name: string;
  email: string;
  password: string;
  role: UserRole;
}) {
  const cleanEmail = data.email.toLowerCase().trim();
  const cleanName = data.name.trim();
  const encryptedPassword = encryptPassword(data.password);

  try {
    const created = await prisma.user.create({
      data: {
        name: cleanName,
        email: cleanEmail,
        password: encryptedPassword,
        role: data.role,
      },
    });
    return {
      id: created.id,
      name: created.name,
      email: created.email,
      role: created.role as any,
    };
  } catch (error) {
    console.warn('Prisma DB error in createUser, creating in-memory user:', error);
    const newUser = {
      id: Date.now(),
      name: cleanName,
      email: cleanEmail,
      password: data.password,
      role: data.role,
    };
    DEFAULT_USERS.push(newUser);
    return {
      id: newUser.id,
      name: newUser.name,
      email: newUser.email,
      role: newUser.role,
    };
  }
}

const SESSION_COOKIE_MAX_AGE = 60 * 60 * 24 * 7; // 7 hari
const PASSWORD_ENC_PREFIX = 'enc:v1:';
let hasWarnedMissingSecret = false;

function getSessionSecret(): string {
  const configured =
    process.env.SESSION_SECRET?.trim() || process.env.AUTH_SESSION_SECRET?.trim();
  if (configured) return configured;

  if (!hasWarnedMissingSecret) {
    hasWarnedMissingSecret = true;
    console.warn(
      '[SECURITY] SESSION_SECRET belum diset di .env. Gunakan SESSION_SECRET yang sama pada semua aplikasi.'
    );
  }
  return crypto
    .createHmac('sha256', 'ggf-session-secret-fallback')
    .update(process.env.DATABASE_URL || 'ggf-local-dev-secret')
    .digest('hex');
}

function getPasswordEncryptionKey(): Buffer {
  const configured = process.env.PASSWORD_ENCRYPTION_KEY?.trim();
  if (configured) {
    return crypto.createHash('sha256').update(configured, 'utf8').digest();
  }
  return crypto
    .createHmac('sha256', 'ggf-password-aes-v1')
    .update(getSessionSecret())
    .digest();
}

/**
 * Return `true` when a stored password string uses the `enc:v1:` AES-256-GCM envelope.
 */
export function isEncryptedPassword(stored: string | null | undefined): boolean {
  return typeof stored === 'string' && stored.startsWith(PASSWORD_ENC_PREFIX);
}

/**
 * Encrypt a plaintext password using AES-256-GCM (`enc:v1:<iv>:<tag>:<ciphertext>`).
 * Idempotent if the input is already encrypted.
 */
export function encryptPassword(plainOrEncrypted: string): string {
  if (!plainOrEncrypted || isEncryptedPassword(plainOrEncrypted)) {
    return plainOrEncrypted;
  }
  const key = getPasswordEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plainOrEncrypted, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PASSWORD_ENC_PREFIX}${iv.toString('base64url')}:${tag.toString('base64url')}:${encrypted.toString('base64url')}`;
}

/**
 * Decrypt an `enc:v1:` password for authorized verification or super-admin display.
 * Legacy unencrypted rows are returned unchanged for zero-downtime backward compatibility.
 */
export function decryptPassword(stored: string | null | undefined): string {
  if (!stored || typeof stored !== 'string') return '';
  if (!isEncryptedPassword(stored)) return stored;

  const parts = stored.slice(PASSWORD_ENC_PREFIX.length).split(':');
  if (parts.length !== 3) return '';

  try {
    const [ivB64, tagB64, ctB64] = parts;
    const key = getPasswordEncryptionKey();
    const iv = Buffer.from(ivB64, 'base64url');
    const tag = Buffer.from(tagB64, 'base64url');
    const ct = Buffer.from(ctB64, 'base64url');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ct), decipher.final()]).toString('utf8');
  } catch (err) {
    console.warn('[SECURITY] Gagal mendekripsi password (periksa SESSION_SECRET / PASSWORD_ENCRYPTION_KEY):', err);
    return '';
  }
}

/**
 * Verify a candidate login password against a stored (encrypted or legacy plaintext) password
 * using constant-time digest comparison, flagging legacy plaintext accounts for lazy migration.
 */
export function verifyUserPassword(
  stored: string | null | undefined,
  inputPassword: string
): { valid: boolean; needsMigration: boolean } {
  if (!stored || !inputPassword) {
    return { valid: false, needsMigration: false };
  }
  const encrypted = isEncryptedPassword(stored);
  const expected = encrypted ? decryptPassword(stored) : stored;
  if (!expected) {
    return { valid: false, needsMigration: false };
  }
  const expectedDigest = crypto.createHash('sha256').update(expected, 'utf8').digest();
  const inputDigest = crypto.createHash('sha256').update(inputPassword, 'utf8').digest();
  const valid = crypto.timingSafeEqual(expectedDigest, inputDigest);
  return { valid, needsMigration: valid && !encrypted };
}

/**
 * Encrypt all legacy plaintext `User.password` rows in PostgreSQL without altering login passwords.
 */
export async function migrateLegacyPlaintextPasswords(): Promise<{ total: number; migrated: number }> {
  const users = await prisma.user.findMany({
    select: { id: true, password: true },
  });
  let migrated = 0;
  for (const u of users) {
    if (u.password && !isEncryptedPassword(u.password)) {
      await prisma.user.update({
        where: { id: u.id },
        data: { password: encryptPassword(u.password) },
      });
      migrated++;
    }
  }
  return { total: users.length, migrated };
}

function signSessionPayload(payloadB64: string): string {
  return crypto
    .createHmac('sha256', getSessionSecret())
    .update(payloadB64)
    .digest('base64url');
}

/**
 * Build a signed, compact `ggf_session` cookie token (`<base64urlPayload>.<base64urlHmac>`)
 * that excludes large `avatar` data while preserving `allowedMenus` within cookie size limits.
 */
export function buildSessionCookieValue(user: {
  id: number;
  name: string;
  email: string;
  role: string;
  wilayah?: string | null;
  allowedMenus?: unknown;
}): string {
  const base = {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    wilayah: user.wilayah || null,
    iat: Math.floor(Date.now() / 1000),
  };

  let payloadJson = JSON.stringify(base);
  if (user.allowedMenus) {
    const withMenus = JSON.stringify({ ...base, allowedMenus: user.allowedMenus });
    if (Buffer.byteLength(withMenus, 'utf8') <= 2400) {
      payloadJson = withMenus;
    }
  }

  const payloadB64 = Buffer.from(payloadJson, 'utf8').toString('base64url');
  const sigB64 = signSessionPayload(payloadB64);
  return `${payloadB64}.${sigB64}`;
}

/**
 * Verify an HMAC-signed `ggf_session` cookie value and return the decoded payload, or `null` if forged/invalid.
 */
export function verifySessionCookieValue(rawCookieValue: string): Record<string, any> | null {
  if (!rawCookieValue || typeof rawCookieValue !== 'string') return null;

  let cleaned = rawCookieValue.trim();
  if (cleaned.includes('%')) {
    try {
      cleaned = decodeURIComponent(cleaned);
    } catch {
      return null;
    }
  }

  const dotIdx = cleaned.indexOf('.');
  if (dotIdx <= 0 || cleaned.indexOf('.', dotIdx + 1) !== -1) {
    return null;
  }

  const payloadB64 = cleaned.slice(0, dotIdx);
  const sigB64 = cleaned.slice(dotIdx + 1);
  if (!payloadB64 || !sigB64) return null;

  let actualSig: Buffer;
  let expectedSig: Buffer;
  try {
    actualSig = Buffer.from(sigB64, 'base64url');
    expectedSig = Buffer.from(signSessionPayload(payloadB64), 'base64url');
  } catch {
    return null;
  }

  if (actualSig.length === 0 || actualSig.length !== expectedSig.length) {
    return null;
  }
  if (!crypto.timingSafeEqual(actualSig, expectedSig)) {
    return null;
  }

  try {
    const decoded = Buffer.from(payloadB64, 'base64url').toString('utf8');
    const parsed = JSON.parse(decoded);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export function isHttpsRequest(req?: Request): boolean {
  if (!req) return process.env.NODE_ENV === 'production';
  const fwdProto = req.headers.get('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase();
  if (fwdProto) return fwdProto === 'https';
  return req.url.startsWith('https://');
}

/**
 * Attach a sealed `ggf_session` cookie (`HttpOnly`, `SameSite=Lax`, and `Secure` over HTTPS) to a response.
 */
export function setSessionCookie(
  response: NextResponse,
  user: {
    id: number;
    name: string;
    email: string;
    role: string;
    wilayah?: string | null;
    allowedMenus?: unknown;
  },
  req?: Request
): void {
  response.cookies.set('ggf_session', buildSessionCookieValue(user), {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttpsRequest(req),
    path: '/',
    maxAge: SESSION_COOKIE_MAX_AGE,
  });
}

export interface AuthenticatedSessionUser {
  id: number;
  name: string;
  email: string;
  role: string;
  wilayah: string | null;
  avatar: string | null;
  allowedMenus: AllowedMenusMap | null;
}

export type RequireAuthResult =
  | { user: AuthenticatedSessionUser; response?: never }
  | { user: null; response: NextResponse };

/**
 * Parse and HMAC-verify `ggf_session` cookie, then verify the user against the database.
 * Returns `null` when the cookie is missing, tampered/unsigned, or the user no longer exists.
 */
export async function getAuthenticatedUser(
  request: Request
): Promise<AuthenticatedSessionUser | null> {
  const cookieHeader = request.headers.get('cookie') || '';
  const match = cookieHeader.match(/(?:^|;\s*)ggf_session=([^;]+)/);
  if (!match) return null;

  const rawSession = verifySessionCookieValue(match[1]);
  if (!rawSession) return null;

  const rawId = typeof rawSession.id === 'number' && rawSession.id > 0 ? rawSession.id : null;
  const rawEmail =
    typeof rawSession.email === 'string' && rawSession.email.trim()
      ? rawSession.email.trim().toLowerCase()
      : typeof rawSession.name === 'string' && rawSession.name.trim()
      ? rawSession.name.trim().toLowerCase()
      : '';

  if (!rawId && !rawEmail) return null;

  const dbUser = await prisma.user.findFirst({
    where: rawId
      ? { id: rawId }
      : {
          OR: [
            { email: { equals: rawEmail, mode: 'insensitive' } },
            { name: { equals: rawEmail, mode: 'insensitive' } },
          ],
        },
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

  if (!dbUser) return null;

  return {
    id: dbUser.id,
    name: dbUser.name,
    email: dbUser.email,
    role: dbUser.role,
    wilayah: dbUser.wilayah || null,
    avatar: dbUser.avatar || null,
    allowedMenus: sanitizeAllowedMenus(dbUser.allowedMenus),
  };
}

/**
 * Require a verified authenticated session on API routes, returning `401 Unauthorized` otherwise.
 */
export async function requireAuthenticatedUser(request: Request): Promise<RequireAuthResult> {
  const user = await getAuthenticatedUser(request);
  if (!user) {
    return {
      user: null,
      response: NextResponse.json(
        { success: false, message: 'Sesi login tidak ditemukan atau tidak valid. Silakan login kembali.' },
        { status: 401 }
      ),
    };
  }
  return { user };
}

