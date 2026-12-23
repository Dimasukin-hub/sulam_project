import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { encryptPassword, requireAuthenticatedUser, setSessionCookie } from '@/lib/auth';
import { sanitizeAllowedMenus } from '@/lib/menuAccess';

export async function PUT(req: Request) {
  try {
    const auth = await requireAuthenticatedUser(req);
    if (!auth.user) return auth.response;

    const body = await req.json();
    const { name, email, password, avatar } = body;

    const updateData: any = {};
    if (name && name.trim()) updateData.name = name.trim();
    if (email && email.trim()) updateData.email = email.trim();
    if (password && String(password).trim()) {
      const cleanPassword = String(password).trim();
      if (cleanPassword.length < 8) {
        return NextResponse.json(
          { success: false, message: 'Password minimal 8 karakter.' },
          { status: 400 }
        );
      }
      updateData.password = encryptPassword(cleanPassword);
    }
    if (avatar !== undefined) updateData.avatar = avatar;

    const user = await prisma.user.update({
      where: { id: auth.user.id },
      data: updateData,
    });

    const authData = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      wilayah: (user as any).wilayah || null,
      avatar: user.avatar || null,
      allowedMenus: sanitizeAllowedMenus((user as any).allowedMenus),
    };

    const response = NextResponse.json({
      success: true,
      message: 'Profil berhasil diperbarui.',
      user: authData,
    });

    setSessionCookie(response, authData, req);

    return response;
  } catch (error: any) {
    console.error('Error updating profile:', error);
    return NextResponse.json(
      { success: false, message: error.message || 'Gagal memperbarui profil.' },
      { status: 500 }
    );
  }
}
