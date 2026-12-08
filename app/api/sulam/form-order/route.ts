import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import {
  extractRecordId,
  isAuthorizedForSulamForm,
  resolveSulamSessionActor,
  resolveSulamSpekRit,
  syncListSulamTable,
} from '@/lib/sulamFormSync';
import { canEditMenu } from '@/lib/menuAccess';
import { parseSulamPeriodParams } from '@/lib/sulamClassOptions';

export const dynamic = 'force-dynamic';

// Helper untuk format nomor tiket SLM-YYYYMM-XXXX dengan increment berurutan
async function generateNomorTiketSequence(count = 1): Promise<string[]> {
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

  return Array.from({ length: count }, (_, idx) => `${prefix}${String(nextNum + idx).padStart(4, '0')}`);
}

async function removeTicketFromMasterOrderAndSync(existing: {
  lokasi: string;
  kelasBibit: string;
  ritCD: number | null;
  ritFuso: number | null;
  syncedToMasterOrder: boolean;
}) {
  if (!existing.syncedToMasterOrder) return;
  const oldSpec = await resolveSulamSpekRit(existing.kelasBibit);
  const oldRit = (existing.ritCD || 0) + (existing.ritFuso || 0);
  const oldBtg = (existing.ritCD || 0) * oldSpec.stdRitCD + (existing.ritFuso || 0) * oldSpec.stdRitFuso;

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
    console.warn('Remove from MasterDataOrderSulam error:', e);
  }

  try {
    await syncListSulamTable();
  } catch (e) {
    console.warn('Sync ListSulam after removal error:', e);
  }
}

async function insertTicketIntoMasterOrderAndSync(ticket: {
  id: number;
  lokasi: string;
  wilayah: string | null;
  createdAt: Date;
  kelasBibit: string;
  ritCD: number | null;
  ritFuso: number | null;
  keterangan: string | null;
}) {
  const cleanLok = ticket.lokasi.trim().toUpperCase();
  let resolvedWil = ticket.wilayah ? ticket.wilayah.trim().toUpperCase() : null;
  if (!resolvedWil) {
    const masterLok = await prisma.masterStatusLokasi.findUnique({
      where: { lokasi: cleanLok },
      select: { strucPlant: true },
    });
    resolvedWil = masterLok?.strucPlant ? masterLok.strucPlant.trim().toUpperCase() : null;
  }

  const { stdRitCD, stdRitFuso } = await resolveSulamSpekRit(ticket.kelasBibit);
  const totalRit = (ticket.ritCD || 0) + (ticket.ritFuso || 0);
  const totalBatang = (ticket.ritCD || 0) * stdRitCD + (ticket.ritFuso || 0) * stdRitFuso;

  await prisma.masterDataOrderSulam.create({
    data: {
      lokasi: cleanLok,
      wilayah: resolvedWil,
      tanggalOrder: ticket.createdAt,
      spekBibit: ticket.kelasBibit.trim(),
      jumlah: totalBatang,
      rit: totalRit,
      keteranganProses: 'Proses',
      keteranganMati: ticket.keterangan ? ticket.keterangan.trim() : null,
    },
  });

  await prisma.formTiketOrderSulam.update({
    where: { id: ticket.id },
    data: {
      syncedToMasterOrder: true,
      wilayah: resolvedWil || ticket.wilayah,
    },
  });

  await syncListSulamTable();
}

const APPROVAL_LEVEL_ROLE: Record<1 | 2 | 3, string> = {
  1: 'kepala_wilayah',
  2: 'ka_bag_planting_pg',
  3: 'manajer_fe',
};

const APPROVAL_LEVEL_LABEL: Record<1 | 2 | 3, string> = {
  1: 'Ka Wil',
  2: 'Ka Bag Planting PG',
  3: 'Manager FE',
};

// GET: Ambil daftar tiket order sulam (dengan periode tahun/bulan, pencarian, filter status, wilayah, & PIC approval)
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search')?.trim() || '';
    const status = searchParams.get('status')?.trim() || '';
    const wilayah = searchParams.get('wilayah')?.trim().toUpperCase() || '';
    const picRole = searchParams.get('picRole')?.trim().toLowerCase() || '';
    const picWilayah = searchParams.get('picWilayah')?.trim().toUpperCase() || '';
    const unapprovedOnly = searchParams.get('unapprovedOnly') !== 'false';
    const period = parseSulamPeriodParams(searchParams);
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
    const limit = Math.max(1, Math.min(200, parseInt(searchParams.get('limit') || '100', 10)));
    const skip = (page - 1) * limit;

    const periodConditions: any[] = [];
    if (period) {
      // Gunakan batas bulan WIB (UTC+7) untuk createdAt timestamp
      const wibOffsetMs = 7 * 60 * 60 * 1000;
      const startDate = new Date(Date.UTC(period.year, period.startMonth, 1, 0, 0, 0, 0) - wibOffsetMs);
      const endDate = new Date(Date.UTC(period.year, period.endMonth + 1, 0, 23, 59, 59, 999) - wibOffsetMs);
      periodConditions.push({ createdAt: { gte: startDate, lte: endDate } });
    }

    const whereConditions: any[] = [...periodConditions];
    if (search) {
      whereConditions.push({
        OR: [
          { nomorTiket: { contains: search, mode: 'insensitive' } },
          { lokasi: { contains: search, mode: 'insensitive' } },
          { pemohonName: { contains: search, mode: 'insensitive' } },
          { kelasBibit: { contains: search, mode: 'insensitive' } },
          { keterangan: { contains: search, mode: 'insensitive' } },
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
      if (picRole === 'kepala_wilayah') {
        whereConditions.push({ status: { notIn: ['DITOLAK', 'APPROVED', 'CLOSE'] } });
        whereConditions.push({ kaDivApprovedAt: null });
        if (picWilayah && picWilayah !== 'ALL') whereConditions.push({ wilayah: picWilayah });
      } else if (picRole === 'ka_bag_planting_pg') {
        whereConditions.push({ status: { notIn: ['DITOLAK', 'APPROVED', 'CLOSE'] } });
        whereConditions.push({ kaBagPlantingApprovedAt: null });
      } else if (picRole === 'manajer_fe') {
        // Manager FE masih perlu melihat tiket APPROVED yang belum diklik Mengetahui
        whereConditions.push({ status: { notIn: ['DITOLAK', 'CLOSE'] } });
        whereConditions.push({ managerPmApprovedAt: null });
      } else {
        whereConditions.push({ status: { notIn: ['DITOLAK', 'APPROVED', 'CLOSE'] } });
      }
    }

    const where = whereConditions.length > 0 ? { AND: whereConditions } : {};
    const statsWhere = periodConditions.length > 0 ? { AND: periodConditions } : {};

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
        where: statsWhere,
        _count: { id: true },
      }),
      prisma.formTiketOrderSulam.count({ where: statsWhere }),
      prisma.user.findMany({
        where: {
          role: { in: ['kepala_wilayah', 'ka_bag_planting_pg', 'manajer_fe'] },
        },
        select: { id: true, name: true, email: true, role: true, wilayah: true },
        orderBy: [{ role: 'asc' }, { wilayah: 'asc' }, { name: 'asc' }],
      }),
    ]);

    const stats = {
      total: totalCount,
      diajukan: allStatuses.find((s) => s.status === 'DIAJUKAN')?._count.id || 0,
      prosesApproval:
        (allStatuses.find((s) => s.status === 'PROSES_APPROVAL')?._count.id || 0) +
        (allStatuses.find((s) => s.status === 'REVISI')?._count.id || 0),
      approved: allStatuses.find((s) => s.status === 'APPROVED')?._count.id || 0,
      ditolak: allStatuses.find((s) => s.status === 'DITOLAK')?._count.id || 0,
      revisi: allStatuses.find((s) => s.status === 'REVISI')?._count.id || 0,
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

// POST: Buat 1 atau banyak form order sulam sekaligus oleh User Wilayah
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const rawItems: any[] = Array.isArray(body?.items) ? body.items : [body];
    const sharedPemohonName = body?.pemohonName || rawItems[0]?.pemohonName || 'User Wilayah';
    const sharedPemohonRole = body?.pemohonRole || rawItems[0]?.pemohonRole || 'user_wilayah';

    const { allowed } = await isAuthorizedForSulamForm(
      request,
      'form_order_sulam',
      ['user_wilayah', 'user', 'admin', 'super_admin', 'kasbun_wil', 'kepala_wilayah'],
      sharedPemohonRole,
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

    if (rawItems.length === 0) {
      return NextResponse.json({ success: false, message: 'Minimal 1 lokasi order wajib diisi!' }, { status: 400 });
    }

    for (let i = 0; i < rawItems.length; i++) {
      const it = rawItems[i];
      if (!it?.lokasi || !String(it.lokasi).trim()) {
        return NextResponse.json(
          { success: false, message: `Baris ${i + 1}: Lokasi petak wajib dipilih!` },
          { status: 400 }
        );
      }
      if (!it?.kelasBibit || !String(it.kelasBibit).trim()) {
        return NextResponse.json(
          { success: false, message: `Baris ${i + 1} (${it.lokasi}): Kelas bibit wajib diisi!` },
          { status: 400 }
        );
      }
    }

    const ticketNumbers = await generateNomorTiketSequence(rawItems.length);
    const createdList = await prisma.$transaction(
      rawItems.map((it, idx) =>
        prisma.formTiketOrderSulam.create({
          data: {
            nomorTiket: ticketNumbers[idx],
            lokasi: String(it.lokasi).trim().toUpperCase(),
            wilayah: it.wilayah ? String(it.wilayah).trim().toUpperCase() : null,
            usia: it.usia !== null && it.usia !== undefined && it.usia !== '' ? Math.round(Number(it.usia)) : null,
            kelasBibit: String(it.kelasBibit).trim(),
            ritFuso: 0,
            ritCD: Math.max(0, Number(it.ritCD) || 0),
            keterangan: it.keterangan ? String(it.keterangan).trim() : null,
            status: 'DIAJUKAN',
            syncedToMasterOrder: false,
            pemohonName: sharedPemohonName,
            pemohonRole: sharedPemohonRole,
          },
        })
      )
    );

    const summaryTickets = createdList.map((c) => c.nomorTiket).join(', ');
    return NextResponse.json({
      success: true,
      message: `${createdList.length} Form Order Sulam (${summaryTickets}) berhasil diajukan dan menunggu Approval Ka Wil → Ka Bag Planting PG (lalu Mengetahui Manager FE).`,
      data: createdList.length === 1 ? createdList[0] : createdList,
    });
  } catch (error: any) {
    console.error('Error in POST /api/sulam/form-order:', error);
    return NextResponse.json(
      { success: false, message: 'Gagal membuat tiket form order sulam.' },
      { status: 500 }
    );
  }
}

// PATCH: Approval, Tolak, & Revisi bertingkat 3 level (1: Ka Wil -> 2: Ka Bag Planting PG -> 3: Manager FE)
export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const { id, level, catatan, action = 'APPROVE', reason } = body;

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

    // Kasbun Wil tidak memiliki tombol / izin approve, tolak, maupun revisi (hanya melihat progres)
    if (actor.role === 'kasbun_wil') {
      return NextResponse.json(
        { success: false, message: 'Akses ditolak. Akun Kasbun Wil hanya dapat melihat progres order.' },
        { status: 403 }
      );
    }

    const hasApprovalEditAccess =
      actor.role === 'super_admin' ||
      actor.role === 'admin' ||
      canEditMenu(actor, 'sulam', 'approval_order');

    if (!hasApprovalEditAccess) {
      return NextResponse.json(
        { success: false, message: 'Akses ditolak. Anda tidak memiliki izin memproses approval order sulam.' },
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

    const currentStatusUpper = String(existing.status || '').toUpperCase();
    if (
      ['DITOLAK', 'CLOSE'].includes(currentStatusUpper) ||
      (currentStatusUpper === 'APPROVED' && Boolean(existing.managerPmApprovedAt))
    ) {
      return NextResponse.json(
        { success: false, message: `Tiket ${existing.nomorTiket} sudah berstatus final (${existing.status}).` },
        { status: 400 }
      );
    }

    let nextLevel: 1 | 2 | 3 | null = null;
    if (!existing.kaDivApprovedAt) nextLevel = 1;
    else if (!existing.kaBagPlantingApprovedAt) nextLevel = 2;
    else if (!existing.managerPmApprovedAt) nextLevel = 3;

    if (!nextLevel) {
      return NextResponse.json(
        { success: false, message: `Tiket ${existing.nomorTiket} sudah disetujui penuh (Approved).` },
        { status: 400 }
      );
    }

    if (level !== undefined && Number(level) !== nextLevel) {
      return NextResponse.json(
        { success: false, message: `Proses harus berurutan. Saat ini berada di Level ${nextLevel} (${APPROVAL_LEVEL_LABEL[nextLevel]}).` },
        { status: 400 }
      );
    }

    const isSuperOrAdmin = actor.role === 'super_admin' || actor.role === 'admin';
    const expectedRole = APPROVAL_LEVEL_ROLE[nextLevel];

    if (!isSuperOrAdmin && actor.role !== expectedRole) {
      return NextResponse.json(
        {
          success: false,
          message: `Akses ditolak. Tahap Level ${nextLevel} harus diproses oleh ${APPROVAL_LEVEL_LABEL[nextLevel]}.`,
        },
        { status: 403 }
      );
    }

    // Validasi wilayah tugas untuk Ka Wil
    if (!isSuperOrAdmin && nextLevel === 1 && actor.wilayah) {
      const ticketWil = (existing.wilayah || '').trim().toUpperCase();
      if (ticketWil && ticketWil !== actor.wilayah) {
        return NextResponse.json(
          {
            success: false,
            message: `Akses wilayah ditolak. Akun Ka Wil Anda bertugas di ${actor.wilayah}, sedangkan order ini untuk ${ticketWil}.`,
          },
          { status: 403 }
        );
      }
    }

    const actionType = String(action || 'APPROVE').toUpperCase();
    const now = new Date();
    const cleanReason = reason ? String(reason).trim() : catatan ? String(catatan).trim() : '';

    if (actionType === 'TOLAK') {
      if (!isSuperOrAdmin && nextLevel !== 1 && nextLevel !== 2 && nextLevel !== 3) {
        return NextResponse.json(
          { success: false, message: 'Tombol Tolak tersedia untuk Ka Wil, Ka Bag Planting PG, dan Manager FE.' },
          { status: 403 }
        );
      }
      if (existing.syncedToMasterOrder) {
        await removeTicketFromMasterOrderAndSync(existing);
      }
      const updated = await prisma.formTiketOrderSulam.update({
        where: { id: existing.id },
        data: {
          status: 'DITOLAK',
          syncedToMasterOrder: false,
          rejectedByName: actor.displayName,
          rejectedByRole: actor.role,
          rejectedAt: now,
          rejectReason: cleanReason || 'Ditolak saat proses approval',
        },
      });
      return NextResponse.json({
        success: true,
        message: `Tiket ${updated.nomorTiket} telah ditolak oleh ${APPROVAL_LEVEL_LABEL[nextLevel]}.`,
        data: updated,
      });
    }

    if (actionType === 'REVISI') {
      if (existing.syncedToMasterOrder) {
        await removeTicketFromMasterOrderAndSync(existing);
      }
      const revisiData: any = {
        status: 'REVISI',
        syncedToMasterOrder: false,
        revisionNote: cleanReason || 'Diminta revisi oleh approver',
        revisionByName: actor.displayName,
        revisionByRole: actor.role,
        revisionAt: now,
      };
      let targetLabel = '';
      if (nextLevel === 3) {
        // Manager FE meminta revisi -> kembali ke Ka Bag Planting PG (Level 2)
        revisiData.kaBagPlantingApprovedByName = null;
        revisiData.kaBagPlantingApprovedAt = null;
        revisiData.revisionTargetRole = 'ka_bag_planting_pg';
        targetLabel = 'Ka Bag Planting PG (Level 2)';
      } else if (nextLevel === 2) {
        // Ka Bag Planting PG meminta revisi -> kembali ke Ka Wil (Level 1)
        revisiData.kaDivApprovedByName = null;
        revisiData.kaDivApprovedAt = null;
        revisiData.revisionTargetRole = 'kepala_wilayah';
        targetLabel = 'Ka Wil (Level 1)';
      } else {
        // Level 1 Ka Wil meminta revisi
        revisiData.revisionTargetRole = 'kepala_wilayah';
        targetLabel = 'Ka Wil / Pemohon (Level 1)';
      }

      const updated = await prisma.formTiketOrderSulam.update({
        where: { id: existing.id },
        data: revisiData,
      });
      return NextResponse.json({
        success: true,
        message: `Tiket ${updated.nomorTiket} dikembalikan untuk Revisi ke ${targetLabel}.`,
        data: updated,
      });
    }

    // Default: APPROVE
    const updateData: any = {
      catatan: catatan !== undefined ? catatan : existing.catatan,
      revisionNote: null,
      revisionByName: null,
      revisionByRole: null,
      revisionTargetRole: null,
      revisionAt: null,
    };

    if (nextLevel === 1) {
      updateData.kaDivApprovedByName = actor.displayName;
      updateData.kaDivApprovedAt = now;
      updateData.status = 'PROSES_APPROVAL';
    } else if (nextLevel === 2) {
      // Ka Bag Planting PG adalah tahap approve final -> langsung APPROVED & masuk ke MasterDataOrderSulam + ListSulam
      updateData.kaBagPlantingApprovedByName = actor.displayName;
      updateData.kaBagPlantingApprovedAt = now;
      updateData.approvedByName = actor.displayName;
      updateData.approvedAt = now;
      updateData.status = 'APPROVED';
    } else if (nextLevel === 3) {
      // Manager FE bersifat Mengetahui (tidak memblokir masuknya data ke MasterDataOrderSulam & ListSulam)
      updateData.managerPmApprovedByName = actor.displayName;
      updateData.managerPmApprovedAt = now;
      updateData.approvedByName = existing.approvedByName || existing.kaBagPlantingApprovedByName || actor.displayName;
      updateData.approvedAt = existing.approvedAt || existing.kaBagPlantingApprovedAt || now;
      updateData.status = 'APPROVED';
    }

    let updated = await prisma.formTiketOrderSulam.update({
      where: { id: existing.id },
      data: updateData,
    });

    // Setelah Level 2 (Ka Bag Planting PG) disetujui (atau fallback Level 3 jika belum sempat sync), masukkan ke MasterDataOrderSulam & ListSulam
    if ((nextLevel === 2 || nextLevel === 3) && !existing.syncedToMasterOrder) {
      await insertTicketIntoMasterOrderAndSync(updated);
      const refreshed = await prisma.formTiketOrderSulam.findUnique({ where: { id: updated.id } });
      if (refreshed) updated = refreshed;
    }

    return NextResponse.json({
      success: true,
      message:
        nextLevel === 2
          ? `Tiket ${updated.nomorTiket} disetujui (Approved) oleh ${APPROVAL_LEVEL_LABEL[2]} dan otomatis masuk ke MasterDataOrderSulam & ListSulam.`
          : nextLevel === 3
          ? `Tiket ${updated.nomorTiket} telah ditandai Diketahui oleh ${APPROVAL_LEVEL_LABEL[3]}.`
          : `Tiket ${updated.nomorTiket} disetujui Level ${nextLevel} (${APPROVAL_LEVEL_LABEL[nextLevel]}).`,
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

// PUT: Edit data tiket Form Order Sulam (termasuk saat mode Revisi) dan sinkronkan ke MasterDataOrderSulam & ListSulam
export async function PUT(request: NextRequest) {
  try {
    const body = await request.json();
    const { id, lokasi, wilayah, usia, kelasBibit, ritCD, keterangan } = body;

    if (!id) {
      return NextResponse.json({ success: false, message: 'ID tiket wajib disertakan!' }, { status: 400 });
    }

    const existing = await prisma.formTiketOrderSulam.findUnique({ where: { id: Number(id) } });
    if (!existing) {
      return NextResponse.json({ success: false, message: 'Tiket order sulam tidak ditemukan.' }, { status: 404 });
    }

    const actor = await resolveSulamSessionActor(request);
    const isRevisionTargetActor =
      actor &&
      existing.status === 'REVISI' &&
      existing.revisionTargetRole === actor.role &&
      (actor.role !== 'kepala_wilayah' || !actor.wilayah || !existing.wilayah || actor.wilayah === existing.wilayah.trim().toUpperCase());

    const { allowed } = await isAuthorizedForSulamForm(
      request,
      'form_order_sulam',
      ['user_wilayah', 'user', 'admin', 'super_admin', 'kepala_wilayah', 'ka_bag_planting_pg'],
      null,
      'edit'
    );
    if (!allowed && !isRevisionTargetActor) {
      return NextResponse.json(
        { success: false, message: 'Akses ditolak untuk mengubah Form Order Sulam.' },
        { status: 403 }
      );
    }

    if (!lokasi || !String(lokasi).trim()) {
      return NextResponse.json({ success: false, message: 'Lokasi wajib dipilih!' }, { status: 400 });
    }
    if (!kelasBibit || !String(kelasBibit).trim()) {
      return NextResponse.json({ success: false, message: 'Kelas bibit wajib diisi!' }, { status: 400 });
    }

    const cleanLokasi = String(lokasi).trim().toUpperCase();
    const cleanWilayah = wilayah ? String(wilayah).trim().toUpperCase() : null;
    const cleanKelas = String(kelasBibit).trim();
    const cleanKet = keterangan ? String(keterangan).trim() : null;
    const nRitCD = Math.max(0, Number(ritCD) || 0);
    const nRitFuso = 0;

    const oldSpec = await resolveSulamSpekRit(existing.kelasBibit);
    const oldRit = (existing.ritCD || 0) + (existing.ritFuso || 0);
    const oldBtg = (existing.ritCD || 0) * oldSpec.stdRitCD + (existing.ritFuso || 0) * oldSpec.stdRitFuso;

    const newSpec = await resolveSulamSpekRit(cleanKelas);
    const newRit = nRitCD;
    const newBtg = nRitCD * newSpec.stdRitCD;

    const updated = await prisma.formTiketOrderSulam.update({
      where: { id: existing.id },
      data: {
        lokasi: cleanLokasi,
        wilayah: cleanWilayah,
        usia: usia !== null && usia !== undefined && usia !== '' ? Math.round(Number(usia)) : null,
        kelasBibit: cleanKelas,
        ritCD: nRitCD,
        ritFuso: nRitFuso,
        keterangan: cleanKet,
      },
    });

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
              keteranganMati: cleanKet,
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
              keteranganMati: cleanKet,
            },
          });
        }
      } catch (e) {
        console.warn('Sync edit to MasterDataOrderSulam error:', e);
      }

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
      await removeTicketFromMasterOrderAndSync(existing);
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

