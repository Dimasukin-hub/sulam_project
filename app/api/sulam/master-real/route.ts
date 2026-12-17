import { NextRequest, NextResponse } from 'next/server';
import {
  extractRecordId,
  getDistinctMasterPenginput,
  syncDeleteMasterRealToForm,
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
  deriveMasterRealFields,
  resolveRealTenagaKerja,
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

type RealColKey =
  | 'lokasi'
  | 'hasilHa'
  | 'hasilBtg'
  | 'tenagaKerja'
  | 'tanggal'
  | 'bibitOrdered'
  | 'stdRit'
  | 'ritPlanted'
  | 'sulamManual'
  | 'namaPenginput';

const REAL_COLUMN_RULES: ExcelColumnRule<RealColKey>[] = [
  { key: 'lokasi', exactAliases: ['lokasi', 'petak', 'kode lokasi', 'kode petak'], includesAliases: ['lokasi', 'petak'] },
  { key: 'hasilHa', exactAliases: ['hasil ha', 'hasil_ha', 'luas', 'ha'], includesAliases: ['hasil ha', 'luas'] },
  { key: 'hasilBtg', exactAliases: ['hasil btg', 'hasil_btg', 'hasil batang', 'btg', 'batang'], includesAliases: ['btg', 'batang'] },
  { key: 'tenagaKerja', exactAliases: ['tenaga kerja', 'tenaga_kerja', 'tk', 'jumlah tk', 'jml tk', 'jml. tk'], includesAliases: ['tenaga kerja', 'jumlah tk', 'jml tk'] },
  { key: 'tanggal', exactAliases: ['tanggal', 'tgl', 'tanggal realisasi', 'tgl realisasi', 'tanggal sulam', 'date'], includesAliases: ['tgl realisasi', 'tanggal sulam'], excludes: ['order'] },
  { key: 'bibitOrdered', exactAliases: ['bibit ordered', 'bibit_ordered', 'spek bibit', 'bibit'], includesAliases: ['bibit'] },
  { key: 'stdRit', exactAliases: ['std rit (cd)', 'std rit', 'std_rit', 'std cd'], includesAliases: ['std rit', 'std'] },
  { key: 'sulamManual', exactAliases: ['sulam manual', 'sulam_manual', 'manual', 'sulammanual'], includesAliases: ['manual'] },
  { key: 'ritPlanted', exactAliases: ['rit planted', 'rit_planted', 'planted', 'rit'], includesAliases: ['planted'], excludes: ['std', 'manual'] },
  { key: 'namaPenginput', exactAliases: ['nama penginput', 'penginput', 'created by'], includesAliases: ['penginput'] },
];

// GET: Ambil data master real sulam
export async function GET(request: NextRequest) {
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

    const [dbTotal, fetchedRawData, orders, listSulam, allSpek, statusLokList, penginputOptions] = await Promise.all([
      hasWilayahFilter ? Promise.resolve(0) : prisma.masterDataRealSulam.count({ where }),
      prisma.masterDataRealSulam.findMany({
        where,
        orderBy: [{ tanggal: 'desc' }, { id: 'desc' }],
        ...(hasWilayahFilter ? {} : { skip, take: limit }),
      }),
      prisma.masterDataOrderSulam.findMany({
        select: { lokasi: true, wilayah: true, spekBibit: true, tanggalOrder: true },
        orderBy: [{ tanggalOrder: 'desc' }, { id: 'desc' }],
      }),
      prisma.listSulam.findMany({
        select: { lokasi: true, spekBibit: true },
      }),
      prisma.masterSpekBibitSulam.findMany({
        select: { spekBBSulamBtg: true, cd: true, fuso: true },
      }),
      hasWilayahFilter
        ? prisma.masterStatusLokasi.findMany({ select: { lokasi: true, strucPlant: true } })
        : Promise.resolve([]),
      getDistinctMasterPenginput('masterDataRealSulam'),
    ]);

    let total = dbTotal;
    let rawData = fetchedRawData;
    if (hasWilayahFilter) {
      const wilMap = buildLocationWilayahMap(statusLokList, orders);
      const filtered = filterRowsByLocationWilayah(fetchedRawData, wilayah, wilMap);
      total = filtered.length;
      rawData = filtered.slice(skip, skip + limit);
    }

    const orderMap = buildLatestOrderLookupMap(orders);
    const listSulamMap = new Map<string, string>();
    for (const l of listSulam) {
      if (l.spekBibit) listSulamMap.set(l.lokasi.trim().toUpperCase(), l.spekBibit.trim());
    }
    const spekCapMap = buildSpekCapMap(allSpek);

    const transformed = rawData.map((d) => {
      const cleanLok = d.lokasi.trim().toUpperCase();
      const matchedOrder = orderMap.get(cleanLok);
      const derived = deriveMasterRealFields(
        {
          hasilHa: d.hasilHa,
          hasilBtg: d.hasilBtg,
          bibitOrdered: d.bibitOrdered,
          stdRit: d.stdRit,
          ritPlanted: d.ritPlanted,
        },
        matchedOrder?.spekBibit,
        listSulamMap.get(cleanLok),
        spekCapMap
      );

      return {
        id: d.id,
        lokasi: d.lokasi,
        hasilHa: d.hasilHa,
        hasilBtg: d.hasilBtg,
        tenagaKerja: resolveRealTenagaKerja((d as any).tenagaKerja, d.keterangan),
        tanggal: d.tanggal,
        tanggalMasukSistem: (d as any).tanggalMasukSistem || d.createdAt,
        bibitOrdered: derived.bibitOrdered || '-',
        stdRit: derived.stdRit !== null ? derived.stdRit : '-',
        ritPlanted: derived.ritPlanted !== null ? derived.ritPlanted : '-',
        sulamManual: d.sulamManual ?? 0,
        namaPenginput: (d as any).namaPenginput || null,
      };
    });

    return NextResponse.json({
      success: true,
      data: transformed,
      penginputOptions,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    });
  } catch (error: any) {
    console.error('Error in GET /api/sulam/master-real:', error);
    return NextResponse.json(
      { success: false, message: 'Gagal memuat master data real sulam.' },
      { status: 500 }
    );
  }
}

// POST: Upload Excel Master Data Real Sulam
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

    const { rows, errorResponse } = await readExcelSheetRows(
      file,
      (name) => name.includes('real') && !name.includes('drop')
    );
    if (errorResponse || !rows) return errorResponse!;

    const detected = detectExcelColumns(rows, REAL_COLUMN_RULES, 'lokasi');
    if (!detected) {
      return NextResponse.json(
        { success: false, message: 'Kolom "Lokasi" tidak ditemukan pada header Excel Real Sulam.' },
        { status: 400 }
      );
    }
    const { headerRowIdx, colMap } = detected;

    // Ambil referensi List Sulam, Master Order & Spek BB untuk kalkulasi otomatis
    const [listSulam, orders, allSpek] = await Promise.all([
      prisma.listSulam.findMany({ select: { lokasi: true, spekBibit: true } }),
      prisma.masterDataOrderSulam.findMany({
        select: { lokasi: true, spekBibit: true },
        orderBy: [{ tanggalOrder: 'desc' }, { id: 'desc' }],
      }),
      prisma.masterSpekBibitSulam.findMany({
        select: { spekBBSulamBtg: true, cd: true, fuso: true },
      }),
    ]);

    const listSulamMap = new Map<string, string>();
    for (const l of listSulam) {
      if (l.spekBibit) listSulamMap.set(l.lokasi.trim().toUpperCase(), l.spekBibit.trim());
    }
    const orderMap = buildLatestOrderLookupMap(orders);
    const spekCapMap = buildSpekCapMap(allSpek);

    const getCell = (row: any[], key: RealColKey) => {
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
      const rawTk = parseExcelNumber(getCell(row, 'tenagaKerja'));
      const tenagaKerja = rawTk !== null && rawTk >= 0 ? Math.round(rawTk) : null;
      const tgl = parseExcelDateUTC(getCell(row, 'tanggal'));
      const uploadedBibit = cleanExcelText(getCell(row, 'bibitOrdered'));
      const uploadedStd = parseExcelNumber(getCell(row, 'stdRit'));
      const uploadedPlanted = parseExcelNumber(getCell(row, 'ritPlanted'));
      const sulamManual = Math.max(0, parseExcelNumber(getCell(row, 'sulamManual')) ?? 0);
      const rawPenginput = cleanExcelText(getCell(row, 'namaPenginput'));
      const namaPenginput = rawPenginput && rawPenginput !== '-' ? rawPenginput : null;

      const matchedOrder = orderMap.get(lok);
      const derived = deriveMasterRealFields(
        {
          hasilHa,
          hasilBtg,
          bibitOrdered: uploadedBibit,
          stdRit: uploadedStd !== null && uploadedStd > 0 ? Math.round(uploadedStd) : null,
          explicitRitPlanted:
            uploadedPlanted !== null && uploadedPlanted > 0
              ? Number(uploadedPlanted.toFixed(1))
              : null,
        },
        matchedOrder?.spekBibit,
        listSulamMap.get(lok),
        spekCapMap
      );

      records.push({
        lokasi: lok,
        hasilHa,
        hasilBtg,
        tenagaKerja,
        tanggal: tgl,
        tanggalMasukSistem: new Date(),
        bibitOrdered: derived.bibitOrdered,
        stdRit: derived.stdRit,
        ritPlanted: derived.ritPlanted,
        sulamManual,
        namaPenginput,
      });
    }

    if (records.length === 0) {
      return NextResponse.json(
        { success: false, message: 'Tidak ada baris data real sulam yang valid untuk diimpor.' },
        { status: 400 }
      );
    }

    await prisma.$transaction(
      async (tx) => {
        if (mode === 'full_replace') {
          await tx.masterDataRealSulam.deleteMany({});
        }
        for (let i = 0; i < records.length; i += 200) {
          await tx.masterDataRealSulam.createMany({ data: records.slice(i, i + 200) });
        }
      },
      { timeout: 60000 }
    );

    await syncAllSulamData();

    return NextResponse.json({
      success: true,
      message: `Berhasil mengunggah ${records.length} data master real sulam (${mode === 'full_replace' ? 'Replace All' : 'Tambah Data'}).`,
    });
  } catch (error: any) {
    console.error('Error in POST /api/sulam/master-real:', error);
    return NextResponse.json(
      { success: false, message: 'Gagal memproses unggahan data master real sulam.' },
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

    const existing = await prisma.masterDataRealSulam.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ success: false, message: 'Data master real sulam tidak ditemukan.' }, { status: 404 });
    }

    await prisma.masterDataRealSulam.delete({ where: { id } });
    await syncDeleteMasterRealToForm(existing);
    await syncAllSulamData();

    return NextResponse.json({
      success: true,
      message: 'Data master real sulam dan data input form terkait berhasil dihapus.',
    });
  } catch (error: any) {
    console.error('Error in DELETE /api/sulam/master-real:', error);
    return NextResponse.json(
      { success: false, message: 'Gagal menghapus data master real sulam: ' + (error?.message || 'Unknown error') },
      { status: 500 }
    );
  }
}

