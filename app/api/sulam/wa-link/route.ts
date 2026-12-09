import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { resolveTargetUserForWaToken } from '@/lib/sulamWhatsapp';

export const dynamic = 'force-dynamic';

const ROLE_DISPLAY_LABEL: Record<string, string> = {
  kepala_wilayah: 'Kepala Wilayah (Ka Wil)',
  ka_bag_planting_pg: 'Ka Bag Planting PG',
  manajer_fe: 'Manager FE',
};

/**
 * POST /api/sulam/wa-link
 * Consumes a single-use WhatsApp approval token atomically, signs the browser in
 * as the corresponding User account from Manajemen User, and returns redirect URL.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    const token = String(body?.token || '').trim();

    if (!token) {
      return NextResponse.json(
        { success: false, code: 'TOKEN_MISSING', message: 'Token link WhatsApp tidak ditemukan.' },
        { status: 400 }
      );
    }

    const tokenRow = await prisma.sulamWaApprovalToken.findUnique({
      where: { token },
    });

    if (!tokenRow) {
      return NextResponse.json(
        { success: false, code: 'TOKEN_INVALID', message: 'Link approval tidak valid atau tidak ditemukan.' },
        { status: 404 }
      );
    }

    if (tokenRow.usedAt) {
      return NextResponse.json(
        {
          success: false,
          code: 'TOKEN_USED',
          message: 'Link WhatsApp ini sudah pernah digunakan (hanya berlaku 1x klik). Silakan masuk melalui halaman login.',
          nomorTiket: tokenRow.nomorTiket,
        },
        { status: 410 }
      );
    }

    // Cari akun target secara langsung dari tabel User (otomatis aktif saat dibuat di Manajemen User)
    const targetUser = await resolveTargetUserForWaToken(
      tokenRow.targetRole,
      tokenRow.targetWilayah
    );

    if (!targetUser) {
      const roleLabel = ROLE_DISPLAY_LABEL[tokenRow.targetRole] || tokenRow.targetRole;
      return NextResponse.json(
        {
          success: false,
          code: 'USER_NOT_FOUND',
          message: `Akun dengan role ${roleLabel} belum dibuat di menu Manajemen User. Silakan buat akun tersebut terlebih dahulu lalu buka kembali link ini.`,
          nomorTiket: tokenRow.nomorTiket,
        },
        { status: 409 }
      );
    }

    // Klaim token secara atomik agar strictly 1x klik (race-condition safe)
    const claimed = await prisma.sulamWaApprovalToken.updateMany({
      where: { id: tokenRow.id, usedAt: null },
      data: {
        usedAt: new Date(),
        usedByUserId: targetUser.id,
      },
    });

    if (claimed.count === 0) {
      return NextResponse.json(
        {
          success: false,
          code: 'TOKEN_USED',
          message: 'Link WhatsApp ini sudah pernah digunakan (hanya berlaku 1x klik). Silakan masuk melalui halaman login.',
          nomorTiket: tokenRow.nomorTiket,
        },
        { status: 410 }
      );
    }

    const redirectTo = `/sulam/approval-order?ticket=${encodeURIComponent(tokenRow.nomorTiket)}`;
    const response = NextResponse.json({
      success: true,
      user: targetUser,
      nomorTiket: tokenRow.nomorTiket,
      redirectTo,
    });

    response.cookies.set('ggf_session', JSON.stringify(targetUser), {
      httpOnly: false,
      path: '/',
      maxAge: 60 * 60 * 24 * 7, // 7 hari
    });

    return response;
  } catch (error: any) {
    console.error('Error in POST /api/sulam/wa-link:', error);
    return NextResponse.json(
      { success: false, code: 'SERVER_ERROR', message: 'Terjadi kesalahan saat memproses link WhatsApp.' },
      { status: 500 }
    );
  }
}

