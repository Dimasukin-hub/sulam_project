import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { extractSessionRole } from '@/lib/sulamRoleHelper';
import {
  extractRecordId,
  isAuthorizedForSulamForm,
  resolveSulamSessionActor,
  resolveSulamSpekRit,
  syncListSulamTable,
} from '@/lib/sulamFormSync';
import { canEditMenu } from '@/lib/menuAccess';

export const dynamic = 'force-dynamic';

// Helper untuk format nomor tiket SLM-YYYYMM-XXXX
async function generateNomorTiket(): Promise<string> {
  const now = new Date();
  const yearMonth = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
  const prefix = `SLM-${yearMonth}-`;

  const lastTicket = await prisma.formTiketOrderSulam.findFirst({
    where: { nomorTiket: { startsWith: prefix } },
    orderBy: { id: 'desc' },
  });

  let nextNum = 1;
  if (lastTicket && lastTicket.nomorTiket) {
    const parts = lastTicket.nomorTiket.split('-');
    const lastNum = parseInt(parts[2], 10);
    if (!isNaN(lastNum)) nextNum = lastNum + 1;
  }

  return `${prefix}${String(nextNum).padStart(4, '0')}`;
}

// GET: Ambil daftar tiket order sulam (dengan pencarian, filter status, filter wilayah, & filter PIC approval)
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search')?.trim() || '';
    const status = searchParams.get('status')?.trim() || '';
    const wilayah = searchParams.get('wilayah')?.trim().toUpperCase() || '';
    const picRole = searchParams.get('picRole')?.trim().toLowerCase() || '';
    const picWilayah = searchParams.get('picWilayah')?.trim().toUpperCase() || '';
    const unapprovedOnly = searchParams.get('unapprovedOnly') !== 'false';
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
    const limit = Math.max(1, Math.min(200, parseInt(searchParams.get('limit') || '100', 10)));
    const skip = (page - 1) * limit;

    const whereConditions: any[] = [];
    if (search) {
      whereConditions.push({
        OR: [
          { nomorTiket: { contains: search, mode: 'insensitive' } },
          { lokasi: { contains: search, mode: 'insensitive' } },
          { pemohonName: { contains: search, mode: 'insensitive' } },
          { kelasBibit: { contains: search, mode: 'insensitive' } },
        ],
      });
    }
    if (status && status !== 'ALL') {
      whereConditions.push({ status });
    }
    if (wilayah && wilayah !== 'ALL') {
      whereConditions.push({ wilayah });
    }
    if (picRole && unapprovedOnly) {
      if (picRole === 'kasbun_wil') {
        whereConditions.push({ kasbunApprovedAt: null });
        if (picWilayah && picWilayah !== 'ALL') whereConditions.push({ wilayah: picWilayah });
      } else if (picRole === 'ka_div_wil') {
        whereConditions.push({ kaDivApprovedAt: null });
        if (picWilayah && picWilayah !== 'ALL') whereConditions.push({ wilayah: picWilayah });
      } else if (picRole === 'ka_bag_planting_pg') {
        whereConditions.push({ kaBagPlantingApprovedAt: null });
      } else if (picRole === 'manager_pm') {
        whereConditions.push({ managerPmApprovedAt: null });
      }
    }

    const where = whereConditions.length > 0 ? { AND: whereConditions } : {};

    const [total, data, allStatuses, totalCount, picUsers] = await Promise.all([
      prisma.formTiketOrderSulam.count({ where }),
      prisma.formTiketOrderSulam.findMany({
        where,
        orderBy: { id: 'desc' },
        skip,
        take: limit,
      }),
      prisma.formTiketOrderSulam.groupBy({
        by: ['status'],
        _count: { id: true },
      }),
      prisma.formTiketOrderSulam.count(),
      prisma.user.findMany({
        where: {
          role: { in: ['kasbun_wil', 'ka_div_wil', 'ka_bag_planting_pg', 'manager_pm'] },
        },
        select: { id: true, name: true, email: true, role: true, wilayah: true },
        orderBy: [{ role: 'asc' }, { wilayah: 'asc' }, { name: 'asc' }],
      }),
    ]);

    const stats = {
      total: totalCount,
      diajukan: allStatuses.find((s) => s.status === 'DIAJUKAN')?._count.id || 0,
      prosesApproval: allStatuses.find((s) => s.status === 'PROSES_APPROVAL')?._count.id || 0,
      approved: allStatuses.find((s) => s.status === 'APPROVED')?._count.id || 0,
    };

    return NextResponse.json({
      success: true,
      data,
      stats,
      picUsers: picUsers.map((u) => ({
        id: u.id,
        name: u.name,
        username: u.email,
        role: u.role,
        wilayah: u.wilayah ? u.wilayah.trim().toUpperCase() : null,
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    });
  } catch (error: any) {
    console.error('Error in GET /api/sulam/form-order:', error);
    return NextResponse.json(
      { success: false, message: 'Gagal memuat data formulir order sulam.' },
      { status: 500 }
    );
  }
}

// POST: Buat form order sulam baru oleh User Wilayah
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { lokasi, wilayah, usia, kelasBibit, ritFuso, ritCD, keterangan, pemohonName, pemohonRole } = body;

    const { allowed } = await isAuthorizedForSulamForm(
      request,
      'form_order_sulam',
      ['user_wilayah', 'user', 'admin', 'super_admin'],
      pemohonRole,
      'create'
    );
    if (!allowed) {
      return NextResponse.json(
        {
          success: false,
          message: 'Akses ditolak. Anda tidak memiliki hak akses mengajukan Form Order Sulam.',
        },
        { status: 403 }
      );
    }

    if (!lokasi || !lokasi.trim()) {
      return NextResponse.json(
        { success: false, message: 'Lokasi petak wajib dipilih!' },
        { status: 400 }
      );
    }

    if (!kelasBibit || !kelasBibit.trim()) {
      return NextResponse.json(
        { success: false, message: 'Kelas bibit wajib diisi!' },
        { status: 400 }
      );
    }

    const cleanLokasi = lokasi.trim().toUpperCase();
    const cleanWilayah = wilayah ? wilayah.trim().toUpperCase() : null;
    const nomorTiket = await generateNomorTiket();
    const nRitCD = Number(ritCD) || 0;
    const nRitFuso = Number(ritFuso) || 0;

    const created = await prisma.formTiketOrderSulam.create({
      data: {
        nomorTiket,
        lokasi: cleanLokasi,
        wilayah: cleanWilayah,
        usia: usia !== null && usia !== undefined ? Number(usia) : null,
        kelasBibit: kelasBibit.trim(),
        ritFuso: nRitFuso,
        ritCD: nRitCD,
        keterangan: keterangan?.trim() || null,
        status: 'DIAJUKAN',
        syncedToMasterOrder: false,
        pemohonName: pemohonName || 'User Wilayah',
        pemohonRole: pemohonRole || 'user_wilayah',
      },
    });

    return NextResponse.json({
      success: true,
      message: `Form Order Sulam ${nomorTiket} berhasil diajukan (Submitted) dan menunggu Approval berjenjang 4 level.`,
      data: created,
    });
  } catch (error: any) {
    console.error('Error in POST /api/sulam/form-order:', error);
    return NextResponse.json(
      { success: false, message: 'Gagal membuat tiket form order sulam.' },
      { status: 500 }
    );
  }
}

// PATCH: Approval bertingkat 4 level (Kasbun Wil -> Ka Div Wil -> Ka Bag Planting PG -> Manager PM)
export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const { id, level, catatan } = body;

    if (!id) {
      return NextResponse.json(
        { success: false, message: 'ID formulir wajib disertakan!' },
        { status: 400 }
      );
    }

    const actor = await resolveSulamSessionActor(request);
    if (!actor) {
      return NextResponse.json(
        { success: false, message: 'Sesi login tidak ditemukan. Silakan login ulang.' },
        { status: 401 }
      );
    }

    const hasApprovalEditAccess =
      actor.role === 'super_admin' ||
      actor.role === 'admin' ||
      canEditMenu(actor, 'sulam', 'approval_order');

    if (!hasApprovalEditAccess) {
      return NextResponse.json(
        { success: false, message: 'Akses ditolak. Anda tidak memiliki izin melakukan approval order sulam.' },
        { status: 403 }
      );
    }

    const existing = await prisma.formTiketOrderSulam.findUnique({ where: { id: Number(id) } });
    if (!existing) {
      return NextResponse.json(
        { success: false, message: 'Tiket order sulam tidak ditemukan.' },
        { status: 404 }
      );
    }

    let nextLevel: 1 | 2 | 3 | 4 | null = null;
    if (!existing.kasbunApprovedAt) nextLevel = 1;
    else if (!existing.kaDivApprovedAt) nextLevel = 2;
    else if (!existing.kaBagPlantingApprovedAt) nextLevel = 3;
    else if (!existing.managerPmApprovedAt) nextLevel = 4;

    if (!nextLevel) {
      return NextResponse.json(
        { success: false, message: `Tiket ${existing.nomorTiket} sudah disetujui penuh (Approved).` },
        { status: 400 }
      );
    }

    if (level !== undefined && Number(level) !== nextLevel) {
      return NextResponse.json(
        { success: false, message: `Approval harus berurutan. Saat ini menunggu persetujuan Level ${nextLevel}.` },
        { status: 400 }
      );
    }

    const isSuperOrAdmin = actor.role === 'super_admin' || actor.role === 'admin';
    const levelRoleMap: Record<1 | 2 | 3 | 4, string> = {
      1: 'kasbun_wil',
      2: 'ka_div_wil',
      3: 'ka_bag_planting_pg',
      4: 'manager_pm',
    };
    const levelLabelMap: Record<1 | 2 | 3 | 4, string> = {
      1: 'Kasbun Wil',
      2: 'Ka Div Wil',
      3: 'Ka Bag Planting PG',
      4: 'Manager PM',
    };
    const expectedRole = levelRoleMap[nextLevel];

    if (!isSuperOrAdmin && actor.role !== expectedRole) {
      return NextResponse.json(
        {
          success: false,
          message: `Akses ditolak. Approval tahap ${nextLevel} harus dilakukan oleh ${levelLabelMap[nextLevel]}.`,
        },
        { status: 403 }
      );
    }

    if (!isSuperOrAdmin && (nextLevel === 1 || nextLevel === 2) && actor.wilayah) {
      const ticketWil = (existing.wilayah || '').trim().toUpperCase();
      if (ticketWil && ticketWil !== actor.wilayah) {
        return NextResponse.json(
          {
            success: false,
            message: `Akses wilayah ditolak. Akun Anda bertugas di ${actor.wilayah}, sedangkan order ini untuk ${ticketWil}.`,
          },
          { status: 403 }
        );
      }
    }

    const now = new Date();
    const updateData: any = {
      catatan: catatan !== undefined ? catatan : existing.catatan,
    };

    if (nextLevel === 1) {
      updateData.kasbunApprovedByName = actor.displayName;
      updateData.kasbunApprovedAt = now;
      updateData.status = 'PROSES_APPROVAL';
    } else if (nextLevel === 2) {
      updateData.kaDivApprovedByName = actor.displayName;
      updateData.kaDivApprovedAt = now;
      updateData.status = 'PROSES_APPROVAL';
    } else if (nextLevel === 3) {
      updateData.kaBagPlantingApprovedByName = actor.displayName;
      updateData.kaBagPlantingApprovedAt = now;
      updateData.status = 'PROSES_APPROVAL';
    } else if (nextLevel === 4) {
      updateData.managerPmApprovedByName = actor.displayName;
      updateData.managerPmApprovedAt = now;
      updateData.approvedByName = actor.displayName;
      updateData.approvedAt = now;
      updateData.status = 'APPROVED';
    }

    const updated = await prisma.formTiketOrderSulam.update({
      where: { id: existing.id },
      data: updateData,
    });

    // Setelah Level 4 selesai (APPROVED), masukkan order ke MasterDataOrderSulam & sync Monitoring Sulam
    if (nextLevel === 4 && !existing.syncedToMasterOrder) {
      const { stdRitCD, stdRitFuso } = await resolveSulamSpekRit(updated.kelasBibit);
      const totalRit = (updated.ritCD || 0) + (updated.ritFuso || 0);
      const totalBatang = (updated.ritCD || 0) * stdRitCD + (updated.ritFuso || 0) * stdRitFuso;

      await prisma.masterDataOrderSulam.create({
        data: {
          lokasi: updated.lokasi.trim().toUpperCase(),
          wilayah: updated.wilayah ? updated.wilayah.trim().toUpperCase() : null,
          tanggalOrder: updated.createdAt,
          spekBibit: updated.kelasBibit.trim(),
          jumlah: totalBatang,
          rit: totalRit,
          keteranganProses: 'Proses',
        },
      });

      await prisma.formTiketOrderSulam.update({
        where: { id: updated.id },
        data: { syncedToMasterOrder: true },
      });

      await syncListSulamTable();
    }

    return NextResponse.json({
      success: true,
      message:
        nextLevel === 4
          ? `Tiket ${updated.nomorTiket} disetujui penuh (Approved) oleh ${levelLabelMap[4]} dan otomatis masuk ke Monitoring Sulam.`
          : `Tiket ${updated.nomorTiket} disetujui Level ${nextLevel} (${levelLabelMap[nextLevel]}).`,
      data: updated,
    });
  } catch (error: any) {
    console.error('Error in PATCH /api/sulam/form-order:', error);
    return NextResponse.json(
      { success: false, message: 'Gagal memperbarui status approval order sulam.' },
      { status: 500 }
    );
  }
}

// PUT: Edit data tiket Form Order Sulam dan sinkronkan ke MasterDataOrderSulam & ListSulam
export async function PUT(request: NextRequest) {
  try {
    const { allowed } = await isAuthorizedForSulamForm(
      request,
      'form_order_sulam',
      ['user_wilayah', 'user', 'admin', 'super_admin'],
      null,
      'edit'
    );
    if (!allowed) {
      return NextResponse.json(
        { success: false, message: 'Akses ditolak untuk mengubah Form Order Sulam.' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const { id, lokasi, wilayah, usia, kelasBibit, ritFuso, ritCD, keterangan } = body;

    if (!id) {
      return NextResponse.json({ success: false, message: 'ID tiket wajib disertakan!' }, { status: 400 });
    }
    if (!lokasi || !String(lokasi).trim()) {
      return NextResponse.json({ success: false, message: 'Lokasi wajib dipilih!' }, { status: 400 });
    }
    if (!kelasBibit || !String(kelasBibit).trim()) {
      return NextResponse.json({ success: false, message: 'Kelas bibit wajib diisi!' }, { status: 400 });
    }

    const existing = await prisma.formTiketOrderSulam.findUnique({ where: { id: Number(id) } });
    if (!existing) {
      return NextResponse.json({ success: false, message: 'Tiket order sulam tidak ditemukan.' }, { status: 404 });
    }

    const cleanLokasi = String(lokasi).trim().toUpperCase();
    const cleanWilayah = wilayah ? String(wilayah).trim().toUpperCase() : null;
    const cleanKelas = String(kelasBibit).trim();
    const cleanKet = keterangan ? String(keterangan).trim() : null;
    const nRitCD = Math.max(0, Number(ritCD) || 0);
    const nRitFuso = Math.max(0, Number(ritFuso) || 0);

    const oldSpec = await resolveSulamSpekRit(existing.kelasBibit);
    const oldRit = (existing.ritCD || 0) + (existing.ritFuso || 0);
    const oldBtg = (existing.ritCD || 0) * oldSpec.stdRitCD + (existing.ritFuso || 0) * oldSpec.stdRitFuso;

    const newSpec = await resolveSulamSpekRit(cleanKelas);
    const newRit = nRitCD + nRitFuso;
    const newBtg = nRitCD * newSpec.stdRitCD + nRitFuso * newSpec.stdRitFuso;

    const updated = await prisma.formTiketOrderSulam.update({
      where: { id: existing.id },
      data: {
        lokasi: cleanLokasi,
        wilayah: cleanWilayah,
        usia: usia !== null && usia !== undefined ? Number(usia) : null,
        kelasBibit: cleanKelas,
        ritCD: nRitCD,
        ritFuso: nRitFuso,
        keterangan: cleanKet,
      },
    });

    // Sinkronkan ke MasterDataOrderSulam & ListSulam HANYA jika tiket sudah APPROVED / tersinkron
    if (existing.syncedToMasterOrder) {
      try {
        let masterRow = await prisma.masterDataOrderSulam.findFirst({
          where: {
            lokasi: existing.lokasi,
            rit: oldRit,
            jumlah: oldBtg,
            spekBibit: existing.kelasBibit,
          },
          orderBy: { id: 'desc' },
        });
        if (!masterRow) {
          masterRow = await prisma.masterDataOrderSulam.findFirst({
            where: { lokasi: existing.lokasi, rit: oldRit, jumlah: oldBtg },
            orderBy: { id: 'desc' },
          });
        }
        if (masterRow) {
          await prisma.masterDataOrderSulam.update({
            where: { id: masterRow.id },
            data: {
              lokasi: cleanLokasi,
              wilayah: cleanWilayah,
              spekBibit: cleanKelas,
              rit: newRit,
              jumlah: newBtg,
              keteranganProses: masterRow.keteranganProses || 'Proses',
            },
          });
        } else {
          await prisma.masterDataOrderSulam.create({
            data: {
              lokasi: cleanLokasi,
              wilayah: cleanWilayah,
              tanggalOrder: existing.createdAt,
              spekBibit: cleanKelas,
              jumlah: newBtg,
              rit: newRit,
              keteranganProses: 'Proses',
            },
          });
        }
      } catch (e) {
        console.warn('Sync edit to MasterDataOrderSulam error:', e);
      }

      // Sinkronkan penuh ke ListSulam
      try {
        await syncListSulamTable();
      } catch (e) {
        console.warn('Sync edit to ListSulam error:', e);
      }
    }

    return NextResponse.json({
      success: true,
      message: `Tiket ${updated.nomorTiket} berhasil diperbarui.`,
      data: updated,
    });
  } catch (error: any) {
    console.error('Error in PUT /api/sulam/form-order:', error);
    return NextResponse.json(
      { success: false, message: 'Gagal memperbarui tiket form order sulam.' },
      { status: 500 }
    );
  }
}

// DELETE: Hapus tiket Form Order Sulam dan sinkronkan ke MasterDataOrderSulam & ListSulam
export async function DELETE(request: NextRequest) {
  try {
    const { allowed } = await isAuthorizedForSulamForm(
      request,
      'form_order_sulam',
      ['user_wilayah', 'user', 'admin', 'super_admin'],
      null,
      'delete'
    );
    if (!allowed) {
      return NextResponse.json(
        { success: false, message: 'Akses ditolak untuk menghapus Form Order Sulam.' },
        { status: 403 }
      );
    }

    const id = await extractRecordId(request);
    if (!id) {
      return NextResponse.json({ success: false, message: 'ID tiket wajib disertakan!' }, { status: 400 });
    }

    const existing = await prisma.formTiketOrderSulam.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ success: false, message: 'Tiket order sulam tidak ditemukan.' }, { status: 404 });
    }

    const oldSpec = await resolveSulamSpekRit(existing.kelasBibit);
    const oldRit = (existing.ritCD || 0) + (existing.ritFuso || 0);
    const oldBtg = (existing.ritCD || 0) * oldSpec.stdRitCD + (existing.ritFuso || 0) * oldSpec.stdRitFuso;

    await prisma.formTiketOrderSulam.delete({ where: { id } });

    if (existing.syncedToMasterOrder) {
      try {
        let masterRow = await prisma.masterDataOrderSulam.findFirst({
          where: {
            lokasi: existing.lokasi,
            rit: oldRit,
            jumlah: oldBtg,
            spekBibit: existing.kelasBibit,
          },
          orderBy: { id: 'desc' },
        });
        if (!masterRow) {
          masterRow = await prisma.masterDataOrderSulam.findFirst({
            where: { lokasi: existing.lokasi, rit: oldRit, jumlah: oldBtg },
            orderBy: { id: 'desc' },
          });
        }
        if (masterRow) {
          await prisma.masterDataOrderSulam.delete({ where: { id: masterRow.id } });
        }
      } catch (e) {
        console.warn('Sync delete to MasterDataOrderSulam error:', e);
      }

      try {
        await syncListSulamTable();
      } catch (e) {
        console.warn('Sync delete to ListSulam error:', e);
      }
    }

    return NextResponse.json({
      success: true,
      message: `Tiket ${existing.nomorTiket} berhasil dihapus dan data Master Order serta ListSulam telah disinkronkan.`,
    });
  } catch (error: any) {
    console.error('Error in DELETE /api/sulam/form-order:', error);
    return NextResponse.json(
      { success: false, message: 'Gagal menghapus tiket form order sulam.' },
      { status: 500 }
    );
  }
}

