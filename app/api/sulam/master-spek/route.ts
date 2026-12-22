import { NextRequest, NextResponse } from 'next/server';
import { requireAuthenticatedUser } from '@/lib/auth';
import { extractRecordId, verifySulamMasterDelete } from '@/lib/sulamFormSync';
import { prisma } from '@/lib/prisma';
import { syncAllSulamData } from '@/lib/sulamMasterSync';
import { verifySulamMasterWrite } from '@/lib/sulamUploadHelper';

export const dynamic = 'force-dynamic';

// GET: Ambil master data Spek Bibit Sulam (5 kolom)
export async function GET(request: NextRequest) {
  const auth = await requireAuthenticatedUser(request);
  if (!auth.user) return auth.response;

  try {
    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search')?.trim() || '';
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
    const limit = Math.max(1, Math.min(200, parseInt(searchParams.get('limit') || '50', 10)));
    const skip = (page - 1) * limit;

    const where: any = {};
    if (search) {
      where.OR = [
        { spekBBSulamBtg: { contains: search, mode: 'insensitive' } },
        { spesifikasi: { contains: search, mode: 'insensitive' } },
        { keterangan: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [total, data] = await Promise.all([
      prisma.masterSpekBibitSulam.count({ where }),
      prisma.masterSpekBibitSulam.findMany({
        where,
        orderBy: [{ spekBBSulamBtg: 'asc' }],
        skip,
        take: limit,
      }),
    ]);

    return NextResponse.json({
      success: true,
      data,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    });
  } catch (error: any) {
    console.error('Error in GET /api/sulam/master-spek:', error);
    return NextResponse.json(
      { success: false, message: 'Gagal memuat master data spek bibit sulam.' },
      { status: 500 }
    );
  }
}

// POST: Tambah data Master Spek Bibit Sulam secara manual
export async function POST(request: NextRequest) {
  try {
    const auth = await verifySulamMasterWrite(request);
    if (!auth.authorized) {
      return NextResponse.json(
        { success: false, message: auth.message || 'Anda tidak memiliki izin menambah data.' },
        { status: auth.status || 403 }
      );
    }

    const body = await request.json();
    const spekName = String(body?.spekBBSulamBtg || '').trim();
    const cd = Math.max(0, Math.round(Number(body?.cd) || 0));
    const fuso = Math.max(0, Math.round(Number(body?.fuso) || 0));
    const spesifikasi = body?.spesifikasi ? String(body.spesifikasi).trim() : null;
    const keterangan = body?.keterangan ? String(body.keterangan).trim() : null;

    if (!spekName) {
      return NextResponse.json(
        { success: false, message: 'Nama Spek BB Sulam Btg wajib diisi.' },
        { status: 400 }
      );
    }
    if (cd <= 0) {
      return NextResponse.json(
        { success: false, message: 'Kapasitas CD harus lebih dari 0.' },
        { status: 400 }
      );
    }

    const duplicate = await prisma.masterSpekBibitSulam.findFirst({
      where: { spekBBSulamBtg: { equals: spekName, mode: 'insensitive' } },
    });
    if (duplicate) {
      return NextResponse.json(
        { success: false, message: `Spek "${spekName}" sudah terdaftar di Master Spek Bibit.` },
        { status: 400 }
      );
    }

    const created = await prisma.masterSpekBibitSulam.create({
      data: {
        spekBBSulamBtg: spekName,
        cd,
        fuso,
        spesifikasi,
        keterangan,
      },
    });

    await syncAllSulamData();

    return NextResponse.json({
      success: true,
      message: `Spek bibit "${spekName}" berhasil ditambahkan.`,
      data: created,
    });
  } catch (error: any) {
    console.error('Error in POST /api/sulam/master-spek:', error);
    return NextResponse.json(
      { success: false, message: 'Gagal menambahkan data master spek bibit sulam.' },
      { status: 500 }
    );
  }
}

// PUT: Edit data Master Spek Bibit Sulam secara manual
export async function PUT(request: NextRequest) {
  try {
    const auth = await verifySulamMasterWrite(request);
    if (!auth.authorized) {
      return NextResponse.json(
        { success: false, message: auth.message || 'Anda tidak memiliki izin mengubah data.' },
        { status: auth.status || 403 }
      );
    }

    const body = await request.json();
    const id = Number(body?.id);
    const spekName = String(body?.spekBBSulamBtg || '').trim();
    const cd = Math.max(0, Math.round(Number(body?.cd) || 0));
    const fuso = Math.max(0, Math.round(Number(body?.fuso) || 0));
    const spesifikasi = body?.spesifikasi ? String(body.spesifikasi).trim() : null;
    const keterangan = body?.keterangan ? String(body.keterangan).trim() : null;

    if (!id || isNaN(id)) {
      return NextResponse.json({ success: false, message: 'ID data spek tidak valid.' }, { status: 400 });
    }
    if (!spekName) {
      return NextResponse.json(
        { success: false, message: 'Nama Spek BB Sulam Btg wajib diisi.' },
        { status: 400 }
      );
    }
    if (cd <= 0) {
      return NextResponse.json(
        { success: false, message: 'Kapasitas CD harus lebih dari 0.' },
        { status: 400 }
      );
    }

    const existing = await prisma.masterSpekBibitSulam.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ success: false, message: 'Data master spek tidak ditemukan.' }, { status: 404 });
    }

    const duplicate = await prisma.masterSpekBibitSulam.findFirst({
      where: {
        id: { not: id },
        spekBBSulamBtg: { equals: spekName, mode: 'insensitive' },
      },
    });
    if (duplicate) {
      return NextResponse.json(
        { success: false, message: `Spek "${spekName}" sudah digunakan data lain.` },
        { status: 400 }
      );
    }

    const updated = await prisma.masterSpekBibitSulam.update({
      where: { id },
      data: {
        spekBBSulamBtg: spekName,
        cd,
        fuso,
        spesifikasi,
        keterangan,
      },
    });

    await syncAllSulamData();

    return NextResponse.json({
      success: true,
      message: `Spek bibit "${spekName}" berhasil diperbarui.`,
      data: updated,
    });
  } catch (error: any) {
    console.error('Error in PUT /api/sulam/master-spek:', error);
    return NextResponse.json(
      { success: false, message: 'Gagal memperbarui data master spek bibit sulam.' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const auth = await verifySulamMasterDelete(request);
    if (!auth.authorized) {
      return NextResponse.json(
        { success: false, message: auth.message || 'Anda tidak memiliki izin untuk menghapus data.' },
        { status: auth.status || 403 }
      );
    }

    const id = await extractRecordId(request);
    if (!id) {
      return NextResponse.json({ success: false, message: 'ID data tidak valid.' }, { status: 400 });
    }

    const existing = await prisma.masterSpekBibitSulam.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ success: false, message: 'Data master spek bibit tidak ditemukan.' }, { status: 404 });
    }

    await prisma.masterSpekBibitSulam.delete({ where: { id } });
    await syncAllSulamData();

    return NextResponse.json({ success: true, message: 'Data master spek bibit sulam berhasil dihapus.' });
  } catch (error: any) {
    console.error('Error in DELETE /api/sulam/master-spek:', error);
    return NextResponse.json(
      { success: false, message: 'Gagal menghapus data master spek bibit sulam: ' + (error?.message || 'Unknown error') },
      { status: 500 }
    );
  }
}

