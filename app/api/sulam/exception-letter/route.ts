import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAuthenticatedUser } from '@/lib/auth';
import {
  extractRecordId,
  getLockedActorWilayah,
  isAuthorizedForSulamForm,
  normalizeActorWilayah,
  resolveSulamSessionActor,
  validateRegisteredSulamLokasi,
} from '@/lib/sulamFormSync';
import { canEditMenu } from '@/lib/menuAccess';
import { parseSulamPeriodParams } from '@/lib/sulamClassOptions';
import {
  doesElCoverLokasi,
  extractElWilayahList,
  parseElItemsJson,
  parseElLocations,
} from '@/lib/sulamExceptionHelper';
import {
  notifySulamElDecision,
  notifySulamElStage,
  resolveSulamBaseUrl,
  SulamWaStage,
} from '@/lib/sulamWhatsapp';

export const dynamic = 'force-dynamic';

async function generateNomorElSequence(): Promise<string> {
  const now = new Date();
  const yearMonth = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
  const prefix = `EL-${yearMonth}-`;
  const lastRow = await prisma.formExceptionLetterSulam.findFirst({
    where: { nomorEl: { startsWith: prefix } },
    orderBy: { id: 'desc' },
  });
  let nextNum = 1;
  if (lastRow?.nomorEl) {
    const parts = lastRow.nomorEl.split('-');
    const lastNum = parseInt(parts[2], 10);
    if (!isNaN(lastNum)) nextNum = lastNum + 1;
  }
  return `${prefix}${String(nextNum).padStart(4, '0')}`;
}

export async function GET(request: NextRequest) {
  const auth = await requireAuthenticatedUser(request);
  if (!auth.user) return auth.response;

  try {
    const { lockedWilayah } = await getLockedActorWilayah(request);
    const { searchParams } = new URL(request.url);
    if (searchParams.get('nextNumber') === 'true') {
      const nextNomorEl = await generateNomorElSequence();
      return NextResponse.json({ success: true, nextNomorEl });
    }
    const search = searchParams.get('search')?.trim() || '';
    const status = searchParams.get('status')?.trim() || '';
    const wilayah = searchParams.get('wilayah')?.trim().toUpperCase() || '';
    const lokasiQuery = searchParams.get('lokasi')?.trim().toUpperCase() || '';
    const approvedOnly = searchParams.get('approvedOnly') === 'true';
    const idParam = searchParams.get('id')?.trim() || '';
    const nomorElParam = searchParams.get('nomorEl')?.trim() || '';
    const period = parseSulamPeriodParams(searchParams);

    const whereConditions: any[] = [];
    if (idParam && !isNaN(Number(idParam))) {
      whereConditions.push({ id: Number(idParam) });
    }
    if (nomorElParam) {
      whereConditions.push({ nomorEl: nomorElParam });
    }
    if (period) {
      const wibOffsetMs = 7 * 60 * 60 * 1000;
      const startDate = new Date(Date.UTC(period.year, period.startMonth, 1, 0, 0, 0, 0) - wibOffsetMs);
      const endDate = new Date(Date.UTC(period.year, period.endMonth + 1, 0, 23, 59, 59, 999) - wibOffsetMs);
      whereConditions.push({ createdAt: { gte: startDate, lte: endDate } });
    }
    if (lockedWilayah) {
      whereConditions.push({ wilayah: { contains: lockedWilayah, mode: 'insensitive' } });
    }
    if (!lockedWilayah && wilayah && wilayah !== 'ALL') {
      whereConditions.push({ wilayah: { contains: wilayah, mode: 'insensitive' } });
    }
    if (approvedOnly) {
      whereConditions.push({ status: 'APPROVED' });
    } else if (status && status !== 'ALL') {
      if (status === 'PROSES_APPROVAL') {
        whereConditions.push({ status: { in: ['PROSES_APPROVAL', 'REVISI'] } });
      } else {
        whereConditions.push({ status });
      }
    }
    if (search) {
      whereConditions.push({
        OR: [
          { nomorEl: { contains: search, mode: 'insensitive' } },
          { noSurat: { contains: search, mode: 'insensitive' } },
          { lokasi: { contains: search, mode: 'insensitive' } },
          { wilayah: { contains: search, mode: 'insensitive' } },
          { pemohonName: { contains: search, mode: 'insensitive' } },
          { alasanDigunakan: { contains: search, mode: 'insensitive' } },
        ],
      });
    }

    const where = whereConditions.length > 0 ? { AND: whereConditions } : {};
    const statsWhere: any = lockedWilayah
      ? { wilayah: { contains: lockedWilayah, mode: 'insensitive' } }
      : {};

    const [rows, allStatuses, totalCount] = await Promise.all([
      prisma.formExceptionLetterSulam.findMany({
        where,
        orderBy: { id: 'desc' },
        take: 200,
      }),
      prisma.formExceptionLetterSulam.groupBy({
        by: ['status'],
        where: statsWhere,
        _count: { id: true },
      }),
      prisma.formExceptionLetterSulam.count({ where: statsWhere }),
    ]);

    const filteredRows = lokasiQuery
      ? rows.filter((r) => doesElCoverLokasi(r, lokasiQuery))
      : rows;

    const enriched = filteredRows.map((r) => ({
      ...r,
      docType: 'EL',
      items: parseElItemsJson(r),
    }));

    return NextResponse.json({
      success: true,
      data: enriched,
      stats: {
        total: totalCount,
        diajukan: allStatuses.find((s) => s.status === 'DIAJUKAN')?._count.id || 0,
        prosesApproval:
          (allStatuses.find((s) => s.status === 'PROSES_APPROVAL')?._count.id || 0) +
          (allStatuses.find((s) => s.status === 'REVISI')?._count.id || 0),
        approved: allStatuses.find((s) => s.status === 'APPROVED')?._count.id || 0,
        ditolak: allStatuses.find((s) => s.status === 'DITOLAK')?._count.id || 0,
        revisi: allStatuses.find((s) => s.status === 'REVISI')?._count.id || 0,
      },
    });
  } catch (error: any) {
    console.error('Error in GET /api/sulam/exception-letter:', error);
    return NextResponse.json(
      { success: false, message: 'Gagal memuat data Form Exception Letter.' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireAuthenticatedUser(request);
  if (!auth.user) return auth.response;

  try {
    const actor = await resolveSulamSessionActor(request);
    const lockedWilayah = actor ? normalizeActorWilayah(actor.role, actor.wilayah) : null;
    const body = await request.json();

    const sharedPemohonName = actor?.displayName || body?.pemohonName || 'User Wilayah';
    const sharedPemohonRole = actor?.role || body?.pemohonRole || 'user_wilayah';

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
          message: 'Akses ditolak. Anda tidak memiliki hak akses mengajukan Form Exception Letter (EL).',
        },
        { status: 403 }
      );
    }

    const lokList = parseElLocations(body?.lokasi);
    if (lokList.length === 0) {
      return NextResponse.json(
        { success: false, message: 'Lokasi ketidaksesuaian pada Form EL wajib diisi!' },
        { status: 400 }
      );
    }
    if (lokList.length > 10) {
      return NextResponse.json(
        { success: false, message: 'Maksimal 10 lokasi dalam 1 Form Exception Letter.' },
        { status: 400 }
      );
    }
    const itemsArr = Array.isArray(body?.items) ? body.items : [];
    const wilSet = new Set<string>();
    for (let i = 0; i < lokList.length; i++) {
      const lokCheck = await validateRegisteredSulamLokasi(lokList[i]);
      if (!lokCheck.ok) {
        return NextResponse.json(
          { success: false, message: `Lokasi #${i + 1}: ${lokCheck.reason}` },
          { status: 400 }
        );
      }
      if (lokCheck.wilayah) wilSet.add(lokCheck.wilayah);
    }
    const alasan = String(body?.alasanDigunakan || '').trim();
    if (!alasan) {
      return NextResponse.json(
        { success: false, message: 'Alasan digunakan pada Form EL wajib diisi!' },
        { status: 400 }
      );
    }
    const quantityText = String(body?.quantityText || '').trim();
    if (!quantityText) {
      return NextResponse.json(
        { success: false, message: 'Jumlah yang akan digunakan (Quantity) pada Form EL wajib diisi!' },
        { status: 400 }
      );
    }
    for (const it of itemsArr) {
      const w = String(it?.wilayah || '').trim().toUpperCase();
      if (w && w !== '-') wilSet.add(w);
    }
    if (body?.wilayah) {
      for (const w of String(body.wilayah).split(/[,;\n]+/)) {
        const clean = w.trim().toUpperCase();
        if (clean && clean !== '-') wilSet.add(clean);
      }
    }
    if (lockedWilayah) {
      for (const w of wilSet) {
        if (w !== lockedWilayah) {
          return NextResponse.json(
            {
              success: false,
              message: `Akses wilayah ditolak. Akun Anda bertugas di ${lockedWilayah}, sedangkan Form EL memuat ${w}.`,
            },
            { status: 403 }
          );
        }
      }
      if (wilSet.size === 0) wilSet.add(lockedWilayah);
    }

    const nomorEl = await generateNomorElSequence();
    const parsedTanggal = body?.tanggal ? new Date(body.tanggal) : new Date();
    const validTanggal = isNaN(parsedTanggal.getTime()) ? new Date() : parsedTanggal;
    const eksepsiKaliKeRaw = parseInt(String(body?.eksepsiKaliKe ?? '1'), 10);
    const eksepsiKaliKe = !isNaN(eksepsiKaliKeRaw) && eksepsiKaliKeRaw > 0 ? eksepsiKaliKeRaw : 1;

    const created = await prisma.formExceptionLetterSulam.create({
      data: {
        nomorEl,
        noSurat: nomorEl,
        tanggal: validTanggal,
        verifikasiCcp: Boolean(body?.verifikasiCcp),
        ketidaksesuaianProses:
          body?.ketidaksesuaianProses === undefined ? true : Boolean(body.ketidaksesuaianProses),
        lokasi: lokList.join(', '),
        wilayah: Array.from(wilSet).join(', ') || null,
        prosesAktivitas: body?.prosesAktivitas ? String(body.prosesAktivitas).trim() : 'Sulam',
        jenisKetidaksesuaian: body?.jenisKetidaksesuaian
          ? String(body.jenisKetidaksesuaian).trim()
          : null,
        alasanDigunakan: alasan,
        quantityText,
        eksepsiKaliKe,
        catatan: body?.catatan ? String(body.catatan).trim() : null,
        itemsJson: itemsArr.length > 0 ? JSON.stringify(itemsArr) : null,
        status: 'DIAJUKAN',
        pemohonName: sharedPemohonName,
        pemohonRole: sharedPemohonRole,
      },
    });

    await notifySulamElStage({
      elDoc: created,
      stage: 'kepala_wilayah',
      baseUrl: resolveSulamBaseUrl(request),
    });

    return NextResponse.json({
      success: true,
      message: `Form Exception Letter ${created.nomorEl} berhasil diajukan dan menunggu Approval Ka Wil → Ka Bag Planting PG → Manager FM (lalu Sn. Manager opsional tanpa WA).`,
      data: { ...created, docType: 'EL', items: parseElItemsJson(created) },
    });
  } catch (error: any) {
    console.error('Error in POST /api/sulam/exception-letter:', error);
    return NextResponse.json(
      { success: false, message: 'Gagal mengajukan Form Exception Letter.' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const { id, level, action = 'APPROVE', reason, catatan } = body;

    if (!id) {
      return NextResponse.json(
        { success: false, message: 'ID Form Exception Letter wajib disertakan!' },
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

    if (actor.role === 'kasbun_wil') {
      return NextResponse.json(
        { success: false, message: 'Akses ditolak. Akun Kasbun Wil hanya dapat melihat progres Form EL.' },
        { status: 403 }
      );
    }

    const hasApprovalEditAccess =
      actor.role === 'super_admin' || canEditMenu(actor, 'sulam', 'approval_order');
    if (!hasApprovalEditAccess) {
      return NextResponse.json(
        { success: false, message: 'Akses ditolak. Anda hanya memiliki izin View Only pada Approval Order.' },
        { status: 403 }
      );
    }

    const existing = await prisma.formExceptionLetterSulam.findUnique({ where: { id: Number(id) } });
    if (!existing) {
      return NextResponse.json(
        { success: false, message: 'Form Exception Letter tidak ditemukan.' },
        { status: 404 }
      );
    }

    const actionType = String(action || 'APPROVE').toUpperCase();
    const now = new Date();
    const cleanReason = reason ? String(reason).trim() : catatan ? String(catatan).trim() : '';
    const statusUpper = String(existing.status || '').toUpperCase();
    const isSuperAdmin = actor.role === 'super_admin';
    const isSuperOrAdmin = isSuperAdmin || actor.role === 'admin';

    if (actionType === 'REVERT' || actionType === 'BATAL') {
      if (!isSuperAdmin) {
        return NextResponse.json(
          { success: false, message: 'Hanya Super Admin yang dapat membatalkan tahap approval Form EL.' },
          { status: 403 }
        );
      }
      if (['DITOLAK', 'CLOSE'].includes(statusUpper)) {
        return NextResponse.json(
          { success: false, message: `Form EL ${existing.nomorEl} berstatus ${existing.status}.` },
          { status: 400 }
        );
      }

      const targetLevel = level !== undefined ? Number(level) : null;
      let revertLevel: 1 | 2 | 3 | 4 | null = null;
      if (targetLevel === 4 && existing.snManagerApprovedAt) revertLevel = 4;
      else if (targetLevel === 3 && existing.managerFmApprovedAt) revertLevel = 3;
      else if (targetLevel === 2 && existing.kaBagApprovedAt) revertLevel = 2;
      else if (targetLevel === 1 && existing.kaWilApprovedAt) revertLevel = 1;
      else if (!targetLevel) {
        if (existing.snManagerApprovedAt) revertLevel = 4;
        else if (existing.managerFmApprovedAt) revertLevel = 3;
        else if (existing.kaBagApprovedAt) revertLevel = 2;
        else if (existing.kaWilApprovedAt) revertLevel = 1;
      }

      if (!revertLevel) {
        return NextResponse.json(
          { success: false, message: `Tahap approval Form EL ${existing.nomorEl} belum bisa dibatalkan.` },
          { status: 400 }
        );
      }

      const revertData: any = {};
      if (revertLevel === 4) {
        revertData.snManagerApprovedByName = null;
        revertData.snManagerApprovedAt = null;
      } else if (revertLevel === 3) {
        revertData.managerFmApprovedByName = null;
        revertData.managerFmApprovedAt = null;
        revertData.approvedByName = null;
        revertData.approvedAt = null;
        revertData.status = existing.kaBagApprovedAt ? 'PROSES_APPROVAL' : 'DIAJUKAN';
      } else if (revertLevel === 2) {
        revertData.kaBagApprovedByName = null;
        revertData.kaBagApprovedAt = null;
        revertData.managerFmApprovedByName = null;
        revertData.managerFmApprovedAt = null;
        revertData.approvedByName = null;
        revertData.approvedAt = null;
        revertData.status = existing.kaWilApprovedAt ? 'PROSES_APPROVAL' : 'DIAJUKAN';
      } else if (revertLevel === 1) {
        revertData.kaWilApprovedByName = null;
        revertData.kaWilApprovedAt = null;
        revertData.kaBagApprovedByName = null;
        revertData.kaBagApprovedAt = null;
        revertData.managerFmApprovedByName = null;
        revertData.managerFmApprovedAt = null;
        revertData.approvedByName = null;
        revertData.approvedAt = null;
        revertData.status = 'DIAJUKAN';
      }

      const reverted = await prisma.formExceptionLetterSulam.update({
        where: { id: existing.id },
        data: revertData,
      });

      if (revertLevel <= 3) {
        const stageMap: Record<1 | 2 | 3, SulamWaStage> = {
          1: 'kepala_wilayah',
          2: 'ka_bag_planting_pg',
          3: 'manajer_fm',
        };
        await notifySulamElStage({
          elDoc: reverted,
          stage: stageMap[revertLevel as 1 | 2 | 3],
          baseUrl: resolveSulamBaseUrl(request),
          isRevert: true,
        });
      }

      return NextResponse.json({
        success: true,
        message: `Approval Level ${revertLevel} pada Form EL ${reverted.nomorEl} berhasil dibatalkan.`,
        data: { ...reverted, docType: 'EL', items: parseElItemsJson(reverted) },
      });
    }

    if (['DITOLAK', 'CLOSE'].includes(statusUpper)) {
      return NextResponse.json(
        { success: false, message: `Form EL ${existing.nomorEl} sudah berstatus final (${existing.status}).` },
        { status: 400 }
      );
    }

    // Level 4 (Senior Manager): opsional tanpa WA — boleh diisi kapan saja selama belum ditolak
    const requestedLevel = level !== undefined ? Number(level) : null;
    if (requestedLevel === 4) {
      if (!isSuperOrAdmin && actor.role !== 'senior_manager') {
        return NextResponse.json(
          { success: false, message: 'Akses ditolak. Tahap Sn. Manager hanya untuk Senior Manager.' },
          { status: 403 }
        );
      }
      if (actionType !== 'APPROVE') {
        return NextResponse.json(
          { success: false, message: 'Senior Manager hanya melakukan Approve pada Form EL.' },
          { status: 400 }
        );
      }
      if (existing.snManagerApprovedAt) {
        return NextResponse.json(
          { success: false, message: `Sn. Manager sudah menyetujui Form EL ${existing.nomorEl}.` },
          { status: 400 }
        );
      }
      const updatedSn = await prisma.formExceptionLetterSulam.update({
        where: { id: existing.id },
        data: {
          snManagerApprovedByName: actor.displayName,
          snManagerApprovedAt: now,
        },
      });
      return NextResponse.json({
        success: true,
        message: `Form EL ${updatedSn.nomorEl} telah ditandai APPROVED oleh Sn. Manager (${actor.displayName}).`,
        data: { ...updatedSn, docType: 'EL', items: parseElItemsJson(updatedSn) },
      });
    }

    let nextLevel: 1 | 2 | 3 | null = null;
    if (!existing.kaWilApprovedAt) nextLevel = 1;
    else if (!existing.kaBagApprovedAt) nextLevel = 2;
    else if (!existing.managerFmApprovedAt) nextLevel = 3;

    if (!nextLevel) {
      return NextResponse.json(
        { success: false, message: `Form EL ${existing.nomorEl} sudah disetujui hingga Manager FM.` },
        { status: 400 }
      );
    }

    if (requestedLevel && requestedLevel !== nextLevel) {
      return NextResponse.json(
        { success: false, message: `Proses Form EL harus berurutan. Saat ini berada di Level ${nextLevel}.` },
        { status: 400 }
      );
    }

    const levelRoleMap: Record<1 | 2 | 3, string> = {
      1: 'kepala_wilayah',
      2: 'ka_bag_planting_pg',
      3: 'manajer_fm',
    };
    const expectedRole = levelRoleMap[nextLevel];

    if (
      !isSuperOrAdmin &&
      actor.role !== expectedRole &&
      !(nextLevel === 3 && actor.role === 'manajer_fe')
    ) {
      return NextResponse.json(
        { success: false, message: `Akses ditolak. Tahap Level ${nextLevel} harus diproses oleh ${expectedRole}.` },
        { status: 403 }
      );
    }

    if (!isSuperOrAdmin && nextLevel === 1 && actor.wilayah) {
      const elWilList = extractElWilayahList(existing);
      if (elWilList.length > 0 && !elWilList.includes(actor.wilayah)) {
        return NextResponse.json(
          {
            success: false,
            message: `Akses wilayah ditolak. Akun Anda bertugas di ${actor.wilayah}, sedangkan Form EL ini untuk ${elWilList.join(', ')}.`,
          },
          { status: 403 }
        );
      }
    }

    if (actionType === 'TOLAK') {
      if (nextLevel !== 2 && !isSuperOrAdmin) {
        return NextResponse.json(
          { success: false, message: 'Tombol Tolak hanya tersedia pada tahap Level 2 (Ka Bag Planting PG).' },
          { status: 403 }
        );
      }
      const updated = await prisma.formExceptionLetterSulam.update({
        where: { id: existing.id },
        data: {
          status: 'DITOLAK',
          rejectedByName: actor.displayName,
          rejectedByRole: actor.role,
          rejectedAt: now,
          rejectReason: cleanReason || 'Ditolak saat proses approval Form EL',
        },
      });
      await notifySulamElDecision({
        elDoc: updated,
        decision: 'TOLAK',
        targetStage: 'kepala_wilayah',
        reason: updated.rejectReason,
        baseUrl: resolveSulamBaseUrl(request),
      });
      return NextResponse.json({
        success: true,
        message: `Form EL ${updated.nomorEl} telah ditolak.`,
        data: { ...updated, docType: 'EL', items: parseElItemsJson(updated) },
      });
    }

    if (actionType === 'REVISI') {
      if (nextLevel !== 2 && !isSuperOrAdmin) {
        return NextResponse.json(
          { success: false, message: 'Tombol Revisi hanya tersedia pada tahap Level 2 (Ka Bag Planting PG).' },
          { status: 403 }
        );
      }
      const updated = await prisma.formExceptionLetterSulam.update({
        where: { id: existing.id },
        data: {
          status: 'REVISI',
          revisionNote: cleanReason || 'Diminta revisi oleh approver',
          revisionByName: actor.displayName,
          revisionByRole: actor.role,
          revisionAt: now,
          kaWilApprovedByName: null,
          kaWilApprovedAt: null,
          revisionTargetRole: 'kepala_wilayah',
        },
      });
      await notifySulamElDecision({
        elDoc: updated,
        decision: 'REVISI',
        targetStage: 'kepala_wilayah',
        reason: updated.revisionNote,
        baseUrl: resolveSulamBaseUrl(request),
      });
      return NextResponse.json({
        success: true,
        message: `Form EL ${updated.nomorEl} dikembalikan untuk Revisi ke Ka Wil (Level 1).`,
        data: { ...updated, docType: 'EL', items: parseElItemsJson(updated) },
      });
    }

    // Default APPROVE
    const updateData: any = {
      catatan: catatan !== undefined ? catatan : existing.catatan,
      revisionNote: null,
      revisionByName: null,
      revisionByRole: null,
      revisionTargetRole: null,
      revisionAt: null,
    };

    if (nextLevel === 1) {
      updateData.kaWilApprovedByName = actor.displayName;
      updateData.kaWilApprovedAt = now;
      updateData.status = 'PROSES_APPROVAL';
    } else if (nextLevel === 2) {
      updateData.kaBagApprovedByName = actor.displayName;
      updateData.kaBagApprovedAt = now;
      updateData.status = 'PROSES_APPROVAL';
    } else if (nextLevel === 3) {
      // Opsi 1: Final APPROVED setelah Manager FM approve -> membuka order sulam untuk lokasi terkait
      updateData.managerFmApprovedByName = actor.displayName;
      updateData.managerFmApprovedAt = now;
      updateData.approvedByName = actor.displayName;
      updateData.approvedAt = now;
      updateData.status = 'APPROVED';
    }

    const updated = await prisma.formExceptionLetterSulam.update({
      where: { id: existing.id },
      data: updateData,
    });

    const waBaseUrl = resolveSulamBaseUrl(request);
    if (nextLevel === 1) {
      await notifySulamElStage({
        elDoc: updated,
        stage: 'ka_bag_planting_pg',
        baseUrl: waBaseUrl,
      });
    } else if (nextLevel === 2) {
      await notifySulamElStage({
        elDoc: updated,
        stage: 'manajer_fm',
        baseUrl: waBaseUrl,
      });
    }
    // Level 3 tidak mengirim WA ke Senior Manager

    return NextResponse.json({
      success: true,
      message:
        nextLevel === 3
          ? `Form EL ${updated.nomorEl} resmi APPROVED oleh Manager FM! Lokasi ${updated.lokasi} kini diizinkan untuk diajukan Order Sulam.`
          : `Form EL ${updated.nomorEl} disetujui Level ${nextLevel}.`,
      data: { ...updated, docType: 'EL', items: parseElItemsJson(updated) },
    });
  } catch (error: any) {
    console.error('Error in PATCH /api/sulam/exception-letter:', error);
    return NextResponse.json(
      { success: false, message: 'Gagal memproses approval Form Exception Letter.' },
      { status: 500 }
    );
  }
}

export async function PUT(request: NextRequest) {
  const auth = await requireAuthenticatedUser(request);
  if (!auth.user) return auth.response;

  try {
    const body = await request.json();
    const { id } = body;
    if (!id) {
      return NextResponse.json({ success: false, message: 'ID Form EL wajib disertakan!' }, { status: 400 });
    }

    const existing = await prisma.formExceptionLetterSulam.findUnique({ where: { id: Number(id) } });
    if (!existing) {
      return NextResponse.json({ success: false, message: 'Form EL tidak ditemukan.' }, { status: 404 });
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
      !existing.kaWilApprovedAt &&
      canEditMenu(actor, 'sulam', 'approval_order');

    if (!allowed && !isKawilRevisionEdit) {
      return NextResponse.json(
        {
          success: false,
          message: 'Akses ditolak. Hanya Super Admin/Admin FE atau Ka Wil (saat status Revisi) yang dapat mengubah Form EL.',
        },
        { status: 403 }
      );
    }

    const lokList = parseElLocations(body?.lokasi || existing.lokasi);
    if (lokList.length === 0) {
      return NextResponse.json({ success: false, message: 'Lokasi pada Form EL wajib diisi.' }, { status: 400 });
    }
    if (lokList.length > 10) {
      return NextResponse.json(
        { success: false, message: 'Maksimal 10 lokasi dalam 1 Form Exception Letter.' },
        { status: 400 }
      );
    }
    const editWilSet = new Set<string>();
    for (let i = 0; i < lokList.length; i++) {
      const lokCheck = await validateRegisteredSulamLokasi(lokList[i]);
      if (!lokCheck.ok) {
        return NextResponse.json(
          { success: false, message: `Lokasi #${i + 1}: ${lokCheck.reason}` },
          { status: 400 }
        );
      }
      if (lokCheck.wilayah) editWilSet.add(lokCheck.wilayah);
    }
    const editLockedWil =
      !allowed && isKawilRevisionEdit && actor?.wilayah && actor.wilayah !== 'ALL'
        ? actor.wilayah.trim().toUpperCase()
        : null;
    if (editLockedWil) {
      for (const w of editWilSet) {
        if (w !== editLockedWil) {
          return NextResponse.json(
            {
              success: false,
              message: `Akses wilayah ditolak. Akun Anda bertugas di ${editLockedWil}, sedangkan Form EL memuat ${w}.`,
            },
            { status: 403 }
          );
        }
      }
    }

    const parsedEditTanggal = body?.tanggal ? new Date(body.tanggal) : null;
    const validEditTanggal =
      parsedEditTanggal && !isNaN(parsedEditTanggal.getTime()) ? parsedEditTanggal : undefined;

    const updated = await prisma.formExceptionLetterSulam.update({
      where: { id: existing.id },
      data: {
        noSurat: body?.noSurat !== undefined ? (body.noSurat ? String(body.noSurat).trim() : null) : existing.noSurat,
        ...(validEditTanggal ? { tanggal: validEditTanggal } : {}),
        verifikasiCcp:
          body?.verifikasiCcp !== undefined ? Boolean(body.verifikasiCcp) : existing.verifikasiCcp,
        ketidaksesuaianProses:
          body?.ketidaksesuaianProses !== undefined
            ? Boolean(body.ketidaksesuaianProses)
            : existing.ketidaksesuaianProses,
        lokasi: lokList.join(', '),
        wilayah:
          Array.from(editWilSet).join(', ') ||
          (body?.wilayah !== undefined
            ? body.wilayah
              ? String(body.wilayah).trim().toUpperCase()
              : null
            : existing.wilayah),
        ...(Array.isArray(body?.items) ? { itemsJson: JSON.stringify(body.items) } : {}),
        prosesAktivitas:
          body?.prosesAktivitas !== undefined ? String(body.prosesAktivitas || 'Sulam').trim() : existing.prosesAktivitas,
        jenisKetidaksesuaian:
          body?.jenisKetidaksesuaian !== undefined
            ? String(body.jenisKetidaksesuaian || '').trim() || null
            : existing.jenisKetidaksesuaian,
        alasanDigunakan:
          body?.alasanDigunakan !== undefined
            ? String(body.alasanDigunakan || '').trim() || null
            : existing.alasanDigunakan,
        quantityText:
          body?.quantityText !== undefined
            ? String(body.quantityText || '').trim() || null
            : existing.quantityText,
        eksepsiKaliKe:
          body?.eksepsiKaliKe !== undefined
            ? Math.max(1, parseInt(String(body.eksepsiKaliKe), 10) || 1)
            : existing.eksepsiKaliKe,
        catatan:
          body?.catatan !== undefined ? String(body.catatan || '').trim() || null : existing.catatan,
      },
    });

    return NextResponse.json({
      success: true,
      message: `Form Exception Letter ${updated.nomorEl} berhasil diperbarui.`,
      data: { ...updated, docType: 'EL', items: parseElItemsJson(updated) },
    });
  } catch (error: any) {
    console.error('Error in PUT /api/sulam/exception-letter:', error);
    return NextResponse.json(
      { success: false, message: 'Gagal memperbarui Form Exception Letter.' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const auth = await requireAuthenticatedUser(request);
  if (!auth.user) return auth.response;

  try {
    const id = await extractRecordId(request);
    if (!id) {
      return NextResponse.json({ success: false, message: 'ID Form EL wajib disertakan!' }, { status: 400 });
    }

    const { allowed } = await isAuthorizedForSulamForm(
      request,
      'form_order_sulam',
      ['admin', 'super_admin'],
      null,
      'delete'
    );
    if (!allowed) {
      return NextResponse.json(
        { success: false, message: 'Hanya Super Admin / Admin FE yang dapat menghapus Form EL.' },
        { status: 403 }
      );
    }

    const existing = await prisma.formExceptionLetterSulam.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ success: false, message: 'Form EL tidak ditemukan.' }, { status: 404 });
    }

    await prisma.sulamWaApprovalToken.deleteMany({ where: { ticketId: id, docType: 'EL' } }).catch(() => null);
    await prisma.formExceptionLetterSulam.delete({ where: { id } });
    return NextResponse.json({
      success: true,
      message: `Form Exception Letter ${existing.nomorEl} berhasil dihapus.`,
    });
  } catch (error: any) {
    console.error('Error in DELETE /api/sulam/exception-letter:', error);
    return NextResponse.json(
      { success: false, message: 'Gagal menghapus Form Exception Letter.' },
      { status: 500 }
    );
  }
}
