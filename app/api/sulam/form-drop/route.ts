import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAuthenticatedUser } from '@/lib/auth';
import {
  extractRecordId,
  getLockedActorWilayah,
  isAuthorizedForSulamForm,
  resolveSulamSessionActor,
  resolveSulamSpekRit,
  syncListSulamTable,
  validateRegisteredSulamLokasi,
} from '@/lib/sulamFormSync';

function parseDecimalRit(val: unknown): number {
  const cleaned = String(val ?? '')
    .trim()
    .replace(/,/g, '.');
  const num = parseFloat(cleaned);
  return Number.isFinite(num) && num > 0 ? Number(num.toFixed(4)) : 0;
}
import {
  computeConvertedDropRit,
  inferJenisFromSpekBibit,
  resolveJenisSpekPair,
  splitJenisSpekPrefix,
} from '@/lib/sulamClassOptions';

export const dynamic = 'force-dynamic';

function buildEffectiveDropClass(
  cleanJenisOrder: string | null,
  cleanKelas: string | null,
  locationJenis?: string | null
): { matchLabel: string | null; bibitOrderedToStore: string | null; resolvedKelasBibit: string | null } {
  const inferredJenis = inferJenisFromSpekBibit(cleanJenisOrder || cleanKelas);
  const dropPrefix = splitJenisSpekPrefix(cleanKelas).jenis || inferredJenis;
  const fallbackJenis = (locationJenis || '').trim().toUpperCase();
  const effectiveJenis = dropPrefix || fallbackJenis;
  const effectiveSpek = cleanJenisOrder || (cleanKelas ? splitJenisSpekPrefix(cleanKelas).spek : '');
  const matchLabel =
    effectiveJenis && effectiveSpek && effectiveSpek !== '-'
      ? `${effectiveJenis} - ${effectiveSpek}`
      : cleanJenisOrder || cleanKelas || null;

  const cleanEffectiveSpek =
    effectiveSpek && effectiveSpek !== '-'
      ? effectiveSpek
      : cleanKelas
      ? splitJenisSpekPrefix(cleanKelas).spek
      : '';
  const bibitOrderedToStore =
    cleanEffectiveSpek && cleanEffectiveSpek !== '-'
      ? cleanEffectiveSpek
      : cleanJenisOrder || cleanKelas || null;

  const resolvedKelasBibit =
    cleanKelas ||
    (effectiveJenis && effectiveSpek && effectiveSpek !== '-'
      ? `${effectiveJenis} - ${effectiveSpek}`
      : cleanJenisOrder || null);

  return { matchLabel, bibitOrderedToStore, resolvedKelasBibit };
}

async function resolveMatchingOrderForDrop(
  cleanLokasi: string,
  targetBibitLabel: string | null,
  explicitOrderId?: number | null,
  locationJenis?: string | null
) {
  const targetPair = resolveJenisSpekPair(targetBibitLabel, locationJenis);
  if (explicitOrderId && !isNaN(Number(explicitOrderId))) {
    const ord = await prisma.masterDataOrderSulam.findUnique({ where: { id: Number(explicitOrderId) } });
    if (ord && ord.lokasi.trim().toUpperCase() === cleanLokasi) {
      const ordPair = resolveJenisSpekPair(ord.spekBibit, locationJenis);
      if (!targetPair.pairKey || ordPair.pairKey === targetPair.pairKey) {
        return ord;
      }
    }
  }
  const orders = await prisma.masterDataOrderSulam.findMany({
    where: { lokasi: cleanLokasi },
    orderBy: [{ tanggalOrder: 'desc' }, { id: 'desc' }],
  });
  if (orders.length === 0) return null;
  if (targetPair.pairKey) {
    const pairMatch = orders.find(
      (o) => resolveJenisSpekPair(o.spekBibit, locationJenis).pairKey === targetPair.pairKey
    );
    return pairMatch || null;
  }
  return orders[0];
}

async function buildMasterDropUnitPayloads(params: {
  cleanLokasi: string;
  resolvedOrderId: number | null;
  dropDate: Date;
  matchedOrder: { spekBibit?: string | null; tanggalOrder?: Date | null } | null;
  bibitOrderedToStore: string | null;
  cleanJenisOrder: string | null;
  cleanKelas: string | null;
  nCD: number;
  nFuso: number;
  tanggalMasukSistem: Date;
  namaPenginput: string | null;
}) {
  const {
    cleanLokasi,
    resolvedOrderId,
    dropDate,
    matchedOrder,
    bibitOrderedToStore,
    cleanJenisOrder,
    cleanKelas,
    nCD,
    nFuso,
    tanggalMasukSistem,
    namaPenginput,
  } = params;

  const spekLookupKey =
    bibitOrderedToStore || cleanJenisOrder || cleanKelas || matchedOrder?.spekBibit;
  const { stdRitCD, stdRitFuso, canonicalSpek } = await resolveSulamSpekRit(spekLookupKey);
  const rawBaseBibit = bibitOrderedToStore || matchedOrder?.spekBibit;
  const strippedBase = rawBaseBibit ? splitJenisSpekPrefix(rawBaseBibit).spek : null;
  const finalBibitOrdered =
    canonicalSpek || (strippedBase && strippedBase !== '-' ? strippedBase : rawBaseBibit);

  const payloads: any[] = [];
  if (nCD > 0) {
    payloads.push({
      lokasi: cleanLokasi,
      orderId: resolvedOrderId,
      tanggal: dropDate,
      bibitOrdered: finalBibitOrdered,
      stdRit: stdRitCD,
      jumlahRit: Number(nCD.toFixed(2)),
      hasilBtg: Math.round(nCD * stdRitCD),
      jenisUnit: 'CD',
      tanggalOrder: matchedOrder?.tanggalOrder || null,
      statusDrop: 'V',
      tanggalMasukSistem,
      namaPenginput,
    });
  }
  if (nFuso > 0) {
    payloads.push({
      lokasi: cleanLokasi,
      orderId: resolvedOrderId,
      tanggal: dropDate,
      bibitOrdered: finalBibitOrdered,
      stdRit: stdRitFuso,
      jumlahRit: computeConvertedDropRit(0, nFuso, stdRitCD, stdRitFuso),
      hasilBtg: Math.round(nFuso * stdRitFuso),
      jenisUnit: 'FUSO',
      tanggalOrder: matchedOrder?.tanggalOrder || null,
      statusDrop: 'V',
      tanggalMasukSistem,
      namaPenginput,
    });
  }

  const convertedTotalRit = computeConvertedDropRit(nCD, nFuso, stdRitCD, stdRitFuso);
  return { payloads, convertedTotalRit };
}

async function findLinkedMasterDropRows(existing: {
  lokasi: string;
  tanggal: Date | null;
  cd: number;
  fuso: number;
  kelasBibit: string | null;
  jenisBibitOrder: string | null;
}) {
  const oldCap = await resolveSulamSpekRit(existing.jenisBibitOrder || existing.kelasBibit);
  const oldConvertedRit = computeConvertedDropRit(
    existing.cd || 0,
    existing.fuso || 0,
    oldCap.stdRitCD,
    oldCap.stdRitFuso
  );
  const dateFilter = existing.tanggal ? { tanggal: existing.tanggal } : {};

  if ((existing.cd || 0) > 0 && (existing.fuso || 0) > 0) {
    const fusoConverted = computeConvertedDropRit(0, existing.fuso, oldCap.stdRitCD, oldCap.stdRitFuso);
    const [cdRow, fusoRow] = await Promise.all([
      prisma.masterDataDropBibitSulam.findFirst({
        where: { lokasi: existing.lokasi, jenisUnit: 'CD', jumlahRit: Number(existing.cd.toFixed(2)), ...dateFilter },
        orderBy: { id: 'desc' },
      }),
      prisma.masterDataDropBibitSulam.findFirst({
        where: { lokasi: existing.lokasi, jenisUnit: { in: ['FUSO', 'FS'] }, jumlahRit: fusoConverted, ...dateFilter },
        orderBy: { id: 'desc' },
      }),
    ]);
    const splitMatched = [cdRow, fusoRow].filter((r): r is NonNullable<typeof r> => Boolean(r));
    if (splitMatched.length > 0) return splitMatched;

    const legacyCombined = await prisma.masterDataDropBibitSulam.findFirst({
      where: { lokasi: existing.lokasi, jenisUnit: 'CD + FUSO', ...dateFilter },
      orderBy: { id: 'desc' },
    });
    if (legacyCombined) return [legacyCombined];
  } else {
    const singleRow = await prisma.masterDataDropBibitSulam.findFirst({
      where: {
        lokasi: existing.lokasi,
        jenisUnit: (existing.fuso || 0) > 0 ? { in: ['FUSO', 'FS'] } : 'CD',
        ...dateFilter,
      },
      orderBy: { id: 'desc' },
    });
    if (singleRow) return [singleRow];
  }

  const fallbackRow = await prisma.masterDataDropBibitSulam.findFirst({
    where: {
      lokasi: existing.lokasi,
      jumlahRit: { in: [oldConvertedRit, (existing.cd || 0) + (existing.fuso || 0)] },
    },
    orderBy: { id: 'desc' },
  });
  return fallbackRow ? [fallbackRow] : [];
}

// GET: Ambil daftar riwayat input form drop sulam
export async function GET(request: NextRequest) {
  const auth = await requireAuthenticatedUser(request);
  if (!auth.user) return auth.response;

  try {
    const { lockedWilayah } = await getLockedActorWilayah(request);
    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search')?.trim() || '';
    const wilayah = searchParams.get('wilayah')?.trim().toUpperCase() || '';
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
    const limit = Math.max(1, Math.min(100, parseInt(searchParams.get('limit') || '50', 10)));
    const skip = (page - 1) * limit;

    const where: any = {};
    if (search) {
      where.OR = [
        { lokasi: { contains: search, mode: 'insensitive' } },
        { wilayah: { contains: search, mode: 'insensitive' } },
        { kelasBibit: { contains: search, mode: 'insensitive' } },
        { jenisBibitOrder: { contains: search, mode: 'insensitive' } },
        { namaPenginput: { contains: search, mode: 'insensitive' } },
      ];
    }
    const effectiveWilayah = lockedWilayah || (wilayah && wilayah !== 'ALL' ? wilayah : '');
    if (effectiveWilayah) {
      where.wilayah = { equals: effectiveWilayah, mode: 'insensitive' };
    }

    const [total, rawData] = await Promise.all([
      prisma.formDropSulam.count({ where }),
      prisma.formDropSulam.findMany({
        where,
        orderBy: [{ tanggal: 'desc' }, { id: 'desc' }],
        skip,
        take: limit,
      }),
    ]);

    const missingRows = rawData.filter((r) => !r.namaPenginput);
    let data = rawData;
    if (missingRows.length > 0) {
      const missingLocs = Array.from(new Set(missingRows.map((r) => r.lokasi)));
      const masterCandidates = await prisma.masterDataDropBibitSulam.findMany({
        where: {
          lokasi: { in: missingLocs },
          namaPenginput: { not: null },
        },
        select: {
          lokasi: true,
          tanggal: true,
          jenisUnit: true,
          jumlahRit: true,
          namaPenginput: true,
        },
        orderBy: { id: 'desc' },
      });
      data = rawData.map((row) => {
        if (row.namaPenginput) return row;
        const rowDate = row.tanggal ? row.tanggal.toISOString().slice(0, 10) : '';
        const matchExact = masterCandidates.find((m) => {
          if (m.lokasi !== row.lokasi || !m.namaPenginput) return false;
          const mDate = m.tanggal ? m.tanggal.toISOString().slice(0, 10) : '';
          if (rowDate && mDate && rowDate !== mDate) return false;
          const unitUpper = (m.jenisUnit || '').toUpperCase();
          if ((row.cd || 0) > 0 && (row.fuso || 0) === 0 && unitUpper !== 'CD') return false;
          if ((row.fuso || 0) > 0 && (row.cd || 0) === 0 && unitUpper !== 'FUSO' && unitUpper !== 'FS') return false;
          return true;
        });
        const matchSameDate =
          matchExact ||
          masterCandidates.find((m) => {
            if (m.lokasi !== row.lokasi || !m.namaPenginput) return false;
            const mDate = m.tanggal ? m.tanggal.toISOString().slice(0, 10) : '';
            return Boolean(rowDate && mDate && rowDate === mDate);
          });
        return {
          ...row,
          namaPenginput: matchSameDate?.namaPenginput || null,
        };
      });
    }

    return NextResponse.json({
      success: true,
      data,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error: any) {
    console.error('Error in GET /api/sulam/form-drop:', error);
    return NextResponse.json(
      { success: false, message: 'Gagal mengambil data form drop sulam.' },
      { status: 500 }
    );
  }
}

// POST: Simpan 1 atau banyak transaksi drop sulam sekaligus
export async function POST(request: NextRequest) {
  const auth = await requireAuthenticatedUser(request);
  if (!auth.user) return auth.response;

  try {
    const { allowed } = await isAuthorizedForSulamForm(
      request,
      'form_drop_sulam',
      ['admin', 'super_admin', 'kepala_wilayah', 'user_planting'],
      null,
      'create'
    );
    if (!allowed) {
      return NextResponse.json(
        {
          success: false,
          message: 'Akses ditolak. Anda tidak memiliki hak akses untuk menginput Form Drop Sulam.',
        },
        { status: 403 }
      );
    }

    const { actor, lockedWilayah } = await getLockedActorWilayah(request);
    const namaPenginput = actor?.displayName ? actor.displayName.trim() : null;

    const body = await request.json();
    const rawItems: any[] = Array.isArray(body?.items) ? body.items : [body];
    if (rawItems.length === 0) {
      return NextResponse.json({ success: false, message: 'Minimal 1 lokasi drop wajib diisi!' }, { status: 400 });
    }

    const statusLokByLokasi = new Map<string, { jenis: string | null; strucPlant: string | null }>();
    for (let i = 0; i < rawItems.length; i++) {
      const it = rawItems[i];
      if (!it?.lokasi || !String(it.lokasi).trim()) {
        return NextResponse.json(
          { success: false, message: `Baris ${i + 1}: Lokasi petak wajib dipilih!` },
          { status: 400 }
        );
      }
      const lokCheck = await validateRegisteredSulamLokasi(it.lokasi);
      if (!lokCheck.ok) {
        return NextResponse.json(
          { success: false, message: `Baris ${i + 1}: ${lokCheck.reason}` },
          { status: 400 }
        );
      }
      if (!it?.tanggal || !String(it.tanggal).trim() || isNaN(new Date(it.tanggal).getTime())) {
        return NextResponse.json(
          { success: false, message: `Baris ${i + 1} (${lokCheck.lokasi}): Tanggal drop wajib dipilih!` },
          { status: 400 }
        );
      }
      if (!it?.jenisBibitOrder || !String(it.jenisBibitOrder).trim()) {
        return NextResponse.json(
          { success: false, message: `Baris ${i + 1} (${lokCheck.lokasi}): Jenis Bibit Order wajib dipilih!` },
          { status: 400 }
        );
      }
      const nCD = parseDecimalRit(it.cd);
      const nFuso = parseDecimalRit(it.fuso);
      if (nCD + nFuso <= 0) {
        return NextResponse.json(
          { success: false, message: `Baris ${i + 1} (${lokCheck.lokasi}): Minimal Rit CD atau Rit Fuso harus lebih dari 0!` },
          { status: 400 }
        );
      }

      const cleanLokCheck = lokCheck.lokasi;
      let statusLok = statusLokByLokasi.get(cleanLokCheck);
      if (!statusLok) {
        const found = await prisma.masterStatusLokasi.findFirst({
          where: { lokasi: cleanLokCheck },
          select: { jenis: true, strucPlant: true },
        });
        statusLok = {
          jenis: found?.jenis || null,
          strucPlant: found?.strucPlant || lokCheck.wilayah || null,
        };
        statusLokByLokasi.set(cleanLokCheck, statusLok);
      }
      if (lockedWilayah) {
        const itemWil = it.wilayah ? String(it.wilayah).trim().toUpperCase() : '';
        const masterWil = statusLok.strucPlant ? statusLok.strucPlant.trim().toUpperCase() : '';
        const effectiveCheckWil = masterWil || itemWil;
        if (effectiveCheckWil && effectiveCheckWil !== lockedWilayah) {
          return NextResponse.json(
            {
              success: false,
              message: `Akses wilayah ditolak. Akun Anda bertugas di ${lockedWilayah}, sedangkan lokasi ${cleanLokCheck} berada di ${effectiveCheckWil}.`,
            },
            { status: 403 }
          );
        }
      }
    }

    const createdList: any[] = [];
    for (const it of rawItems) {
      const cleanLokasi = String(it.lokasi).trim().toUpperCase();
      const statusLok = statusLokByLokasi.get(cleanLokasi);
      const cleanWilayah =
        (statusLok?.strucPlant ? statusLok.strucPlant.trim().toUpperCase() : null) ||
        (it.wilayah ? String(it.wilayah).trim().toUpperCase() : null) ||
        lockedWilayah ||
        null;
      const dropDate = it.tanggal ? new Date(it.tanggal) : new Date();
      const nCD = parseDecimalRit(it.cd);
      const nFuso = parseDecimalRit(it.fuso);
      const cleanKelas = it.kelasBibit ? String(it.kelasBibit).trim() : null;
      const cleanJenisOrder = it.jenisBibitOrder ? String(it.jenisBibitOrder).trim() : null;
      const { matchLabel, bibitOrderedToStore, resolvedKelasBibit } = buildEffectiveDropClass(
        cleanJenisOrder,
        cleanKelas,
        statusLok?.jenis
      );
      const matchedOrder = await resolveMatchingOrderForDrop(
        cleanLokasi,
        matchLabel,
        it.orderId ? Number(it.orderId) : null,
        statusLok?.jenis
      );
      const resolvedOrderId = matchedOrder?.id ?? null;

      const { payloads: dropPayloads } = await buildMasterDropUnitPayloads({
        cleanLokasi,
        resolvedOrderId,
        dropDate,
        matchedOrder,
        bibitOrderedToStore,
        cleanJenisOrder,
        cleanKelas,
        nCD,
        nFuso,
        tanggalMasukSistem: new Date(),
        namaPenginput,
      });

      const createdForm = await prisma.formDropSulam.create({
        data: {
          lokasi: cleanLokasi,
          wilayah: cleanWilayah,
          tanggal: dropDate,
          cd: nCD,
          fuso: nFuso,
          kelasBibit: resolvedKelasBibit,
          jenisBibitOrder: cleanJenisOrder,
          orderId: resolvedOrderId,
          namaPenginput,
        },
      });
      createdList.push(createdForm);

      try {
        for (const payload of dropPayloads) {
          await prisma.masterDataDropBibitSulam.create({ data: payload });
        }
      } catch (e) {
        console.warn('Sync to MasterDataDropBibitSulam error:', e);
      }
    }

    try {
      await syncListSulamTable();
    } catch (e) {
      console.warn('Sync to ListSulam error:', e);
    }

    const summaryLocs = createdList.map((c) => c.lokasi).join(', ');
    return NextResponse.json({
      success: true,
      message: `${createdList.length} data Form Drop Sulam (${summaryLocs}) berhasil disimpan dan ListSulam telah diperbarui.`,
      data: createdList.length === 1 ? createdList[0] : createdList,
    });
  } catch (error: any) {
    console.error('Error in POST /api/sulam/form-drop:', error);
    return NextResponse.json(
      { success: false, message: 'Gagal menyimpan form drop sulam.' },
      { status: 500 }
    );
  }
}

// PUT: Edit data transaksi Form Drop Sulam dan sinkronkan ke MasterDataDropBibitSulam & ListSulam
export async function PUT(request: NextRequest) {
  const auth = await requireAuthenticatedUser(request);
  if (!auth.user) return auth.response;

  try {
    const { allowed } = await isAuthorizedForSulamForm(
      request,
      'form_drop_sulam',
      ['admin', 'super_admin'],
      null,
      'edit'
    );
    if (!allowed) {
      return NextResponse.json(
        { success: false, message: 'Akses ditolak untuk mengubah Form Drop Sulam.' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const { id, lokasi, wilayah, tanggal, cd, fuso, kelasBibit, jenisBibitOrder, orderId } = body;

    if (!id) {
      return NextResponse.json({ success: false, message: 'ID drop wajib disertakan!' }, { status: 400 });
    }
    if (!lokasi || !String(lokasi).trim()) {
      return NextResponse.json({ success: false, message: 'Lokasi wajib dipilih!' }, { status: 400 });
    }
    const lokCheck = await validateRegisteredSulamLokasi(lokasi);
    if (!lokCheck.ok) {
      return NextResponse.json({ success: false, message: lokCheck.reason }, { status: 400 });
    }
    if (!tanggal || !String(tanggal).trim() || isNaN(new Date(tanggal).getTime())) {
      return NextResponse.json({ success: false, message: 'Tanggal drop wajib dipilih!' }, { status: 400 });
    }
    if (!jenisBibitOrder || !String(jenisBibitOrder).trim()) {
      return NextResponse.json({ success: false, message: 'Jenis Bibit Order wajib dipilih!' }, { status: 400 });
    }

    const nCD = parseDecimalRit(cd);
    const nFuso = parseDecimalRit(fuso);
    if (nCD + nFuso <= 0) {
      return NextResponse.json(
        { success: false, message: 'Minimal salah satu jenis rit (CD atau Fuso) harus lebih dari 0!' },
        { status: 400 }
      );
    }

    const existing = await prisma.formDropSulam.findUnique({ where: { id: Number(id) } });
    if (!existing) {
      return NextResponse.json({ success: false, message: 'Data form drop sulam tidak ditemukan.' }, { status: 404 });
    }

    const cleanLokasi = lokCheck.lokasi;
    const cleanWilayah = wilayah ? String(wilayah).trim().toUpperCase() : null;
    const newDropDate = tanggal ? new Date(tanggal) : existing.tanggal || new Date();
    const cleanKelas = kelasBibit?.trim() || null;
    const cleanJenisOrder = jenisBibitOrder?.trim() || null;

    const statusLok = await prisma.masterStatusLokasi.findFirst({
      where: { lokasi: cleanLokasi },
      select: { jenis: true },
    });
    const { matchLabel, bibitOrderedToStore, resolvedKelasBibit } = buildEffectiveDropClass(
      cleanJenisOrder,
      cleanKelas,
      statusLok?.jenis
    );
    const matchedOrder = await resolveMatchingOrderForDrop(
      cleanLokasi,
      matchLabel,
      orderId ? Number(orderId) : existing.orderId,
      statusLok?.jenis
    );
    const resolvedOrderId = matchedOrder?.id ?? null;

    const editActor = await resolveSulamSessionActor(request);
    const fallbackPenginput = editActor?.displayName ? editActor.displayName.trim() : null;
    const linkedRows = await findLinkedMasterDropRows(existing);
    const preservedPenginput =
      existing.namaPenginput ||
      linkedRows.find((r) => Boolean(r.namaPenginput))?.namaPenginput ||
      fallbackPenginput;

    const updated = await prisma.formDropSulam.update({
      where: { id: existing.id },
      data: {
        lokasi: cleanLokasi,
        wilayah: cleanWilayah,
        tanggal: newDropDate,
        cd: nCD,
        fuso: nFuso,
        kelasBibit: resolvedKelasBibit,
        jenisBibitOrder: cleanJenisOrder,
        orderId: resolvedOrderId,
        namaPenginput: preservedPenginput,
      },
    });

    let newConvertedRit = 0;
    try {
      const preservedSistemDate =
        linkedRows[0]?.tanggalMasukSistem || existing.createdAt || new Date();

      const built = await buildMasterDropUnitPayloads({
        cleanLokasi,
        resolvedOrderId,
        dropDate: newDropDate,
        matchedOrder,
        bibitOrderedToStore,
        cleanJenisOrder,
        cleanKelas,
        nCD,
        nFuso,
        tanggalMasukSistem: preservedSistemDate,
        namaPenginput: preservedPenginput,
      });
      newConvertedRit = built.convertedTotalRit;

      if (linkedRows.length > 0) {
        await prisma.masterDataDropBibitSulam.deleteMany({
          where: { id: { in: linkedRows.map((r) => r.id) } },
        });
      }
      for (const payload of built.payloads) {
        await prisma.masterDataDropBibitSulam.create({ data: payload });
      }
    } catch (e) {
      console.warn('Sync edit to MasterDataDropBibitSulam error:', e);
    }

    try {
      await syncListSulamTable();
    } catch (e) {
      console.warn('Sync edit drop to ListSulam error:', e);
    }

    return NextResponse.json({
      success: true,
      message: `Data Form Drop Sulam lokasi ${cleanLokasi} berhasil diperbarui (${newConvertedRit} Rit CD).`,
      data: updated,
    });
  } catch (error: any) {
    console.error('Error in PUT /api/sulam/form-drop:', error);
    return NextResponse.json(
      { success: false, message: 'Gagal memperbarui data form drop sulam.' },
      { status: 500 }
    );
  }
}

// DELETE: Hapus transaksi Form Drop Sulam dan sinkronkan ulang MasterDataDropBibitSulam & ListSulam
export async function DELETE(request: NextRequest) {
  const auth = await requireAuthenticatedUser(request);
  if (!auth.user) return auth.response;

  try {
    const { allowed } = await isAuthorizedForSulamForm(
      request,
      'form_drop_sulam',
      ['admin', 'super_admin'],
      null,
      'delete'
    );
    if (!allowed) {
      return NextResponse.json(
        { success: false, message: 'Akses ditolak untuk menghapus Form Drop Sulam.' },
        { status: 403 }
      );
    }

    const id = await extractRecordId(request);
    if (!id) {
      return NextResponse.json({ success: false, message: 'ID drop wajib disertakan!' }, { status: 400 });
    }

    const existing = await prisma.formDropSulam.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ success: false, message: 'Data form drop sulam tidak ditemukan.' }, { status: 404 });
    }

    await prisma.formDropSulam.delete({ where: { id } });

    try {
      const linkedRows = await findLinkedMasterDropRows(existing);
      if (linkedRows.length > 0) {
        await prisma.masterDataDropBibitSulam.deleteMany({
          where: { id: { in: linkedRows.map((r) => r.id) } },
        });
      }
    } catch (e) {
      console.warn('Sync delete to MasterDataDropBibitSulam error:', e);
    }

    try {
      await syncListSulamTable();
    } catch (e) {
      console.warn('Sync delete drop to ListSulam error:', e);
    }

    return NextResponse.json({
      success: true,
      message: `Data Form Drop Sulam lokasi ${existing.lokasi} berhasil dihapus dan ListSulam disinkronkan.`,
    });
  } catch (error: any) {
    console.error('Error in DELETE /api/sulam/form-drop:', error);
    return NextResponse.json(
      { success: false, message: 'Gagal menghapus data form drop sulam.' },
      { status: 500 }
    );
  }
}

