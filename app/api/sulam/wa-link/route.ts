import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { resolveTargetUserForWaToken } from '@/lib/sulamWhatsapp';

export const dynamic = 'force-dynamic';

const ROLE_DISPLAY_LABEL: Record<string, string> = {
  kasbun_wil: 'Kasbun Wilayah',
  kepala_wilayah: 'Kepala Wilayah (Ka Wil)',
  ka_bag_planting_pg: 'Ka Bag Planting PG',
  manajer_fm: 'Manager FM',
  manajer_fe: 'Manager FM',
};

/**
 * POST /api/sulam/wa-link
 * Resolves a permanent, reusable WhatsApp deep-link token (never expires and stays
 * accessible regardless of approval/revision/rejection status), signs the browser in
 * as the matching User account from Manajemen User, and returns the redirect URL.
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

    const isElDoc = String((tokenRow as any).docType || 'ORDER').toUpperCase() === 'EL';
    const ticketRow =
      tokenRow.targetRole === 'kasbun_wil'
        ? isElDoc
          ? await prisma.formExceptionLetterSulam.findUnique({
              where: { id: tokenRow.ticketId },
              select: { pemohonName: true, wilayah: true },
            })
          : await prisma.formTiketOrderSulam.findUnique({
              where: { id: tokenRow.ticketId },
              select: { pemohonName: true, wilayah: true },
            })
        : null;

    // Cari akun target secara langsung dari tabel User (otomatis aktif saat dibuat di Manajemen User)
    const targetUser = await resolveTargetUserForWaToken(
      tokenRow.targetRole,
      tokenRow.targetWilayah || ticketRow?.wilayah,
      ticketRow?.pemohonName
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

    // Catat akses untuk audit tanpa memblokir penggunaan ulang (link permanen tanpa batas waktu / jumlah klik)
    await prisma.sulamWaApprovalToken
      .update({
        where: { id: tokenRow.id },
        data: {
          usedAt: tokenRow.usedAt ?? new Date(),
          usedByUserId: targetUser.id,
        },
      })
      .catch(() => null);

    const targetMenuPath =
      tokenRow.targetRole === 'kasbun_wil' ? '/sulam/form-order' : '/sulam/approval-order';
    const docQuery = isElDoc ? '&doc=el' : '';
    const redirectTo = `${targetMenuPath}?ticket=${encodeURIComponent(tokenRow.nomorTiket)}${docQuery}`;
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

