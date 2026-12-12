import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import {
  extractRecordId,
  getLockedActorWilayah,
  isAuthorizedForSulamForm,
  resolveSulamSessionActor,
  resolveSulamSpekRit,
  syncListSulamTable,
} from '@/lib/sulamFormSync';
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

  const isDifferentJenis = Boolean(dropPrefix && (!fallbackJenis || dropPrefix !== fallbackJenis));
  const bibitOrderedToStore = isDifferentJenis
    ? `${dropPrefix} - ${effectiveSpek && effectiveSpek !== '-' ? effectiveSpek : splitJenisSpekPrefix(cleanKelas).spek}`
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

// GET: Ambil daftar riwayat input form drop sulam
export async function GET(request: NextRequest) {
  try {
    const { actor, lockedWilayah } = await getLockedActorWilayah(request);
    const namaPenginput = actor?.displayName ? actor.displayName.trim() : null;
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
      ];
    }
    const effectiveWilayah = lockedWilayah || (wilayah && wilayah !== 'ALL' ? wilayah : '');
    if (effectiveWilayah) {
      where.wilayah = { equals: effectiveWilayah, mode: 'insensitive' };
    }

    const [total, data] = await Promise.all([
      prisma.formDropSulam.count({ where }),
      prisma.formDropSulam.findMany({
        where,
        orderBy: [{ tanggal: 'desc' }, { id: 'desc' }],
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
      const nCD = Math.max(0, parseInt(it.cd, 10) || 0);
      const nFuso = Math.max(0, parseInt(it.fuso, 10) || 0);
      if (nCD + nFuso <= 0) {
        return NextResponse.json(
          { success: false, message: `Baris ${i + 1} (${it.lokasi}): Minimal Rit CD atau Rit Fuso harus lebih dari 0!` },
          { status: 400 }
        );
      }

      const cleanLokCheck = String(it.lokasi).trim().toUpperCase();
      let statusLok = statusLokByLokasi.get(cleanLokCheck);
      if (!statusLok) {
        const found = await prisma.masterStatusLokasi.findFirst({
          where: { lokasi: cleanLokCheck },
          select: { jenis: true, strucPlant: true },
        });
        statusLok = { jenis: found?.jenis || null, strucPlant: found?.strucPlant || null };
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
      const nCD = Math.max(0, parseInt(it.cd, 10) || 0);
      const nFuso = Math.max(0, parseInt(it.fuso, 10) || 0);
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

      // Kalkulasi Fuso -> CD berbasis MasterSpekBibitSulam dari Jenis Bibit Order (Poin 12 + desimal Poin 3)
      const spekLookupKey = cleanJenisOrder || cleanKelas;
      const { stdRitCD: stdRit, stdRitFuso: fusoRit } = await resolveSulamSpekRit(spekLookupKey);
      const convertedTotalRit = computeConvertedDropRit(nCD, nFuso, stdRit, fusoRit);
      const btgTotal = nCD * stdRit + nFuso * fusoRit;
      const jenisUnit = nCD > 0 && nFuso > 0 ? 'CD + FUSO' : nFuso > 0 ? 'FUSO' : 'CD';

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
        },
      });
      createdList.push(createdForm);

      try {
        await prisma.masterDataDropBibitSulam.create({
          data: {
            lokasi: cleanLokasi,
            orderId: resolvedOrderId,
            tanggal: dropDate,
            bibitOrdered: bibitOrderedToStore,
            stdRit,
            jumlahRit: convertedTotalRit,
            hasilBtg: btgTotal,
            jenisUnit,
            tanggalOrder: matchedOrder?.tanggalOrder || null,
            statusDrop: 'V',
            tanggalMasukSistem: new Date(),
            namaPenginput,
          },
        });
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

    const nCD = Math.max(0, parseInt(cd, 10) || 0);
    const nFuso = Math.max(0, parseInt(fuso, 10) || 0);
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

    const cleanLokasi = String(lokasi).trim().toUpperCase();
    const cleanWilayah = wilayah ? String(wilayah).trim().toUpperCase() : null;
    const newDropDate = tanggal ? new Date(tanggal) : existing.tanggal || new Date();
    const cleanKelas = kelasBibit?.trim() || null;
    const cleanJenisOrder = jenisBibitOrder?.trim() || null;

    const oldSpek = existing.jenisBibitOrder || existing.kelasBibit;
    const oldCap = await resolveSulamSpekRit(oldSpek);
    const oldConvertedRit = computeConvertedDropRit(existing.cd || 0, existing.fuso || 0, oldCap.stdRitCD, oldCap.stdRitFuso);
    const oldJenisUnit =
      existing.cd > 0 && existing.fuso > 0 ? 'CD + FUSO' : existing.fuso > 0 ? 'FUSO' : 'CD';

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

    const { stdRitCD: newStdRit, stdRitFuso: newFusoRit } = await resolveSulamSpekRit(
      cleanJenisOrder || cleanKelas
    );
    const newConvertedRit = computeConvertedDropRit(nCD, nFuso, newStdRit, newFusoRit);
    const newBtgTotal = nCD * newStdRit + nFuso * newFusoRit;
    const newJenisUnit = nCD > 0 && nFuso > 0 ? 'CD + FUSO' : nFuso > 0 ? 'FUSO' : 'CD';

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
      },
    });

    const editActor = await resolveSulamSessionActor(request);
    const fallbackPenginput = editActor?.displayName ? editActor.displayName.trim() : null;

    try {
      let masterRow = await prisma.masterDataDropBibitSulam.findFirst({
        where: {
          lokasi: existing.lokasi,
          jenisUnit: oldJenisUnit,
          ...(existing.tanggal ? { tanggal: existing.tanggal } : {}),
        },
        orderBy: { id: 'desc' },
      });
      if (!masterRow) {
        masterRow = await prisma.masterDataDropBibitSulam.findFirst({
          where: {
            lokasi: existing.lokasi,
            jumlahRit: { in: [oldConvertedRit, (existing.cd || 0) + (existing.fuso || 0)] },
          },
          orderBy: { id: 'desc' },
        });
      }
      if (masterRow) {
        await prisma.masterDataDropBibitSulam.update({
          where: { id: masterRow.id },
          data: {
            lokasi: cleanLokasi,
            orderId: resolvedOrderId,
            tanggal: newDropDate,
            bibitOrdered: bibitOrderedToStore,
            stdRit: newStdRit,
            jumlahRit: newConvertedRit,
            hasilBtg: newBtgTotal,
            jenisUnit: newJenisUnit,
            tanggalOrder: matchedOrder?.tanggalOrder ?? null,
            statusDrop: 'V',
            namaPenginput: masterRow.namaPenginput || fallbackPenginput,
          },
        });
      } else {
        await prisma.masterDataDropBibitSulam.create({
          data: {
            lokasi: cleanLokasi,
            orderId: resolvedOrderId,
            tanggal: newDropDate,
            bibitOrdered: bibitOrderedToStore,
            stdRit: newStdRit,
            jumlahRit: newConvertedRit,
            hasilBtg: newBtgTotal,
            jenisUnit: newJenisUnit,
            tanggalOrder: matchedOrder?.tanggalOrder || null,
            statusDrop: 'V',
            tanggalMasukSistem: existing.createdAt || new Date(),
            namaPenginput: fallbackPenginput,
          },
        });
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

    const oldCap = await resolveSulamSpekRit(existing.jenisBibitOrder || existing.kelasBibit);
    const oldConvertedRit = computeConvertedDropRit(existing.cd || 0, existing.fuso || 0, oldCap.stdRitCD, oldCap.stdRitFuso);
    const oldJenisUnit =
      existing.cd > 0 && existing.fuso > 0 ? 'CD + FUSO' : existing.fuso > 0 ? 'FUSO' : 'CD';

    await prisma.formDropSulam.delete({ where: { id } });

    try {
      let masterRow = await prisma.masterDataDropBibitSulam.findFirst({
        where: {
          lokasi: existing.lokasi,
          jenisUnit: oldJenisUnit,
          ...(existing.tanggal ? { tanggal: existing.tanggal } : {}),
        },
        orderBy: { id: 'desc' },
      });
      if (!masterRow) {
        masterRow = await prisma.masterDataDropBibitSulam.findFirst({
          where: {
            lokasi: existing.lokasi,
            jumlahRit: { in: [oldConvertedRit, (existing.cd || 0) + (existing.fuso || 0)] },
          },
          orderBy: { id: 'desc' },
        });
      }
      if (masterRow) {
        await prisma.masterDataDropBibitSulam.delete({ where: { id: masterRow.id } });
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

