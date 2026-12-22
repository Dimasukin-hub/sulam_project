import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAuthenticatedUser } from '@/lib/auth';
import {
  extractRecordId,
  getLockedActorWilayah,
  isAuthorizedForSulamForm,
  normalizeActorWilayah,
  resolveSulamSessionActor,
  resolveSulamSpekRit,
  syncListSulamTable,
  validateRegisteredSulamLokasi,
} from '@/lib/sulamFormSync';
import { canEditMenu } from '@/lib/menuAccess';
import {
  normalizeOrderDateYmd,
  parseOrderDateYmdToUtc,
  parseSulamPeriodParams,
} from '@/lib/sulamClassOptions';
import {
  extractTicketWilayahList,
  MAX_SULAM_TICKET_ITEMS,
  normalizeSulamTicketItem,
  parseMasterOrderIdList,
  parseSulamTicketItems,
  SulamTicketItem,
  summarizeSulamTicketItems,
} from '@/lib/sulamTicketItems';
import { doesElCoverLokasi, parseElItemsJson } from '@/lib/sulamExceptionHelper';
import {
  notifySulamApprovalStage,
  notifySulamDecision,
  resolveSulamBaseUrl,
  SulamWaStage,
} from '@/lib/sulamWhatsapp';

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

async function removeTicketFromMasterOrderAndSync(existing: any) {
  if (!existing?.syncedToMasterOrder) return;

  try {
    const deletedMasterIds: number[] = [];
    const linkedMasterIds = parseMasterOrderIdList(existing.masterOrderIdsJson);
    if (linkedMasterIds.length > 0) {
      deletedMasterIds.push(...linkedMasterIds);
      await prisma.masterDataOrderSulam.deleteMany({
        where: { id: { in: linkedMasterIds } },
      });
    } else {
      const items = parseSulamTicketItems(existing);
      for (const item of items) {
        const oldSpec = await resolveSulamSpekRit(item.kelasBibit);
        const oldRit = (item.ritCD || 0) + (item.ritFuso || 0);
        const oldBtg = (item.ritCD || 0) * oldSpec.stdRitCD + (item.ritFuso || 0) * oldSpec.stdRitFuso;

        let masterRow = await prisma.masterDataOrderSulam.findFirst({
          where: {
            lokasi: item.lokasi,
            rit: oldRit,
            jumlah: oldBtg,
            spekBibit: item.kelasBibit,
          },
          orderBy: { id: 'desc' },
        });
        if (!masterRow) {
          masterRow = await prisma.masterDataOrderSulam.findFirst({
            where: { lokasi: item.lokasi, rit: oldRit, jumlah: oldBtg },
            orderBy: { id: 'desc' },
          });
        }
        if (masterRow) {
          deletedMasterIds.push(masterRow.id);
          await prisma.masterDataOrderSulam.delete({ where: { id: masterRow.id } });
        }
      }
    }

    if (deletedMasterIds.length > 0) {
      await Promise.all([
        prisma.formDropSulam.updateMany({
          where: { orderId: { in: deletedMasterIds } },
          data: { orderId: null },
        }),
        prisma.masterDataDropBibitSulam.updateMany({
          where: { orderId: { in: deletedMasterIds } },
          data: { orderId: null },
        }),
        prisma.formRealisasiSulam.updateMany({
          where: { orderId: { in: deletedMasterIds } },
          data: { orderId: null },
        }),
        prisma.masterDataRealSulam.updateMany({
          where: { orderId: { in: deletedMasterIds } },
          data: { orderId: null },
        }),
      ]);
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

async function insertTicketIntoMasterOrderAndSync(ticket: any) {
  const items = parseSulamTicketItems(ticket);
  const createdMasterIds: number[] = [];
  const updatedItems: SulamTicketItem[] = [];

  for (const item of items) {
    const cleanLok = item.lokasi.trim().toUpperCase();
    let resolvedWil = item.wilayah ? item.wilayah.trim().toUpperCase() : null;
    if (!resolvedWil) {
      const masterLok = await prisma.masterStatusLokasi.findUnique({
        where: { lokasi: cleanLok },
        select: { strucPlant: true },
      });
      resolvedWil = masterLok?.strucPlant ? masterLok.strucPlant.trim().toUpperCase() : null;
    }

    const { stdRitCD, stdRitFuso } = await resolveSulamSpekRit(item.kelasBibit);
    const totalRit = (item.ritCD || 0) + (item.ritFuso || 0);
    const totalBatang = (item.ritCD || 0) * stdRitCD + (item.ritFuso || 0) * stdRitFuso;

    const createdMaster = await prisma.masterDataOrderSulam.create({
      data: {
        lokasi: cleanLok,
        wilayah: resolvedWil,
        tanggalOrder: parseOrderDateYmdToUtc(item.tanggalOrder) || ticket.tanggalOrder || ticket.createdAt,
        tanggalMasukSistem: new Date(),
        namaPenginput: ticket.pemohonName ? String(ticket.pemohonName).trim() : null,
        spekBibit: item.kelasBibit.trim(),
        jumlah: totalBatang,
        rit: totalRit,
        keteranganProses: 'Proses',
        keteranganMati: item.keterangan ? item.keterangan.trim() : null,
      },
    });
    createdMasterIds.push(createdMaster.id);
    updatedItems.push({ ...item, lokasi: cleanLok, wilayah: resolvedWil });
  }

  const summary = summarizeSulamTicketItems(updatedItems);
  await prisma.formTiketOrderSulam.update({
    where: { id: ticket.id },
    data: {
      syncedToMasterOrder: true,
      masterOrderIdsJson: JSON.stringify(createdMasterIds),
      itemsJson: JSON.stringify(updatedItems),
      wilayah: summary.wilayah || ticket.wilayah,
    } as any,
  });

  await syncListSulamTable();
}

const APPROVAL_LEVEL_ROLE: Record<1 | 2 | 3, string> = {
  1: 'kepala_wilayah',
  2: 'ka_bag_planting_pg',
  3: 'manajer_fm',
};

const APPROVAL_LEVEL_LABEL: Record<1 | 2 | 3, string> = {
  1: 'Ka Wil',
  2: 'Ka Bag Planting PG',
  3: 'Manager FM',
};

// GET: Ambil daftar tiket order sulam (dengan periode tahun/bulan, pencarian, filter status, wilayah, & PIC approval)
export async function GET(request: NextRequest) {
  const auth = await requireAuthenticatedUser(request);
  if (!auth.user) return auth.response;

  try {
    const { lockedWilayah } = await getLockedActorWilayah(request);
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
    if (lockedWilayah) {
      periodConditions.push({ wilayah: { contains: lockedWilayah, mode: 'insensitive' } });
    }

    const whereConditions: any[] = [...periodConditions];
    if (search) {
      whereConditions.push({
        OR: [
          { nomorTiket: { contains: search, mode: 'insensitive' } },
          { lokasi: { contains: search, mode: 'insensitive' } },
          { wilayah: { contains: search, mode: 'insensitive' } },
          { pemohonName: { contains: search, mode: 'insensitive' } },
          { kelasBibit: { contains: search, mode: 'insensitive' } },
          { keterangan: { contains: search, mode: 'insensitive' } },
        ],
      });
    }
    if (status && status !== 'ALL') {
      whereConditions.push({ status });
    }
    if (!lockedWilayah && wilayah && wilayah !== 'ALL') {
      whereConditions.push({ wilayah: { contains: wilayah, mode: 'insensitive' } });
    }
    if (picRole && unapprovedOnly) {
      if (picRole === 'kepala_wilayah') {
        whereConditions.push({ status: { notIn: ['DITOLAK', 'APPROVED', 'CLOSE'] } });
        whereConditions.push({ kaDivApprovedAt: null });
        if (picWilayah && picWilayah !== 'ALL') {
          whereConditions.push({ wilayah: { contains: picWilayah, mode: 'insensitive' } });
        }
      } else if (picRole === 'ka_bag_planting_pg') {
        whereConditions.push({ status: { notIn: ['DITOLAK', 'APPROVED', 'CLOSE'] } });
        whereConditions.push({ kaBagPlantingApprovedAt: null });
      } else if (picRole === 'manajer_fm' || picRole === 'manajer_fe') {
        // Manager FM masih perlu melihat tiket APPROVED yang belum diklik Mengetahui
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
          role: { in: ['kepala_wilayah', 'ka_bag_planting_pg', 'manajer_fm', 'manajer_fe'] },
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

    const elIds = Array.from(
      new Set(
        data
          .map((r: any) => r.exceptionLetterId)
          .filter((v: any): v is number => typeof v === 'number' && v > 0)
      )
    );
    const linkedElRows =
      elIds.length > 0
        ? await prisma.formExceptionLetterSulam.findMany({ where: { id: { in: elIds } } })
        : [];
    const linkedElMap = new Map(
      linkedElRows.map((el) => [el.id, { ...el, docType: 'EL', items: parseElItemsJson(el) }])
    );

    const enrichedData = data.map((row: any) => ({
      ...row,
      items: parseSulamTicketItems(row),
      exceptionLetter: row.exceptionLetterId ? linkedElMap.get(row.exceptionLetterId) || null : null,
    }));

    return NextResponse.json({
      success: true,
      data: enrichedData,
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
  const auth = await requireAuthenticatedUser(request);
  if (!auth.user) return auth.response;

  try {
    const actor = await resolveSulamSessionActor(request);
    const lockedWilayah = actor ? normalizeActorWilayah(actor.role, actor.wilayah) : null;
    const body = await request.json();
    const rawItems: any[] = Array.isArray(body?.items) ? body.items : [body];
    const sharedPemohonName =
      actor?.displayName || body?.pemohonName || rawItems[0]?.pemohonName || 'User Wilayah';
    const sharedPemohonRole =
      actor?.role || body?.pemohonRole || rawItems[0]?.pemohonRole || 'user_wilayah';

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
    if (rawItems.length > MAX_SULAM_TICKET_ITEMS) {
      return NextResponse.json(
        { success: false, message: `Maksimal ${MAX_SULAM_TICKET_ITEMS} lokasi order dalam 1 form pengajuan.` },
        { status: 400 }
      );
    }

    const allElRowsForSubmit = await prisma.formExceptionLetterSulam.findMany({
      where: { status: { not: 'DITOLAK' } },
      orderBy: [{ id: 'desc' }],
    });

    const linkedElIds: number[] = [];
    const linkedElNos: string[] = [];
    const normalizedItems: SulamTicketItem[] = [];
    for (let i = 0; i < rawItems.length; i++) {
      const it = rawItems[i];
      if (!it?.lokasi || !String(it.lokasi).trim()) {
        return NextResponse.json(
          { success: false, message: `Baris ${i + 1}: Lokasi wajib dipilih!` },
          { status: 400 }
        );
      }
      if (!normalizeOrderDateYmd(it?.tanggalOrder)) {
        return NextResponse.json(
          { success: false, message: `Baris ${i + 1} (${it.lokasi}): Tanggal Order wajib dipilih!` },
          { status: 400 }
        );
      }
      if (!it?.kelasBibit || !String(it.kelasBibit).trim()) {
        return NextResponse.json(
          { success: false, message: `Baris ${i + 1} (${it.lokasi}): Kelas bibit wajib diisi!` },
          { status: 400 }
        );
      }
      if ((Number(it?.ritCD) || 0) <= 0) {
        return NextResponse.json(
          { success: false, message: `Baris ${i + 1} (${it.lokasi}): Rit CD wajib diisi dan lebih dari 0!` },
          { status: 400 }
        );
      }
      if (!it?.keterangan || !String(it.keterangan).trim()) {
        return NextResponse.json(
          { success: false, message: `Baris ${i + 1} (${it.lokasi}): Alasan Sulam wajib dipilih!` },
          { status: 400 }
        );
      }
      const norm = normalizeSulamTicketItem(it);
      if (!norm) continue;
      const lokCheck = await validateRegisteredSulamLokasi(norm.lokasi);
      if (!lokCheck.ok) {
        return NextResponse.json(
          { success: false, message: `Baris ${i + 1}: ${lokCheck.reason}` },
          { status: 400 }
        );
      }
      if (lokCheck.umurForcing !== null && lokCheck.umurForcing > -5) {
        const matchedApprovedEl = allElRowsForSubmit.find(
          (el) =>
            String(el.status || '').toUpperCase() === 'APPROVED' &&
            doesElCoverLokasi(el, lokCheck.lokasi)
        );
        if (!matchedApprovedEl) {
          const matchedPendingEl = allElRowsForSubmit.find(
            (el) =>
              String(el.status || '').toUpperCase() !== 'APPROVED' &&
              doesElCoverLokasi(el, lokCheck.lokasi)
          );
          return NextResponse.json(
            {
              success: false,
              message: matchedPendingEl
                ? `Lokasi ${lokCheck.lokasi} melebihi F-5 (Umur Forcing: ${lokCheck.umurForcing} / EL). Form EL ${matchedPendingEl.nomorEl} masih berstatus ${matchedPendingEl.status} dan harus disetujui hingga Manager FM sebelum order dapat diajukan.`
                : `Lokasi ${lokCheck.lokasi} sudah melebihi F-5 (Umur Forcing: ${lokCheck.umurForcing} / EL). Wajib mengisi & mengajukan Form EL terlebih dahulu hingga Approved sebelum dapat dilakukan order sulam.`,
            },
            { status: 400 }
          );
        }
        linkedElIds.push(matchedApprovedEl.id);
        linkedElNos.push(matchedApprovedEl.nomorEl);
      }
      if (!norm.wilayah && lokCheck.wilayah) {
        norm.wilayah = lokCheck.wilayah;
      }
      if (norm.usia === null && lokCheck.umurForcing !== null) {
        norm.usia = lokCheck.umurForcing;
      }
      if (lockedWilayah) {
        if (!norm.wilayah) {
          norm.wilayah = lockedWilayah;
        } else if (norm.wilayah !== lockedWilayah) {
          return NextResponse.json(
            {
              success: false,
              message: `Akses wilayah ditolak. Akun Anda bertugas di ${lockedWilayah}, sedangkan lokasi ${norm.lokasi} berada di ${norm.wilayah}.`,
            },
            { status: 403 }
          );
        }
      }
      normalizedItems.push(norm);
    }

    if (normalizedItems.length === 0) {
      return NextResponse.json({ success: false, message: 'Minimal 1 lokasi order wajib diisi!' }, { status: 400 });
    }

    const [ticketNumber] = await generateNomorTiketSequence(1);
    const summary = summarizeSulamTicketItems(normalizedItems);

    const created = await prisma.formTiketOrderSulam.create({
      data: {
        nomorTiket: ticketNumber,
        lokasi: summary.lokasi,
        wilayah: summary.wilayah,
        tanggalOrder: summary.tanggalOrder,
        usia: summary.usia,
        kelasBibit: summary.kelasBibit,
        ritFuso: summary.ritFuso,
        ritCD: summary.ritCD,
        keterangan: summary.keterangan,
        itemsJson: JSON.stringify(normalizedItems),
        exceptionLetterId: linkedElIds[0] ?? null,
        exceptionLetterNo:
          linkedElNos.length > 0 ? Array.from(new Set(linkedElNos)).join(', ') : null,
        status: 'DIAJUKAN',
        syncedToMasterOrder: false,
        pemohonName: sharedPemohonName,
        pemohonRole: sharedPemohonRole,
      } as any,
    });

    // Kirim notifikasi WA ke Ka Wil sesuai wilayah tiket (non-blocking)
    await notifySulamApprovalStage({
      ticket: created,
      stage: 'kepala_wilayah',
      actorName: sharedPemohonName,
      baseUrl: resolveSulamBaseUrl(request),
    });

    return NextResponse.json({
      success: true,
      message: `Form Order Sulam ${created.nomorTiket} (${normalizedItems.length} lokasi) berhasil diajukan dalam 1 transaksi dan menunggu Approval Ka Wil → Ka Bag Planting PG (lalu Mengetahui Manager FM).`,
      data: { ...created, items: normalizedItems },
    });
  } catch (error: any) {
    console.error('Error in POST /api/sulam/form-order:', error);
    return NextResponse.json(
      { success: false, message: 'Gagal membuat tiket form order sulam.' },
      { status: 500 }
    );
  }
}

// PATCH: Approval, Tolak, Revisi & Batal Approve bertingkat 3 level (1: Ka Wil -> 2: Ka Bag Planting PG -> 3: Manager FM)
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
      canEditMenu(actor, 'sulam', 'approval_order');

    if (!hasApprovalEditAccess) {
      return NextResponse.json(
        { success: false, message: 'Akses ditolak. Anda hanya memiliki izin View Only pada Approval Order Sulam.' },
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

    const actionType = String(action || 'APPROVE').toUpperCase();
    const now = new Date();
    const cleanReason = reason ? String(reason).trim() : catatan ? String(catatan).trim() : '';
    const currentStatusUpper = String(existing.status || '').toUpperCase();

    if (actionType === 'REVERT' || actionType === 'BATAL') {
      if (actor.role !== 'super_admin') {
        return NextResponse.json(
          {
            success: false,
            message: 'Akses ditolak. Hanya Super Admin yang dapat membatalkan tahap approval.',
          },
          { status: 403 }
        );
      }
      if (['DITOLAK', 'CLOSE'].includes(currentStatusUpper)) {
        return NextResponse.json(
          {
            success: false,
            message: `Tiket ${existing.nomorTiket} berstatus ${existing.status} dan tidak dapat di-reverse.`,
          },
          { status: 400 }
        );
      }

      let lastApprovedLevel: 1 | 2 | 3 | null = null;
      if (existing.managerPmApprovedAt) lastApprovedLevel = 3;
      else if (existing.kaBagPlantingApprovedAt) lastApprovedLevel = 2;
      else if (existing.kaDivApprovedAt) lastApprovedLevel = 1;

      if (!lastApprovedLevel) {
        return NextResponse.json(
          {
            success: false,
            message: `Tiket ${existing.nomorTiket} belum memiliki tahap approval yang dapat dibatalkan.`,
          },
          { status: 400 }
        );
      }

      if (level !== undefined && Number(level) !== lastApprovedLevel) {
        return NextResponse.json(
          {
            success: false,
            message: `Pembatalan harus berurutan mundur. Tahap terakhir yang selesai adalah Level ${lastApprovedLevel} (${APPROVAL_LEVEL_LABEL[lastApprovedLevel]}).`,
          },
          { status: 400 }
        );
      }

      const revertData: any = {};
      if (lastApprovedLevel === 3) {
        revertData.managerPmApprovedByName = null;
        revertData.managerPmApprovedAt = null;
      } else if (lastApprovedLevel === 2) {
        if (existing.syncedToMasterOrder) {
          await removeTicketFromMasterOrderAndSync(existing);
        }
        revertData.kaBagPlantingApprovedByName = null;
        revertData.kaBagPlantingApprovedAt = null;
        revertData.approvedByName = null;
        revertData.approvedAt = null;
        revertData.status = 'PROSES_APPROVAL';
        revertData.syncedToMasterOrder = false;
        revertData.masterOrderIdsJson = null;
      } else if (lastApprovedLevel === 1) {
        revertData.kaDivApprovedByName = null;
        revertData.kaDivApprovedAt = null;
        revertData.status = 'DIAJUKAN';
      }

      const reverted = await prisma.formTiketOrderSulam.update({
        where: { id: existing.id },
        data: revertData,
      });

      const revertStage: SulamWaStage =
        lastApprovedLevel === 1
          ? 'kepala_wilayah'
          : lastApprovedLevel === 2
          ? 'ka_bag_planting_pg'
          : 'manajer_fm';

      await notifySulamApprovalStage({
        ticket: reverted,
        stage: revertStage,
        actorName: actor.displayName,
        baseUrl: resolveSulamBaseUrl(request),
        isRevert: true,
      });

      return NextResponse.json({
        success: true,
        message:
          lastApprovedLevel === 2
            ? `Approval Level 2 (${APPROVAL_LEVEL_LABEL[2]}) untuk ${reverted.nomorTiket} dibatalkan dan data order ditarik dari MasterDataOrderSulam & ListSulam.`
            : lastApprovedLevel === 3
            ? `Status Mengetahui Level 3 (${APPROVAL_LEVEL_LABEL[3]}) untuk ${reverted.nomorTiket} berhasil dibatalkan.`
            : `Approval Level 1 (${APPROVAL_LEVEL_LABEL[1]}) untuk ${reverted.nomorTiket} berhasil dibatalkan.`,
        data: { ...reverted, items: parseSulamTicketItems(reverted) },
      });
    }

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

    if (!isSuperOrAdmin && actor.role !== expectedRole && !(nextLevel === 3 && actor.role === 'manajer_fe')) {
      return NextResponse.json(
        {
          success: false,
          message: `Akses ditolak. Tahap Level ${nextLevel} harus diproses oleh ${APPROVAL_LEVEL_LABEL[nextLevel]}.`,
        },
        { status: 403 }
      );
    }

    // Validasi wilayah tugas untuk Ka Wil (mendukung multi-wilayah dalam 1 tiket)
    if (!isSuperOrAdmin && nextLevel === 1 && actor.wilayah) {
      const ticketWilList = extractTicketWilayahList(existing);
      if (ticketWilList.length > 0 && !ticketWilList.includes(actor.wilayah)) {
        return NextResponse.json(
          {
            success: false,
            message: `Akses wilayah ditolak. Akun Ka Wil Anda bertugas di ${actor.wilayah}, sedangkan order ini untuk ${ticketWilList.join(', ')}.`,
          },
          { status: 403 }
        );
      }
    }

    if (actionType === 'TOLAK') {
      if (nextLevel !== 2) {
        return NextResponse.json(
          { success: false, message: 'Tombol Tolak hanya tersedia pada tahap Level 2 (Ka Bag Planting PG).' },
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
          masterOrderIdsJson: null,
          rejectedByName: actor.displayName,
          rejectedByRole: actor.role,
          rejectedAt: now,
          rejectReason: cleanReason || 'Ditolak saat proses approval',
        } as any,
      });

      await notifySulamDecision({
        ticket: updated,
        decision: 'TOLAK',
        targetStage: 'kepala_wilayah',
        reason: updated.rejectReason,
        actorName: actor.displayName,
        baseUrl: resolveSulamBaseUrl(request),
      });

      return NextResponse.json({
        success: true,
        message: `Tiket ${updated.nomorTiket} telah ditolak oleh ${APPROVAL_LEVEL_LABEL[nextLevel]}.`,
        data: { ...updated, items: parseSulamTicketItems(updated) },
      });
    }

    if (actionType === 'REVISI') {
      if (nextLevel !== 2) {
        return NextResponse.json(
          { success: false, message: 'Tombol Revisi hanya tersedia pada tahap Level 2 (Ka Bag Planting PG).' },
          { status: 403 }
        );
      }
      if (existing.syncedToMasterOrder) {
        await removeTicketFromMasterOrderAndSync(existing);
      }
      const revisiData: any = {
        status: 'REVISI',
        syncedToMasterOrder: false,
        masterOrderIdsJson: null,
        revisionNote: cleanReason || 'Diminta revisi oleh approver',
        revisionByName: actor.displayName,
        revisionByRole: actor.role,
        revisionAt: now,
        kaDivApprovedByName: null,
        kaDivApprovedAt: null,
        revisionTargetRole: 'kepala_wilayah',
      };
      const targetLabel = 'Ka Wil (Level 1)';

      const updated = await prisma.formTiketOrderSulam.update({
        where: { id: existing.id },
        data: revisiData,
      });

      await notifySulamDecision({
        ticket: updated,
        decision: 'REVISI',
        targetStage: 'kepala_wilayah',
        reason: updated.revisionNote,
        actorName: actor.displayName,
        baseUrl: resolveSulamBaseUrl(request),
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
      // Manager FM bersifat Mengetahui (tidak memblokir masuknya data ke MasterDataOrderSulam & ListSulam)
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

    // Kirim notifikasi WA ke tahap approval berikutnya (Level 1 -> Ka Bag Planting PG, Level 2 -> Manager FM)
    const waBaseUrl = resolveSulamBaseUrl(request);
    if (nextLevel === 1) {
      await notifySulamApprovalStage({
        ticket: updated,
        stage: 'ka_bag_planting_pg',
        actorName: actor.displayName,
        baseUrl: waBaseUrl,
      });
    } else if (nextLevel === 2) {
      await notifySulamApprovalStage({
        ticket: updated,
        stage: 'manajer_fm',
        actorName: actor.displayName,
        baseUrl: waBaseUrl,
      });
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
  const auth = await requireAuthenticatedUser(request);
  if (!auth.user) return auth.response;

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

    const { allowed } = await isAuthorizedForSulamForm(
      request,
      'form_order_sulam',
      ['admin', 'super_admin'],
      null,
      'edit'
    );
    const actor = await resolveSulamSessionActor(request);
    const cleanRole = String(actor?.role || '').trim().toLowerCase();
    const isKawilRevisionEdit =
      cleanRole === 'kepala_wilayah' &&
      String(existing.status || '').toUpperCase() === 'REVISI' &&
      !existing.kaDivApprovedAt &&
      canEditMenu(actor, 'sulam', 'approval_order');

    if (!allowed && !isKawilRevisionEdit) {
      return NextResponse.json(
        {
          success: false,
          message:
            cleanRole === 'kepala_wilayah'
              ? 'Ka Wil hanya dapat mengedit order berstatus Revisi pada menu Approval Order.'
              : 'Akses ditolak. Hanya Super Admin dan Admin FE (atau Ka Wil pada tahap Revisi) yang dapat mengubah Form Order Sulam.',
        },
        { status: 403 }
      );
    }

    const kawilLockedWilayah =
      !allowed && isKawilRevisionEdit && actor?.wilayah && actor.wilayah !== 'ALL'
        ? actor.wilayah
        : null;
    if (kawilLockedWilayah) {
      const existingWilList = extractTicketWilayahList(existing);
      if (existingWilList.length > 0 && !existingWilList.includes(kawilLockedWilayah)) {
        return NextResponse.json(
          {
            success: false,
            message: `Akses wilayah ditolak. Akun Ka Wil Anda bertugas di ${kawilLockedWilayah}, sedangkan order ini untuk ${existingWilList.join(', ')}.`,
          },
          { status: 403 }
        );
      }
    }

    const rawEditItems: any[] =
      Array.isArray(body?.items) && body.items.length > 0
        ? body.items
        : [{ lokasi, wilayah, usia, kelasBibit, ritCD, keterangan }];

    if (rawEditItems.length > MAX_SULAM_TICKET_ITEMS) {
      return NextResponse.json(
        { success: false, message: `Maksimal ${MAX_SULAM_TICKET_ITEMS} lokasi order dalam 1 tiket.` },
        { status: 400 }
      );
    }

    const allElRowsForEdit = await prisma.formExceptionLetterSulam.findMany({
      where: { status: { not: 'DITOLAK' } },
      orderBy: [{ id: 'desc' }],
    });
    const linkedEditElIds: number[] = [];
    const linkedEditElNos: string[] = [];

    const normalizedEditItems: SulamTicketItem[] = [];
    for (let i = 0; i < rawEditItems.length; i++) {
      const it = rawEditItems[i];
      if (!it?.lokasi || !String(it.lokasi).trim()) {
        return NextResponse.json({ success: false, message: `Baris ${i + 1}: Lokasi wajib dipilih!` }, { status: 400 });
      }
      if (!normalizeOrderDateYmd(it?.tanggalOrder)) {
        return NextResponse.json(
          { success: false, message: `Baris ${i + 1} (${it.lokasi}): Tanggal Order wajib dipilih!` },
          { status: 400 }
        );
      }
      if (!it?.kelasBibit || !String(it.kelasBibit).trim()) {
        return NextResponse.json({ success: false, message: `Baris ${i + 1}: Kelas bibit wajib diisi!` }, { status: 400 });
      }
      if ((Number(it?.ritCD) || 0) <= 0) {
        return NextResponse.json(
          { success: false, message: `Baris ${i + 1} (${it.lokasi}): Rit CD wajib diisi dan lebih dari 0!` },
          { status: 400 }
        );
      }
      if (!it?.keterangan || !String(it.keterangan).trim()) {
        return NextResponse.json(
          { success: false, message: `Baris ${i + 1} (${it.lokasi}): Alasan Sulam wajib dipilih!` },
          { status: 400 }
        );
      }
      const norm = normalizeSulamTicketItem(it);
      if (!norm) continue;
      const lokCheck = await validateRegisteredSulamLokasi(norm.lokasi);
      if (!lokCheck.ok) {
        return NextResponse.json(
          { success: false, message: `Baris ${i + 1}: ${lokCheck.reason}` },
          { status: 400 }
        );
      }
      if (lokCheck.umurForcing !== null && lokCheck.umurForcing > -5) {
        const matchedApprovedEl = allElRowsForEdit.find(
          (el) =>
            String(el.status || '').toUpperCase() === 'APPROVED' &&
            doesElCoverLokasi(el, lokCheck.lokasi)
        );
        if (!matchedApprovedEl) {
          return NextResponse.json(
            {
              success: false,
              message: `Lokasi ${lokCheck.lokasi} sudah melebihi F-5 (Umur Forcing: ${lokCheck.umurForcing} / EL). Wajib memiliki Form EL yang sudah Approved sebelum dapat diorder.`,
            },
            { status: 400 }
          );
        }
        linkedEditElIds.push(matchedApprovedEl.id);
        linkedEditElNos.push(matchedApprovedEl.nomorEl);
      }
      if (!norm.wilayah && lokCheck.wilayah) {
        norm.wilayah = lokCheck.wilayah;
      }
      if (norm.usia === null && lokCheck.umurForcing !== null) {
        norm.usia = lokCheck.umurForcing;
      }
      if (kawilLockedWilayah && norm.wilayah && norm.wilayah !== kawilLockedWilayah) {
        return NextResponse.json(
          {
            success: false,
            message: `Baris ${i + 1}: Lokasi ${norm.lokasi} berada di wilayah ${norm.wilayah}, tidak sesuai wilayah tugas Anda (${kawilLockedWilayah}).`,
          },
          { status: 403 }
        );
      }
      normalizedEditItems.push(norm);
    }

    const summary = summarizeSulamTicketItems(normalizedEditItems);

    let updated = await prisma.formTiketOrderSulam.update({
      where: { id: existing.id },
      data: {
        lokasi: summary.lokasi,
        wilayah: summary.wilayah,
        tanggalOrder: summary.tanggalOrder,
        usia: summary.usia,
        kelasBibit: summary.kelasBibit,
        ritCD: summary.ritCD,
        ritFuso: summary.ritFuso,
        keterangan: summary.keterangan,
        itemsJson: JSON.stringify(normalizedEditItems),
        exceptionLetterId: linkedEditElIds[0] ?? null,
        exceptionLetterNo:
          linkedEditElNos.length > 0 ? Array.from(new Set(linkedEditElNos)).join(', ') : null,
      } as any,
    });

    if (existing.syncedToMasterOrder) {
      await removeTicketFromMasterOrderAndSync(existing);
      await insertTicketIntoMasterOrderAndSync({ ...updated, items: normalizedEditItems });
      const refreshed = await prisma.formTiketOrderSulam.findUnique({ where: { id: updated.id } });
      if (refreshed) updated = refreshed;
    }

    return NextResponse.json({
      success: true,
      message: `Tiket ${updated.nomorTiket} berhasil diperbarui.`,
      data: { ...updated, items: parseSulamTicketItems(updated) },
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
  const auth = await requireAuthenticatedUser(request);
  if (!auth.user) return auth.response;

  try {
    const { allowed } = await isAuthorizedForSulamForm(
      request,
      'form_order_sulam',
      ['admin', 'super_admin'],
      null,
      'delete'
    );
    if (!allowed) {
      return NextResponse.json(
        { success: false, message: 'Akses ditolak. Hanya Super Admin dan Admin FE yang dapat menghapus Form Order Sulam.' },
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

    await prisma.sulamWaApprovalToken.deleteMany({ where: { ticketId: id, docType: 'ORDER' } }).catch(() => null);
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

