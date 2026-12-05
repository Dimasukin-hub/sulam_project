import { NextRequest, NextResponse } from 'next/server';
import { extractRecordId, verifySulamMasterDelete } from '@/lib/sulamFormSync';
import { prisma } from '@/lib/prisma';
import { syncListSulamTable } from '@/lib/listSulamCalculator';
import { buildSpekCapMap, findSpekCapacity } from '@/lib/sulamClassOptions';
import {
  cleanExcelText,
  compareUtcCalendarDates,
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
  | 'tanggalOrder';

const DROP_COLUMN_RULES: ExcelColumnRule<DropColKey>[] = [
  { key: 'lokasi', exactAliases: ['lokasi', 'petak', 'kode lokasi', 'kode petak'], includesAliases: ['lokasi', 'petak'] },
  { key: 'hasilHa', exactAliases: ['hasil ha', 'hasil_ha', 'luas', 'ha'], includesAliases: ['hasil ha', 'luas'] },
  { key: 'hasilBtg', exactAliases: ['hasil btg', 'hasil_btg', 'hasil batang', 'btg', 'batang'], includesAliases: ['btg', 'batang'] },
  { key: 'tanggal', exactAliases: ['tanggal', 'tgl', 'tanggal drop', 'tgl drop', 'date'], includesAliases: ['tgl drop', 'tanggal drop'], excludes: ['order'] },
  { key: 'tanggalOrder', exactAliases: ['tanggal order', 'tgl order'], includesAliases: ['tanggal order', 'tgl order'] },
  { key: 'bibitOrdered', exactAliases: ['bibit ordered', 'bibit_ordered', 'spek bibit', 'bibit'], includesAliases: ['bibit ordered'] },
  { key: 'stdRit', exactAliases: ['std rit', 'std_rit', 'std rit (cd)', 'std cd'], includesAliases: ['std rit'] },
  { key: 'jumlahRit', exactAliases: ['jumlah rit', 'jml rit', 'rit'], includesAliases: ['jumlah rit'], excludes: ['std'] },
  { key: 'jenisUnit', exactAliases: ['jenis unit', 'unit', 'kendaraan'], includesAliases: ['unit', 'kendaraan'] },
];

// GET: Ambil master data drop bibit sulam (10 kolom dengan kalkulasi otomatis)
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search')?.trim() || '';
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
    const [total, rawDrops, orders, speks] = await Promise.all([
      prisma.masterDataDropBibitSulam.count({ where }),
      prisma.masterDataDropBibitSulam.findMany({
        where,
        orderBy: [{ tanggal: 'desc' }, { id: 'desc' }],
        skip,
        take: limit,
      }),
      prisma.masterDataOrderSulam.findMany({
        select: { lokasi: true, spekBibit: true, tanggalOrder: true },
        orderBy: [{ tanggalOrder: 'desc' }, { id: 'desc' }],
      }),
      prisma.masterSpekBibitSulam.findMany({}),
    ]);

    // Map order per lokasi (ambil data pertama yang cocok)
    const orderMap = new Map<string, { spekBibit: string | null; tanggalOrder: Date | null }>();
    for (const ord of orders) {
      const lok = ord.lokasi.trim().toUpperCase();
      if (!orderMap.has(lok)) {
        orderMap.set(lok, { spekBibit: ord.spekBibit, tanggalOrder: ord.tanggalOrder });
      }
    }

    // Map spek bibit -> CD
    const spekMap = new Map<string, number>();
    for (const sp of speks) {
      spekMap.set(sp.spekBBSulamBtg.trim().toLowerCase(), sp.cd);
    }

    const data = rawDrops.map((d) => {
      const cleanLok = d.lokasi.trim().toUpperCase();
      const matchedOrder = orderMap.get(cleanLok);

      // 5. Bibit Ordered: dari order / list sulam
      const bibitOrdered = matchedOrder?.spekBibit || d.bibitOrdered || null;

      // 6. Std Rit: cari nilai CD dari Master Data Spek Bibit Sulam
      let stdRit: number | null = null;
      if (bibitOrdered) {
        const foundCd = spekMap.get(bibitOrdered.trim().toLowerCase());
        if (foundCd !== undefined && foundCd !== null) {
          stdRit = foundCd;
        }
      }
      if (stdRit === null && d.stdRit) {
        stdRit = d.stdRit;
      }

      // 7. Jumlah Rit: ROUND((Hasil Ha * 73423) / Std Rit, 0)
      let jumlahRit: number | string = '-';
      if (d.hasilHa && d.hasilHa > 0 && stdRit && stdRit > 0) {
        jumlahRit = Math.round((d.hasilHa * 73423) / stdRit);
      } else if (d.jumlahRit !== null && d.jumlahRit !== undefined) {
        jumlahRit = d.jumlahRit;
      }

      // 9. Tanggal Order: dari order
      const tanggalOrder = matchedOrder?.tanggalOrder || d.tanggalOrder || null;

      // 10. Status Drop: perbandingan Tanggal vs Tanggal Order
      let statusDrop = '-';
      if (tanggalOrder && d.tanggal) {
        const tDrop = new Date(d.tanggal).getTime();
        const tOrder = new Date(tanggalOrder).getTime();
        if (tDrop > tOrder) {
          statusDrop = 'V';
        } else {
          statusDrop = '-';
        }
      } else if (d.statusDrop) {
        statusDrop = d.statusDrop;
      }

      return {
        id: d.id,
        lokasi: d.lokasi,
        hasilHa: d.hasilHa,
        hasilBtg: d.hasilBtg,
        tanggal: d.tanggal,
        bibitOrdered: bibitOrdered || 'data tidak ditemukan',
        stdRit: stdRit !== null ? stdRit : '-',
        jumlahRit: jumlahRit,
        jenisUnit: d.jenisUnit || 'CD',
        tanggalOrder: tanggalOrder,
        statusDrop: statusDrop,
      };
    });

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

    const orderMap = new Map<string, { spekBibit: string | null; tanggalOrder: Date | null }>();
    for (const ord of orders) {
      const lok = ord.lokasi.trim().toUpperCase();
      if (!orderMap.has(lok)) {
        orderMap.set(lok, { spekBibit: ord.spekBibit, tanggalOrder: ord.tanggalOrder });
      }
    }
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

      // 5. Bibit Ordered (prioritas dari order terdaftar, fallback nilai dari kolom file)
      const matchedOrder = orderMap.get(lok);
      const bibitOrdered = matchedOrder?.spekBibit || cleanExcelText(getCell(row, 'bibitOrdered')) || null;

      // 6. Std Rit (CD dari Master Spek dengan normalisasi label, fallback kolom file)
      let stdRit: number | null = null;
      if (bibitOrdered) {
        const cap = findSpekCapacity(spekCapMap, bibitOrdered);
        if (cap.cd > 0) stdRit = cap.cd;
      }
      if (stdRit === null) {
        const uploadedStd = parseExcelNumber(getCell(row, 'stdRit'));
        if (uploadedStd !== null && uploadedStd > 0) stdRit = Math.round(uploadedStd);
      }

      // 7. Jumlah Rit: ROUND((Hasil Ha * 73423) / Std Rit, 0), fallback nilai kolom jika > 0
      let jumlahRit: number | null = null;
      if (hasilHa && hasilHa > 0 && stdRit && stdRit > 0) {
        jumlahRit = Math.round((hasilHa * 73423) / stdRit);
      } else {
        const uploadedRit = parseExcelNumber(getCell(row, 'jumlahRit'));
        if (uploadedRit !== null && uploadedRit >= 0) {
          jumlahRit = Math.round(uploadedRit);
        }
      }

      // 9. Tanggal Order
      const tanggalOrder = matchedOrder?.tanggalOrder || parseExcelDateUTC(getCell(row, 'tanggalOrder'));

      // 10. Status Drop: perbandingan hari kalender Tanggal Drop vs Tanggal Order
      let statusDrop = '-';
      if (tanggalOrder && tglDrop && compareUtcCalendarDates(tglDrop, tanggalOrder) > 0) {
        statusDrop = 'V';
      }

      records.push({
        lokasi: lok,
        hasilHa,
        hasilBtg,
        tanggal: tglDrop,
        bibitOrdered,
        stdRit,
        jumlahRit,
        jenisUnit,
        tanggalOrder,
        statusDrop,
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

    await syncListSulamTable();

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
    await syncListSulamTable();

    return NextResponse.json({ success: true, message: 'Data master drop bibit sulam berhasil dihapus.' });
  } catch (error: any) {
    console.error('Error in DELETE /api/sulam/master-drop:', error);
    return NextResponse.json(
      { success: false, message: 'Gagal menghapus data master drop bibit sulam: ' + (error?.message || 'Unknown error') },
      { status: 500 }
    );
  }
}
