import { NextRequest, NextResponse } from 'next/server';
import { requireAuthenticatedUser } from '@/lib/auth';
import {
  isAuthorizedForSulamForm,
  resolveSulamSessionActor,
} from '@/lib/sulamFormSync';
import {
  loadSulamPrioritySettings,
  resetSulamPrioritySettings,
  saveSulamPrioritySettings,
} from '@/lib/sulamPriorityConfigServer';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(request: NextRequest) {
  const auth = await requireAuthenticatedUser(request);
  if (!auth.user) return auth.response;

  try {
    const settings = await loadSulamPrioritySettings();
    return NextResponse.json({
      success: true,
      data: settings,
    });
  } catch (error: any) {
    console.error('Error in GET /api/sulam/priority-config:', error);
    return NextResponse.json(
      { success: false, message: 'Gagal memuat konfigurasi Atur Prioritas Sulam.' },
      { status: 500 }
    );
  }
}

export async function PUT(request: NextRequest) {
  const auth = await requireAuthenticatedUser(request);
  if (!auth.user) return auth.response;

  const { allowed } = await isAuthorizedForSulamForm(
    request,
    'monitor_sulam',
    ['admin', 'super_admin', 'user_planting', 'user_wilayah', 'kepala_wilayah', 'user'],
    null,
    'create'
  );
  if (!allowed) {
    return NextResponse.json(
      { success: false, message: 'Akses ditolak. Akun View Only tidak dapat mengubah Atur Prioritas.' },
      { status: 403 }
    );
  }

  try {
    const [body, actor] = await Promise.all([request.json(), resolveSulamSessionActor(request)]);
    const settings = await saveSulamPrioritySettings(body, actor?.displayName);
    return NextResponse.json({
      success: true,
      message: 'Pengaturan Atur Prioritas berhasil disimpan.',
      data: settings,
    });
  } catch (error: any) {
    console.error('Error in PUT /api/sulam/priority-config:', error);
    return NextResponse.json(
      { success: false, message: 'Gagal menyimpan pengaturan Atur Prioritas.' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const auth = await requireAuthenticatedUser(request);
  if (!auth.user) return auth.response;

  const { allowed } = await isAuthorizedForSulamForm(
    request,
    'monitor_sulam',
    ['admin', 'super_admin', 'user_planting', 'user_wilayah', 'kepala_wilayah', 'user'],
    null,
    'create'
  );
  if (!allowed) {
    return NextResponse.json(
      { success: false, message: 'Akses ditolak. Akun View Only tidak dapat mereset Atur Prioritas.' },
      { status: 403 }
    );
  }

  try {
    const actor = await resolveSulamSessionActor(request);
    const settings = await resetSulamPrioritySettings(actor?.displayName);
    return NextResponse.json({
      success: true,
      message: 'Pengaturan Atur Prioritas dikembalikan ke default.',
      data: settings,
    });
  } catch (error: any) {
    console.error('Error in DELETE /api/sulam/priority-config:', error);
    return NextResponse.json(
      { success: false, message: 'Gagal mereset pengaturan Atur Prioritas.' },
      { status: 500 }
    );
  }
}

