import { NextRequest, NextResponse } from 'next/server';
import { extractRecordId, verifySulamMasterDelete } from '@/lib/sulamFormSync';
import { prisma } from '@/lib/prisma';
import { syncAllSulamData } from '@/lib/sulamMasterSync';
import {
  cleanExcelText,
  detectExcelColumns,
  ExcelColumnRule,
  parseExcelNumber,
  parseUploadMode,
  readExcelSheetRows,
  verifySulamMasterWrite,
} from '@/lib/sulamUploadHelper';

export const dynamic = 'force-dynamic';

type SpekColKey = 'spek' | 'cd' | 'fuso' | 'spesifikasi' | 'keterangan';

const SPEK_COLUMN_RULES: ExcelColumnRule<SpekColKey>[] = [
  { key: 'spek', exactAliases: ['spek bb sulam btg', 'spek_bb_sulam_btg', 'spek bb', 'spek bibit', 'spek', 'bibit'], excludes: ['spesifikasi'] },
  { key: 'spesifikasi', exactAliases: ['spesifikasi', 'spek detail'], includesAliases: ['spesifikasi'] },
  { key: 'cd', exactAliases: ['cd', 'std rit cd', 'std cd'], includesAliases: ['cd'] },
  { key: 'fuso', exactAliases: ['fuso', 'std rit fuso', 'std fuso'], includesAliases: ['fuso'] },
  { key: 'keterangan', exactAliases: ['keterangan', 'ket'], includesAliases: ['ket'] },
];

// GET: Ambil master data Spek Bibit Sulam (5 kolom)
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
        { spekBBSulamBtg: { contains: search, mode: 'insensitive' } },
        { spesifikasi: { contains: search, mode: 'insensitive' } },
        { keterangan: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [total, data] = await Promise.all([
      prisma.masterSpekBibitSulam.count({ where }),
      prisma.masterSpekBibitSulam.findMany({
        where,
        orderBy: [{ spekBBSulamBtg: 'asc' }],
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
        totalPages: Math.ceil(total / limit) || 1,
      },
    });
  } catch (error: any) {
    console.error('Error in GET /api/sulam/master-spek:', error);
    return NextResponse.json(
      { success: false, message: 'Gagal memuat master data spek bibit sulam.' },
      { status: 500 }
    );
  }
}

// POST: Upload Excel Spek Bibit Sulam (Replace All / Tambah Data)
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
      (name) => name.includes('spek') || name.includes('bibit')
    );
    if (errorResponse || !rows) return errorResponse!;

    const detected = detectExcelColumns(rows, SPEK_COLUMN_RULES, 'spek');
    if (!detected) {
      return NextResponse.json(
        { success: false, message: 'Kolom "Spek BB Sulam Btg" tidak ditemukan pada header Excel Spek Bibit.' },
        { status: 400 }
      );
    }
    const { headerRowIdx, colMap } = detected;

    const getCell = (row: any[], key: SpekColKey) => {
      const idx = colMap[key];
      return idx !== undefined ? row[idx] : undefined;
    };

    // Deduplikasi berdasarkan key spekBBSulamBtg (case-insensitive) agar constraint @unique aman
    const dedupedMap = new Map<
      string,
      { spekBBSulamBtg: string; cd: number; fuso: number; spesifikasi: string | null; keterangan: string | null }
    >();

    for (let r = headerRowIdx + 1; r < rows.length; r++) {
      const row = rows[r];
      if (!Array.isArray(row)) continue;
      const spek = cleanExcelText(getCell(row, 'spek'));
      if (!spek) continue;
      const spekUpper = spek.toUpperCase();
      if (spekUpper === 'TOTAL' || spekUpper.startsWith('TOTAL ') || spekUpper === 'SPEK BB SULAM BTG') continue;

      const cd = Math.max(0, Math.round(parseExcelNumber(getCell(row, 'cd')) ?? 0));
      const fuso = Math.max(0, Math.round(parseExcelNumber(getCell(row, 'fuso')) ?? 0));
      const spesifikasi = cleanExcelText(getCell(row, 'spesifikasi'));
      const keterangan = cleanExcelText(getCell(row, 'keterangan'));

      dedupedMap.set(spek.toLowerCase(), {
        spekBBSulamBtg: spek,
        cd,
        fuso,
        spesifikasi,
        keterangan,
      });
    }

    const records = Array.from(dedupedMap.values());
    if (records.length === 0) {
      return NextResponse.json(
        { success: false, message: 'Tidak ada baris data spek bibit yang valid untuk diimpor.' },
        { status: 400 }
      );
    }

    await prisma.$transaction(
      async (tx) => {
        if (mode === 'full_replace') {
          await tx.masterSpekBibitSulam.deleteMany({});
          for (let i = 0; i < records.length; i += 200) {
            await tx.masterSpekBibitSulam.createMany({ data: records.slice(i, i + 200), skipDuplicates: true });
          }
        } else {
          const existingRows = await tx.masterSpekBibitSulam.findMany({
            select: { id: true, spekBBSulamBtg: true },
          });
          const existingByLower = new Map<string, number>();
          for (const ex of existingRows) {
            existingByLower.set(ex.spekBBSulamBtg.trim().toLowerCase(), ex.id);
          }

          for (const rec of records) {
            const existingId = existingByLower.get(rec.spekBBSulamBtg.toLowerCase());
            if (existingId !== undefined) {
              await tx.masterSpekBibitSulam.update({
                where: { id: existingId },
                data: rec,
              });
            } else {
              const created = await tx.masterSpekBibitSulam.create({ data: rec });
              existingByLower.set(created.spekBBSulamBtg.trim().toLowerCase(), created.id);
            }
          }
        }
      },
      { timeout: 60000 }
    );

    await syncAllSulamData();

    return NextResponse.json({
      success: true,
      message: `Berhasil mengunggah ${records.length} data master spek bibit sulam (${mode === 'full_replace' ? 'Replace All' : 'Tambah Data'}).`,
    });
  } catch (error: any) {
    console.error('Error in POST /api/sulam/master-spek:', error);
    return NextResponse.json(
      { success: false, message: 'Gagal memproses unggahan data master spek bibit sulam.' },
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

    const existing = await prisma.masterSpekBibitSulam.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ success: false, message: 'Data master spek bibit tidak ditemukan.' }, { status: 404 });
    }

    await prisma.masterSpekBibitSulam.delete({ where: { id } });
    await syncAllSulamData();

    return NextResponse.json({ success: true, message: 'Data master spek bibit sulam berhasil dihapus.' });
  } catch (error: any) {
    console.error('Error in DELETE /api/sulam/master-spek:', error);
    return NextResponse.json(
      { success: false, message: 'Gagal menghapus data master spek bibit sulam: ' + (error?.message || 'Unknown error') },
      { status: 500 }
    );
  }
}

