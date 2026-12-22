import { NextRequest, NextResponse } from 'next/server';
import { requireAuthenticatedUser } from '@/lib/auth';
import {
  extractRecordId,
  getDistinctMasterPenginput,
  syncDeleteMasterDropToForm,
  verifySulamMasterDelete,
} from '@/lib/sulamFormSync';
import { prisma } from '@/lib/prisma';
import {
  buildLocationWilayahMap,
  buildNamaPenginputWhereClause,
  buildSpekCapMap,
  filterRowsByLocationWilayah,
  parseNamaPenginputFilter,
} from '@/lib/sulamClassOptions';
import {
  buildLatestOrderLookupMap,
  deriveMasterDropFields,
  normalizeExplicitStatusDrop,
  syncAllSulamData,
} from '@/lib/sulamMasterSync';
import {
  cleanExcelText,
  detectExcelColumns,
  ExcelColumnRule,
  isSkippableExcelKey,
  parseExcelDateUTC,
  parseExcelNumber,
  parseUploadMode,
  readExcelSheetRows,
  verifySulamMasterWrite,
} from '@/lib/sulamUploadHelper';

export const dynamic = 'force-dynamic';

type DropColKey =
  | 'lokasi'
  | 'hasilHa'
  | 'hasilBtg'
  | 'tanggal'
  | 'bibitOrdered'
  | 'stdRit'
  | 'jumlahRit'
  | 'jenisUnit'
  | 'tanggalOrder'
  | 'namaPenginput'
  | 'statusDrop';

const DROP_COLUMN_RULES: ExcelColumnRule<DropColKey>[] = [
  { key: 'lokasi', exactAliases: ['lokasi', 'petak', 'kode lokasi', 'kode petak'], includesAliases: ['lokasi', 'petak'] },
  { key: 'hasilHa', exactAliases: ['hasil ha', 'hasil_ha', 'luas', 'ha'], includesAliases: ['hasil ha', 'luas'] },
  { key: 'hasilBtg', exactAliases: ['hasil btg', 'hasil_btg', 'hasil batang', 'btg', 'batang'], includesAliases: ['btg', 'batang'] },
  { key: 'tanggal', exactAliases: ['tanggal', 'tgl', 'tanggal drop', 'tgl drop', 'date'], includesAliases: ['tgl drop', 'tanggal drop'], excludes: ['order'] },
  { key: 'tanggalOrder', exactAliases: ['tanggal order', 'tgl order'], includesAliases: ['tanggal order', 'tgl order'] },
  { key: 'bibitOrdered', exactAliases: ['bibit ordered', 'bibit_ordered', 'spek bibit', 'bibit'], includesAliases: ['bibit ordered'] },
  { key: 'stdRit', exactAliases: ['std rit', 'std_rit', 'std rit (cd)', 'std cd'], includesAliases: ['std rit'] },
  { key: 'jumlahRit', exactAliases: ['jumlah rit', 'jml rit', 'jml. rit', 'rit'], includesAliases: ['jumlah rit', 'jml rit', 'jml. rit'], excludes: ['std'] },
  { key: 'jenisUnit', exactAliases: ['jenis unit', 'unit', 'kendaraan'], includesAliases: ['unit', 'kendaraan'] },
  { key: 'namaPenginput', exactAliases: ['nama penginput', 'penginput', 'created by'], includesAliases: ['penginput'] },
  { key: 'statusDrop', exactAliases: ['status drop', 'sts drop', 'sts. drop', 'status_drop'], includesAliases: ['status drop', 'sts drop'] },
];

// GET: Ambil master data drop bibit sulam (10 kolom dengan kalkulasi otomatis)
export async function GET(request: NextRequest) {
  const auth = await requireAuthenticatedUser(request);
  if (!auth.user) return auth.response;

  try {
    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search')?.trim() || '';
    const wilayah = searchParams.get('wilayah')?.trim() || '';
    const hasWilayahFilter = Boolean(wilayah && wilayah !== 'ALL' && wilayah !== 'Semua Wilayah');
    const penginputList = parseNamaPenginputFilter(searchParams.get('namaPenginput'));
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
    const limit = Math.max(1, Math.min(200, parseInt(searchParams.get('limit') || '50', 10)));
    const skip = (page - 1) * limit;

    const where: any = {};
    if (search) {
      where.OR = [
        { lokasi: { contains: search, mode: 'insensitive' } },
        { bibitOrdered: { contains: search, mode: 'insensitive' } },
        { jenisUnit: { contains: search, mode: 'insensitive' } },
      ];
    }
    const penginputClause = buildNamaPenginputWhereClause(penginputList);
    if (penginputClause) {
      where.AND = [...(where.AND || []), penginputClause];
    }

    const yearParam = searchParams.get('year');
    const startMonthParam = searchParams.get('startMonth');
    const endMonthParam = searchParams.get('endMonth');
    if (yearParam !== null && startMonthParam !== null && endMonthParam !== null) {
      const year = parseInt(yearParam, 10);
      const startMonth = parseInt(startMonthParam, 10);
      const endMonth = parseInt(endMonthParam, 10);
      if (!isNaN(year) && !isNaN(startMonth) && !isNaN(endMonth)) {
        const minM = Math.min(startMonth, endMonth);
        const maxM = Math.max(startMonth, endMonth);
        const startDate = new Date(Date.UTC(year, minM, 1, 0, 0, 0, 0));
        const endDate = new Date(Date.UTC(year, maxM + 1, 0, 23, 59, 59, 999));
        where.tanggal = { gte: startDate, lte: endDate };
      }
    }

    // Ambil data referensi order & spek bibit untuk enrichment real-time
    const [dbTotal, fetchedDrops, orders, speks, statusLokList, penginputOptions] = await Promise.all([
      hasWilayahFilter ? Promise.resolve(0) : prisma.masterDataDropBibitSulam.count({ where }),
      prisma.masterDataDropBibitSulam.findMany({
        where,
        orderBy: [{ tanggal: 'desc' }, { id: 'desc' }],
        ...(hasWilayahFilter ? {} : { skip, take: limit }),
      }),
      prisma.masterDataOrderSulam.findMany({
        select: { lokasi: true, wilayah: true, spekBibit: true, tanggalOrder: true },
        orderBy: [{ tanggalOrder: 'desc' }, { id: 'desc' }],
      }),
      prisma.masterSpekBibitSulam.findMany({}),
      hasWilayahFilter
        ? prisma.masterStatusLokasi.findMany({ select: { lokasi: true, strucPlant: true } })
        : Promise.resolve([]),
      getDistinctMasterPenginput('masterDataDropBibitSulam'),
    ]);

    let total = dbTotal;
    let rawDrops = fetchedDrops;
    if (hasWilayahFilter) {
      const wilMap = buildLocationWilayahMap(statusLokList, orders);
      const filtered = filterRowsByLocationWilayah(fetchedDrops, wilayah, wilMap);
      total = filtered.length;
      rawDrops = filtered.slice(skip, skip + limit);
    }

    const orderMap = buildLatestOrderLookupMap(orders);
    const spekCapMap = buildSpekCapMap(speks);

    const data = rawDrops.map((d) => {
      const cleanLok = d.lokasi.trim().toUpperCase();
      const matchedOrder = orderMap.get(cleanLok);
      const derived = deriveMasterDropFields(
        {
          hasilHa: d.hasilHa,
          hasilBtg: d.hasilBtg,
          tanggal: d.tanggal,
          bibitOrdered: d.bibitOrdered,
          stdRit: d.stdRit,
          jumlahRit: d.jumlahRit,
          jenisUnit: d.jenisUnit,
          tanggalOrder: d.tanggalOrder,
          statusDrop: d.statusDrop,
        },
        matchedOrder,
        spekCapMap
      );

      return {
        id: d.id,
        lokasi: d.lokasi,
        hasilHa: d.hasilHa,
        hasilBtg: derived.hasilBtg,
        tanggal: d.tanggal,
        tanggalMasukSistem: (d as any).tanggalMasukSistem || d.createdAt,
        bibitOrdered: derived.bibitOrdered || 'data tidak ditemukan',
        stdRit: derived.stdRit !== null ? derived.stdRit : '-',
        jumlahRit: derived.jumlahRit !== null ? derived.jumlahRit : '-',
        jenisUnit: d.jenisUnit || 'CD',
        tanggalOrder: derived.tanggalOrder,
        namaPenginput: (d as any).namaPenginput || null,
        statusDrop: derived.statusDrop,
      };
    });

    return NextResponse.json({
      success: true,
      data,
      penginputOptions,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    });
  } catch (error: any) {
    console.error('Error in GET /api/sulam/master-drop:', error);
    return NextResponse.json(
      { success: false, message: 'Gagal memuat master data drop bibit sulam.' },
      { status: 500 }
    );
  }
}

// POST: Upload Excel Drop Bibit
export async function POST(request: NextRequest) {
  try {
    const auth = await verifySulamMasterWrite(request);
    if (!auth.authorized) {
      return NextResponse.json(
        { success: false, message: auth.message || 'Anda tidak memiliki izin mengunggah data.' },
        { status: auth.status || 403 }
      );
    }

    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    const mode = parseUploadMode(formData.get('mode'));
    if (!mode) {
      return NextResponse.json({ success: false, message: 'Metode unggah tidak valid.' }, { status: 400 });
    }

    const { rows, errorResponse } = await readExcelSheetRows(file, (name) => name.includes('drop'));
    if (errorResponse || !rows) return errorResponse!;

    const detected = detectExcelColumns(rows, DROP_COLUMN_RULES, 'lokasi');
    if (!detected) {
      return NextResponse.json(
        { success: false, message: 'Kolom "Lokasi" tidak ditemukan pada header Excel Drop Bibit.' },
        { status: 400 }
      );
    }
    const { headerRowIdx, colMap } = detected;

    // Ambil referensi order & spek bibit untuk perhitungan otomatis
    const [orders, speks] = await Promise.all([
      prisma.masterDataOrderSulam.findMany({
        select: { lokasi: true, spekBibit: true, tanggalOrder: true },
        orderBy: [{ tanggalOrder: 'desc' }, { id: 'desc' }],
      }),
      prisma.masterSpekBibitSulam.findMany({
        select: { spekBBSulamBtg: true, cd: true, fuso: true },
      }),
    ]);

    const orderMap = buildLatestOrderLookupMap(orders);
    const spekCapMap = buildSpekCapMap(speks);

    const getCell = (row: any[], key: DropColKey) => {
      const idx = colMap[key];
      return idx !== undefined ? row[idx] : undefined;
    };

    const records: any[] = [];
    for (let r = headerRowIdx + 1; r < rows.length; r++) {
      const row = rows[r];
      if (!Array.isArray(row)) continue;
      const rawLok = cleanExcelText(getCell(row, 'lokasi'));
      if (!rawLok) continue;
      const lok = rawLok.toUpperCase();
      if (isSkippableExcelKey(lok)) continue;

      const parsedHa = parseExcelNumber(getCell(row, 'hasilHa'));
      const hasilHa = parsedHa !== null && parsedHa > 0 ? parsedHa : null;
      const hasilBtg = Math.max(0, Math.round(parseExcelNumber(getCell(row, 'hasilBtg')) ?? 0));
      const tglDrop = parseExcelDateUTC(getCell(row, 'tanggal'));
      const jenisUnit = cleanExcelText(getCell(row, 'jenisUnit')) || 'CD';
      const uploadedBibit = cleanExcelText(getCell(row, 'bibitOrdered'));
      const uploadedStd = parseExcelNumber(getCell(row, 'stdRit'));
      const uploadedRit = parseExcelNumber(getCell(row, 'jumlahRit'));
      const uploadedTglOrder = parseExcelDateUTC(getCell(row, 'tanggalOrder'));
      const rawPenginput = cleanExcelText(getCell(row, 'namaPenginput'));
      const namaPenginput = rawPenginput && rawPenginput !== '-' ? rawPenginput : null;
      const explicitStatusDrop = normalizeExplicitStatusDrop(cleanExcelText(getCell(row, 'statusDrop')));

      const matchedOrder = orderMap.get(lok);
      const derived = deriveMasterDropFields(
        {
          hasilHa,
          hasilBtg,
          tanggal: tglDrop,
          bibitOrdered: uploadedBibit,
          stdRit: uploadedStd !== null && uploadedStd > 0 ? Math.round(uploadedStd) : null,
          jumlahRit: uploadedRit !== null && uploadedRit >= 0 ? Math.round(uploadedRit) : null,
          jenisUnit,
          tanggalOrder: uploadedTglOrder,
          explicitStatusDrop,
        },
        matchedOrder,
        spekCapMap
      );

      records.push({
        lokasi: lok,
        hasilHa,
        hasilBtg: derived.hasilBtg,
        tanggal: tglDrop,
        tanggalMasukSistem: new Date(),
        bibitOrdered: derived.bibitOrdered,
        stdRit: derived.stdRit,
        jumlahRit: derived.jumlahRit,
        jenisUnit,
        tanggalOrder: derived.tanggalOrder,
        namaPenginput,
        statusDrop: derived.statusDrop,
      });
    }

    if (records.length === 0) {
      return NextResponse.json(
        { success: false, message: 'Tidak ada baris data drop bibit yang valid untuk diimpor.' },
        { status: 400 }
      );
    }

    await prisma.$transaction(
      async (tx) => {
        if (mode === 'full_replace') {
          await tx.masterDataDropBibitSulam.deleteMany({});
        }
        for (let i = 0; i < records.length; i += 200) {
          await tx.masterDataDropBibitSulam.createMany({ data: records.slice(i, i + 200) });
        }
      },
      { timeout: 60000 }
    );

    await syncAllSulamData();

    return NextResponse.json({
      success: true,
      message: `Berhasil mengunggah ${records.length} data master drop bibit sulam (${mode === 'full_replace' ? 'Replace All' : 'Tambah Data'}).`,
    });
  } catch (error: any) {
    console.error('Error in POST /api/sulam/master-drop:', error);
    return NextResponse.json(
      { success: false, message: 'Gagal memproses unggahan data master drop bibit sulam.' },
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

    const existing = await prisma.masterDataDropBibitSulam.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ success: false, message: 'Data master drop bibit tidak ditemukan.' }, { status: 404 });
    }

    await prisma.masterDataDropBibitSulam.delete({ where: { id } });
    await syncDeleteMasterDropToForm(existing);
    await syncAllSulamData();

    return NextResponse.json({
      success: true,
      message: 'Data master drop bibit sulam dan data input form terkait berhasil dihapus.',
    });
  } catch (error: any) {
    console.error('Error in DELETE /api/sulam/master-drop:', error);
    return NextResponse.json(
      { success: false, message: 'Gagal menghapus data master drop bibit sulam: ' + (error?.message || 'Unknown error') },
      { status: 500 }
    );
  }
}
