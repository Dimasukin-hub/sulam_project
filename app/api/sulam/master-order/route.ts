import { NextRequest, NextResponse } from 'next/server';
import {
  extractRecordId,
  getDistinctMasterPenginput,
  syncDeleteMasterOrderToForm,
  verifySulamMasterDelete,
} from '@/lib/sulamFormSync';
import { prisma } from '@/lib/prisma';
import {
  buildNamaPenginputWhereClause,
  buildSpekCapMap,
  findSpekCapacity,
  normalizeSulamWilayah,
  parseNamaPenginputFilter,
} from '@/lib/sulamClassOptions';
import { syncAllSulamData } from '@/lib/sulamMasterSync';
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

type OrderColKey =
  | 'lokasi'
  | 'wilayah'
  | 'tanggalOrder'
  | 'jumlah'
  | 'rit'
  | 'realRit'
  | 'ritCD'
  | 'ritFuso'
  | 'spek'
  | 'ketProses'
  | 'ketMati'
  | 'ketRitase'
  | 'namaPenginput';

const ORDER_COLUMN_RULES: ExcelColumnRule<OrderColKey>[] = [
  { key: 'lokasi', exactAliases: ['lokasi', 'petak', 'kode lokasi', 'kode petak'], includesAliases: ['lokasi', 'petak'] },
  { key: 'wilayah', exactAliases: ['wilayah', 'wil', 'kode wilayah'] },
  { key: 'tanggalOrder', exactAliases: ['tanggal order', 'tgl order', 'tanggal', 'tgl', 'date'], includesAliases: ['order'] },
  { key: 'jumlah', exactAliases: ['permintaan ritase jumlah', 'jumlah', 'jml', 'jumlah batang'], includesAliases: ['jumlah', 'batang', 'btg'] },
  { key: 'ritCD', exactAliases: ['rit cd', 'rit_cd', 'cd'] },
  { key: 'ritFuso', exactAliases: ['rit fuso', 'rit_fuso', 'fuso'] },
  { key: 'realRit', exactAliases: ['real rit', 'real_rit', 'permintaan real rit', 'permintaanrealrit'] },
  { key: 'rit', exactAliases: ['rit', 'permintaan rit', 'ritase'], includesAliases: ['permintaan rit'], excludes: ['real', 'cd', 'fuso', 'ket', 'std'] },
  { key: 'spek', exactAliases: ['spek bibit', 'spek bb', 'spek', 'bibit'], includesAliases: ['spek', 'bibit'] },
  { key: 'ketProses', exactAliases: ['keterangan proses', 'ket proses', 'ket. proses', 'keterangan', 'ket'], includesAliases: ['ket proses', 'keterangan proses'] },
  { key: 'ketMati', exactAliases: ['keterangan mati', 'ket mati', 'ket. mati'], includesAliases: ['mati'] },
  { key: 'ketRitase', exactAliases: ['keterangan ritase', 'ket ritase', 'ket. ritase'], includesAliases: ['ket ritase', 'keterangan ritase'] },
  { key: 'namaPenginput', exactAliases: ['nama penginput', 'penginput', 'created by'], includesAliases: ['penginput'] },
];

// GET: Ambil data master order sulam (11 kolom)
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search')?.trim() || '';
    const wilayah = searchParams.get('wilayah')?.trim() || '';
    const penginputList = parseNamaPenginputFilter(searchParams.get('namaPenginput'));
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
    const limit = Math.max(1, Math.min(200, parseInt(searchParams.get('limit') || '50', 10)));
    const skip = (page - 1) * limit;

    const where: any = {};
    if (search) {
      where.OR = [
        { lokasi: { contains: search, mode: 'insensitive' } },
        { spekBibit: { contains: search, mode: 'insensitive' } },
        { keteranganProses: { contains: search, mode: 'insensitive' } },
        { keteranganMati: { contains: search, mode: 'insensitive' } },
        { keteranganRitase: { contains: search, mode: 'insensitive' } },
      ];
    }
    if (wilayah && wilayah !== 'ALL' && wilayah !== 'Semua Wilayah') {
      const wilList = wilayah.split(',').map((w) => w.trim().toUpperCase());
      where.wilayah = { in: wilList };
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
        where.tanggalOrder = { gte: startDate, lte: endDate };
      }
    }

    const [total, rawData, speks, penginputOptions] = await Promise.all([
      prisma.masterDataOrderSulam.count({ where }),
      prisma.masterDataOrderSulam.findMany({
        where,
        orderBy: [{ tanggalOrder: 'desc' }, { id: 'desc' }],
        skip,
        take: limit,
      }),
      prisma.masterSpekBibitSulam.findMany({
        select: { spekBBSulamBtg: true, cd: true, fuso: true },
      }),
      getDistinctMasterPenginput('masterDataOrderSulam'),
    ]);

    const spekMap = buildSpekCapMap(speks);
    const data = rawData.map((rec) => {
      const base = {
        ...rec,
        tanggalMasukSistem: (rec as any).tanggalMasukSistem || rec.createdAt,
        namaPenginput: (rec as any).namaPenginput || null,
      };
      if ((rec.jumlah ?? 0) <= 0 && (rec.rit ?? 0) > 0 && rec.spekBibit) {
        const { cd } = findSpekCapacity(spekMap, rec.spekBibit);
        return { ...base, jumlah: Math.round(rec.rit * cd) };
      }
      return base;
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
    console.error('Error in GET /api/sulam/master-order:', error);
    return NextResponse.json(
      { success: false, message: 'Gagal memuat master data order sulam.' },
      { status: 500 }
    );
  }
}

// POST: Upload Excel (Replace All / Tambah Data) Master Data Order Sulam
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
      (name) => name.includes('order') || name.includes('sulam')
    );
    if (errorResponse || !rows) return errorResponse!;

    const detected = detectExcelColumns(rows, ORDER_COLUMN_RULES, 'lokasi');
    if (!detected) {
      return NextResponse.json(
        { success: false, message: 'Kolom "Lokasi" tidak ditemukan pada header Excel Order Sulam.' },
        { status: 400 }
      );
    }

    const speks = await prisma.masterSpekBibitSulam.findMany({
      select: { spekBBSulamBtg: true, cd: true, fuso: true },
    });
    const spekMap = buildSpekCapMap(speks);
    const { headerRowIdx, colMap } = detected;

    const getCell = (row: any[], key: OrderColKey) => {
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

      const rawWil = cleanExcelText(getCell(row, 'wilayah'));
      const wil = rawWil ? normalizeSulamWilayah(rawWil) || null : null;
      const tgl = parseExcelDateUTC(getCell(row, 'tanggalOrder'));
      const spek = cleanExcelText(getCell(row, 'spek'));
      const ritCD = Math.max(0, parseExcelNumber(getCell(row, 'ritCD')) ?? 0);
      const ritFuso = Math.max(0, parseExcelNumber(getCell(row, 'ritFuso')) ?? 0);
      const rawRit = Math.max(0, parseExcelNumber(getCell(row, 'rit')) ?? 0);
      const rit = ritCD > 0 || ritFuso > 0 ? ritCD + ritFuso : rawRit;
      const realRit = Math.max(0, parseExcelNumber(getCell(row, 'realRit')) ?? 0);

      const rawJml = Math.max(0, Math.round(parseExcelNumber(getCell(row, 'jumlah')) ?? 0));
      const { cd: stdRitCD, fuso: stdRitFuso } = findSpekCapacity(spekMap, spek);
      let jml = rawJml;
      if (ritCD > 0 || ritFuso > 0) {
        jml = rawJml > 0 ? rawJml : Math.round(ritCD * stdRitCD + ritFuso * stdRitFuso);
      } else if (jml <= 0 && rit > 0) {
        jml = Math.round(rit * stdRitCD);
      }

      const ketProses = cleanExcelText(getCell(row, 'ketProses'));
      const ketMati = cleanExcelText(getCell(row, 'ketMati'));
      const ketRitase = cleanExcelText(getCell(row, 'ketRitase'));
      const rawPenginput = cleanExcelText(getCell(row, 'namaPenginput'));
      const namaPenginput = rawPenginput && rawPenginput !== '-' ? rawPenginput : null;

      records.push({
        lokasi: lok,
        wilayah: wil,
        tanggalOrder: tgl,
        tanggalMasukSistem: new Date(),
        jumlah: jml,
        rit,
        permintaanRealRit: realRit,
        spekBibit: spek,
        keteranganProses: ketProses,
        keteranganMati: ketMati,
        keteranganRitase: ketRitase,
        namaPenginput,
      });
    }

    if (records.length === 0) {
      return NextResponse.json(
        { success: false, message: 'Tidak ada baris data order sulam yang valid untuk diimpor.' },
        { status: 400 }
      );
    }

    await prisma.$transaction(
      async (tx) => {
        if (mode === 'full_replace') {
          await tx.masterDataOrderSulam.deleteMany({});
        }
        for (let i = 0; i < records.length; i += 200) {
          await tx.masterDataOrderSulam.createMany({ data: records.slice(i, i + 200) });
        }
      },
      { timeout: 60000 }
    );

    await syncAllSulamData();

    return NextResponse.json({
      success: true,
      message: `Berhasil mengunggah ${records.length} data master order sulam (${mode === 'full_replace' ? 'Replace All' : 'Tambah Data'}).`,
    });
  } catch (error: any) {
    console.error('Error in POST /api/sulam/master-order:', error);
    return NextResponse.json(
      { success: false, message: 'Gagal memproses unggahan data master order sulam.' },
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

    const existing = await prisma.masterDataOrderSulam.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ success: false, message: 'Data master order tidak ditemukan.' }, { status: 404 });
    }

    await prisma.masterDataOrderSulam.delete({ where: { id } });
    await syncDeleteMasterOrderToForm(existing);
    await syncAllSulamData();

    return NextResponse.json({
      success: true,
      message: 'Data master order sulam dan data pengajuan form terkait berhasil dihapus.',
    });
  } catch (error: any) {
    console.error('Error in DELETE /api/sulam/master-order:', error);
    return NextResponse.json(
      { success: false, message: 'Gagal menghapus data master order sulam: ' + (error?.message || 'Unknown error') },
      { status: 500 }
    );
  }
}
