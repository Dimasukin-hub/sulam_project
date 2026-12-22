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
          password: 'superadmin123',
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
          password: 'admin123',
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
          password: 'user123',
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
          password: 'wilayah123',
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
          password: 'fe123',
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
            password: mu.password,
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

  try {
    const created = await prisma.user.create({
      data: {
        name: cleanName,
        email: cleanEmail,
        password: data.password,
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

/**
 * Build a compact `ggf_session` cookie string that intentionally excludes large `avatar` data
 * (so Nginx/browsers never reject `Set-Cookie` headers with 502 / header-too-big errors)
 * while preserving `allowedMenus` as long as the cookie fits comfortably under 4 KB.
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
  };
  if (user.allowedMenus) {
    const withMenus = { ...base, allowedMenus: user.allowedMenus };
    const serialized = JSON.stringify(withMenus);
    if (encodeURIComponent(serialized).length <= 3200) {
      return serialized;
    }
  }
  return JSON.stringify(base);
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
 * Parse `ggf_session` cookie and verify the user against the database.
 * Returns `null` when the cookie is missing, malformed, or the user no longer exists.
 */
export async function getAuthenticatedUser(
  request: Request
): Promise<AuthenticatedSessionUser | null> {
  const cookieHeader = request.headers.get('cookie') || '';
  const match = cookieHeader.match(/(?:^|;\s*)ggf_session=([^;]+)/);
  if (!match) return null;

  let rawSession: any = null;
  try {
    rawSession = JSON.parse(decodeURIComponent(match[1]));
  } catch {
    return null;
  }
  if (!rawSession || typeof rawSession !== 'object') return null;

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

