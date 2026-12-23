import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import {
  encryptPassword,
  findUserByEmail,
  setSessionCookie,
  verifyUserPassword,
} from '@/lib/auth';
import {
  checkLoginRateLimit,
  clearLoginFailures,
  extractClientIp,
  recordLoginFailure,
} from '@/lib/rateLimit';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const identifier = String(body.email || body.username || body.identifier || '').trim();
    const password = body.password;

    if (!identifier || !password) {
      return NextResponse.json(
        { success: false, message: 'Username/Email dan password wajib diisi.' },
        { status: 400 }
      );
    }

    const clientIp = extractClientIp(req);
    const rateCheck = checkLoginRateLimit(clientIp, identifier);
    if (!rateCheck.allowed) {
      return NextResponse.json(
        { success: false, message: rateCheck.message },
        {
          status: 429,
          headers: rateCheck.retryAfterSeconds
            ? { 'Retry-After': String(rateCheck.retryAfterSeconds) }
            : undefined,
        }
      );
    }

    const user = await findUserByEmail(identifier);
    const pwCheck = user
      ? verifyUserPassword(user.password, String(password))
      : { valid: false, needsMigration: false };

    if (!user || !pwCheck.valid) {
      recordLoginFailure(clientIp, identifier);
      return NextResponse.json(
        { success: false, message: 'Username/Email atau password salah' },
        { status: 401 }
      );
    }

    if (pwCheck.needsMigration && typeof user.id === 'number' && user.id > 0) {
      await prisma.user
        .update({
          where: { id: user.id },
          data: { password: encryptPassword(String(password)) },
        })
        .catch(() => null);
    }

    clearLoginFailures(clientIp, identifier);

    // Return user info (tanpa password)
    const authData = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      wilayah: (user as any).wilayah || null,
      avatar: (user as any).avatar || null,
      allowedMenus: (user as any).allowedMenus || null,
    };

    const response = NextResponse.json({
      success: true,
      message: 'Login berhasil.',
      user: authData,
    });

    // Set cookie ringkas + tersegel HMAC & HttpOnly (tanpa avatar agar tidak melebihi batas header Nginx/browser)
    setSessionCookie(response, authData, req);

    return response;
  } catch (error: any) {
    console.error('Error in login API:', error);
    return NextResponse.json(
      { success: false, message: 'Terjadi kesalahan pada server.' },
      { status: 500 }
    );
  }
}
