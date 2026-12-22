import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAuthenticatedUser } from '@/lib/auth';
import {
  extractRecordId,
  getLockedActorWilayah,
  isAuthorizedForSulamForm,
  resolveLocationRealSpec,
  resolveSulamSessionActor,
  syncListSulamTable,
  validateRegisteredSulamLokasi,
} from '@/lib/sulamFormSync';
import { normalizeSpekBibitLabel } from '@/lib/sulamClassOptions';

export const dynamic = 'force-dynamic';

async function resolveMatchingOrderForReal(
  cleanLokasi: string,
  jenisBibitDrop: string | null,
  explicitOrderId?: number | null
) {
  if (explicitOrderId && !isNaN(Number(explicitOrderId))) {
    const ord = await prisma.masterDataOrderSulam.findUnique({ where: { id: Number(explicitOrderId) } });
    if (ord) return ord;
  }
  const orders = await prisma.masterDataOrderSulam.findMany({
    where: { lokasi: cleanLokasi },
    orderBy: [{ tanggalOrder: 'desc' }, { id: 'desc' }],
  });
  if (orders.length === 0) return null;
  if (jenisBibitDrop) {
    const normTarget = normalizeSpekBibitLabel(jenisBibitDrop).toLowerCase();
    const specMatch = orders.find(
      (o) => normalizeSpekBibitLabel(o.spekBibit).toLowerCase() === normTarget
    );
    if (specMatch) return specMatch;
  }
  return orders[0];
}

// GET: Ambil daftar riwayat input form realisasi sulam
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
        { jenisBibitDrop: { contains: search, mode: 'insensitive' } },
        { namaPenginput: { contains: search, mode: 'insensitive' } },
      ];
    }
    const effectiveWilayah = lockedWilayah || (wilayah && wilayah !== 'ALL' ? wilayah : '');
    if (effectiveWilayah) {
      where.wilayah = { equals: effectiveWilayah, mode: 'insensitive' };
    }

    const [total, rawData] = await Promise.all([
      prisma.formRealisasiSulam.count({ where }),
      prisma.formRealisasiSulam.findMany({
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
      const masterCandidates = await prisma.masterDataRealSulam.findMany({
        where: {
          lokasi: { in: missingLocs },
          namaPenginput: { not: null },
        },
        select: {
          lokasi: true,
          tanggal: true,
          hasilBtg: true,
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
          return Number(m.hasilBtg || 0) === Number(row.jumlahBibit || 0);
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
    console.error('Error in GET /api/sulam/form-realisasi:', error);
    return NextResponse.json(
      { success: false, message: 'Gagal mengambil data form realisasi sulam.' },
      { status: 500 }
    );
  }
}

// POST: Simpan 1 atau banyak transaksi realisasi sulam sekaligus
export async function POST(request: NextRequest) {
  const auth = await requireAuthenticatedUser(request);
  if (!auth.user) return auth.response;

  try {
    const { allowed } = await isAuthorizedForSulamForm(
      request,
      'form_realisasi_sulam',
      ['user_wilayah', 'user', 'admin', 'super_admin', 'kepala_wilayah'],
      null,
      'create'
    );
    if (!allowed) {
      return NextResponse.json(
        {
          success: false,
          message: 'Akses ditolak. Anda tidak memiliki hak akses untuk menginput Form Realisasi Sulam.',
        },
        { status: 403 }
      );
    }

    const { actor, lockedWilayah } = await getLockedActorWilayah(request);
    const namaPenginput = actor?.displayName ? actor.displayName.trim() : null;

    const body = await request.json();
    const rawItems: any[] = Array.isArray(body?.items) ? body.items : [body];
    if (rawItems.length === 0) {
      return NextResponse.json({ success: false, message: 'Minimal 1 lokasi realisasi wajib diisi!' }, { status: 400 });
    }

    const masterWilByLokasi = new Map<string, string | null>();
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
          { success: false, message: `Baris ${i + 1} (${lokCheck.lokasi}): Tanggal realisasi wajib dipilih!` },
          { status: 400 }
        );
      }
      if (!it?.jenisBibitDrop || !String(it.jenisBibitDrop).trim()) {
        return NextResponse.json(
          { success: false, message: `Baris ${i + 1} (${lokCheck.lokasi}): Jenis Bibit Drop wajib dipilih!` },
          { status: 400 }
        );
      }
      const nTk = Math.max(0, parseInt(it.jumlahTk, 10) || 0);
      if (nTk <= 0) {
        return NextResponse.json(
          { success: false, message: `Baris ${i + 1} (${lokCheck.lokasi}): Jumlah Tenaga Kerja (TK) wajib diisi dan lebih dari 0!` },
          { status: 400 }
        );
      }
      const nBibit = Math.max(0, parseInt(it.jumlahBibit, 10) || 0);
      if (nBibit <= 0) {
        return NextResponse.json(
          { success: false, message: `Baris ${i + 1} (${lokCheck.lokasi}): Jumlah bibit harus lebih dari 0!` },
          { status: 400 }
        );
      }

      const cleanLokCheck = lokCheck.lokasi;
      if (!masterWilByLokasi.has(cleanLokCheck)) {
        const found = await prisma.masterStatusLokasi.findFirst({
          where: { lokasi: cleanLokCheck },
          select: { strucPlant: true },
        });
        masterWilByLokasi.set(
          cleanLokCheck,
          (found?.strucPlant ? found.strucPlant.trim().toUpperCase() : null) || lokCheck.wilayah
        );
      }
      if (lockedWilayah) {
        const itemWil = it.wilayah ? String(it.wilayah).trim().toUpperCase() : '';
        const masterWil = masterWilByLokasi.get(cleanLokCheck) || '';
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
      const cleanWilayah =
        masterWilByLokasi.get(cleanLokasi) ||
        (it.wilayah ? String(it.wilayah).trim().toUpperCase() : null) ||
        lockedWilayah ||
        null;
      const realDate = it.tanggal ? new Date(it.tanggal) : new Date();
      const nBibit = Math.max(0, parseInt(it.jumlahBibit, 10) || 0);
      const nTK = Math.max(0, parseInt(it.jumlahTk, 10) || 0);
      const cleanJenisDrop = it.jenisBibitDrop ? String(it.jenisBibitDrop).trim() : null;

      const matchedOrder = await resolveMatchingOrderForReal(
        cleanLokasi,
        cleanJenisDrop,
        it.orderId ? Number(it.orderId) : null
      );
      const resolvedOrderId = matchedOrder?.id ?? null;

      const createdForm = await prisma.formRealisasiSulam.create({
        data: {
          lokasi: cleanLokasi,
          wilayah: cleanWilayah,
          tanggal: realDate,
          jumlahTk: nTK,
          jumlahBibit: nBibit,
          jenisBibitDrop: cleanJenisDrop,
          orderId: resolvedOrderId,
          namaPenginput,
        },
      });
      createdList.push(createdForm);

      const { bibitOrdered, stdRit } = await resolveLocationRealSpec(cleanLokasi, cleanJenisDrop, resolvedOrderId);
      const ritPlanted = Number((nBibit / stdRit).toFixed(1));

      try {
        await prisma.masterDataRealSulam.create({
          data: {
            lokasi: cleanLokasi,
            orderId: resolvedOrderId,
            tanggal: realDate,
            hasilBtg: nBibit,
            tenagaKerja: nTK,
            bibitOrdered,
            stdRit,
            ritPlanted,
            keterangan: `Realisasi Sulam (TK: ${nTK}, Bibit: ${nBibit})`,
            tanggalMasukSistem: new Date(),
            namaPenginput,
          },
        });
      } catch (e) {
        console.warn('Sync to MasterDataRealSulam error:', e);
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
      message: `${createdList.length} data Form Realisasi Sulam (${summaryLocs}) berhasil disimpan dan ListSulam diperbarui.`,
      data: createdList.length === 1 ? createdList[0] : createdList,
    });
  } catch (error: any) {
    console.error('Error in POST /api/sulam/form-realisasi:', error);
    return NextResponse.json(
      { success: false, message: 'Gagal menyimpan form realisasi sulam.' },
      { status: 500 }
    );
  }
}

// PUT: Edit transaksi Form Realisasi Sulam dan sinkronkan ke MasterDataRealSulam & ListSulam
export async function PUT(request: NextRequest) {
  const auth = await requireAuthenticatedUser(request);
  if (!auth.user) return auth.response;

  try {
    const { allowed } = await isAuthorizedForSulamForm(
      request,
      'form_realisasi_sulam',
      ['admin', 'super_admin'],
      null,
      'edit'
    );
    if (!allowed) {
      return NextResponse.json(
        { success: false, message: 'Akses ditolak untuk mengubah Form Realisasi Sulam.' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const { id, lokasi, wilayah, tanggal, jumlahTk, jumlahBibit, jenisBibitDrop, orderId } = body;

    if (!id) {
      return NextResponse.json({ success: false, message: 'ID realisasi wajib disertakan!' }, { status: 400 });
    }
    if (!lokasi || !String(lokasi).trim()) {
      return NextResponse.json({ success: false, message: 'Lokasi wajib dipilih!' }, { status: 400 });
    }
    const lokCheck = await validateRegisteredSulamLokasi(lokasi);
    if (!lokCheck.ok) {
      return NextResponse.json({ success: false, message: lokCheck.reason }, { status: 400 });
    }
    if (!tanggal || !String(tanggal).trim() || isNaN(new Date(tanggal).getTime())) {
      return NextResponse.json({ success: false, message: 'Tanggal realisasi wajib dipilih!' }, { status: 400 });
    }
    if (!jenisBibitDrop || !String(jenisBibitDrop).trim()) {
      return NextResponse.json({ success: false, message: 'Jenis Bibit Drop wajib dipilih!' }, { status: 400 });
    }

    const nBibit = Math.max(0, parseInt(jumlahBibit, 10) || 0);
    const nTK = Math.max(0, parseInt(jumlahTk, 10) || 0);
    if (nTK <= 0) {
      return NextResponse.json(
        { success: false, message: 'Jumlah Tenaga Kerja (TK) wajib diisi dan lebih dari 0!' },
        { status: 400 }
      );
    }
    if (nBibit <= 0) {
      return NextResponse.json({ success: false, message: 'Jumlah bibit harus lebih dari 0!' }, { status: 400 });
    }

    const existing = await prisma.formRealisasiSulam.findUnique({ where: { id: Number(id) } });
    if (!existing) {
      return NextResponse.json(
        { success: false, message: 'Data form realisasi sulam tidak ditemukan.' },
        { status: 404 }
      );
    }

    const cleanLokasi = lokCheck.lokasi;
    const cleanWilayah = wilayah ? String(wilayah).trim().toUpperCase() : null;
    const newRealDate = tanggal ? new Date(tanggal) : existing.tanggal || new Date();
    const cleanJenisDrop = jenisBibitDrop ? String(jenisBibitDrop).trim() : null;

    const matchedOrder = await resolveMatchingOrderForReal(
      cleanLokasi,
      cleanJenisDrop,
      orderId ? Number(orderId) : existing.orderId
    );
    const resolvedOrderId = matchedOrder?.id ?? existing.orderId ?? null;

    const newSpec = await resolveLocationRealSpec(cleanLokasi, cleanJenisDrop, resolvedOrderId);
    const newRitPlanted = Number((nBibit / newSpec.stdRit).toFixed(1));

    const editActor = await resolveSulamSessionActor(request);
    const fallbackPenginput = editActor?.displayName ? editActor.displayName.trim() : null;

    let masterRow = await prisma.masterDataRealSulam.findFirst({
      where: {
        lokasi: existing.lokasi,
        hasilBtg: existing.jumlahBibit,
        ...(existing.tanggal ? { tanggal: existing.tanggal } : {}),
      },
      orderBy: { id: 'desc' },
    });
    if (!masterRow) {
      masterRow = await prisma.masterDataRealSulam.findFirst({
        where: { lokasi: existing.lokasi, hasilBtg: existing.jumlahBibit },
        orderBy: { id: 'desc' },
      });
    }
    const preservedPenginput =
      existing.namaPenginput || masterRow?.namaPenginput || fallbackPenginput;

    const updated = await prisma.formRealisasiSulam.update({
      where: { id: existing.id },
      data: {
        lokasi: cleanLokasi,
        wilayah: cleanWilayah,
        tanggal: newRealDate,
        jumlahTk: nTK,
        jumlahBibit: nBibit,
        jenisBibitDrop: cleanJenisDrop,
        orderId: resolvedOrderId,
        namaPenginput: preservedPenginput,
      },
    });

    try {
      if (masterRow) {
        await prisma.masterDataRealSulam.update({
          where: { id: masterRow.id },
          data: {
            lokasi: cleanLokasi,
            orderId: resolvedOrderId,
            tanggal: newRealDate,
            hasilBtg: nBibit,
            tenagaKerja: nTK,
            bibitOrdered: newSpec.bibitOrdered,
            stdRit: newSpec.stdRit,
            ritPlanted: newRitPlanted,
            keterangan: `Realisasi Sulam (TK: ${nTK}, Bibit: ${nBibit})`,
            namaPenginput: preservedPenginput,
          },
        });
      } else {
        await prisma.masterDataRealSulam.create({
          data: {
            lokasi: cleanLokasi,
            orderId: resolvedOrderId,
            tanggal: newRealDate,
            hasilBtg: nBibit,
            tenagaKerja: nTK,
            bibitOrdered: newSpec.bibitOrdered,
            stdRit: newSpec.stdRit,
            ritPlanted: newRitPlanted,
            keterangan: `Realisasi Sulam (TK: ${nTK}, Bibit: ${nBibit})`,
            tanggalMasukSistem: existing.createdAt || new Date(),
            namaPenginput: preservedPenginput,
          },
        });
      }
    } catch (e) {
      console.warn('Sync edit to MasterDataRealSulam error:', e);
    }

    try {
      await syncListSulamTable();
    } catch (e) {
      console.warn('Sync edit realisasi to ListSulam error:', e);
    }

    return NextResponse.json({
      success: true,
      message: `Data Form Realisasi Sulam lokasi ${cleanLokasi} berhasil diperbarui (${nBibit.toLocaleString('id-ID')} btg).`,
      data: updated,
    });
  } catch (error: any) {
    console.error('Error in PUT /api/sulam/form-realisasi:', error);
    return NextResponse.json(
      { success: false, message: 'Gagal memperbarui data form realisasi sulam.' },
      { status: 500 }
    );
  }
}

// DELETE: Hapus transaksi Form Realisasi Sulam dan sinkronkan ulang MasterDataRealSulam & ListSulam
export async function DELETE(request: NextRequest) {
  const auth = await requireAuthenticatedUser(request);
  if (!auth.user) return auth.response;

  try {
    const { allowed } = await isAuthorizedForSulamForm(
      request,
      'form_realisasi_sulam',
      ['admin', 'super_admin'],
      null,
      'delete'
    );
    if (!allowed) {
      return NextResponse.json(
        { success: false, message: 'Akses ditolak untuk menghapus Form Realisasi Sulam.' },
        { status: 403 }
      );
    }

    const id = await extractRecordId(request);
    if (!id) {
      return NextResponse.json({ success: false, message: 'ID realisasi wajib disertakan!' }, { status: 400 });
    }

    const existing = await prisma.formRealisasiSulam.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json(
        { success: false, message: 'Data form realisasi sulam tidak ditemukan.' },
        { status: 404 }
      );
    }

    await prisma.formRealisasiSulam.delete({ where: { id } });

    try {
      let masterRow = await prisma.masterDataRealSulam.findFirst({
        where: {
          lokasi: existing.lokasi,
          hasilBtg: existing.jumlahBibit,
          ...(existing.tanggal ? { tanggal: existing.tanggal } : {}),
        },
        orderBy: { id: 'desc' },
      });
      if (!masterRow) {
        masterRow = await prisma.masterDataRealSulam.findFirst({
          where: { lokasi: existing.lokasi, hasilBtg: existing.jumlahBibit },
          orderBy: { id: 'desc' },
        });
      }
      if (masterRow) {
        await prisma.masterDataRealSulam.delete({ where: { id: masterRow.id } });
      }
    } catch (e) {
      console.warn('Sync delete to MasterDataRealSulam error:', e);
    }

    try {
      await syncListSulamTable();
    } catch (e) {
      console.warn('Sync delete realisasi to ListSulam error:', e);
    }

    return NextResponse.json({
      success: true,
      message: `Data Form Realisasi Sulam lokasi ${existing.lokasi} (${existing.jumlahBibit.toLocaleString('id-ID')} btg) berhasil dihapus dan ListSulam disinkronkan.`,
    });
  } catch (error: any) {
    console.error('Error in DELETE /api/sulam/form-realisasi:', error);
    return NextResponse.json(
      { success: false, message: 'Gagal menghapus data form realisasi sulam.' },
      { status: 500 }
    );
  }
}

