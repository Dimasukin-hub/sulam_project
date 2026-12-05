import { NextRequest, NextResponse } from 'next/server';
import { extractRecordId, verifySulamMasterDelete } from '@/lib/sulamFormSync';
import { prisma } from '@/lib/prisma';
import {
  STS_SAP_COLUMNS,
  cleanSapNum,
  cleanSapStr,
  normalizeSapHeader,
  parseSapExcelDate,
} from '@/lib/stsSapColumns';
import { syncListSulamTable } from '@/lib/listSulamCalculator';
import {
  isSkippableExcelKey,
  parseUploadMode,
  readExcelSheetRows,
  verifySulamMasterWrite,
} from '@/lib/sulamUploadHelper';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search')?.trim() || '';
    const plantation = searchParams.get('plantation')?.trim() || '';
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
    const limit = Math.max(1, Math.min(200, parseInt(searchParams.get('limit') || '50', 10)));
    const skip = (page - 1) * limit;

    const where: any = {};
    if (search) {
      where.OR = [
        { lokasi: { contains: search, mode: 'insensitive' } },
        { statusLokasi: { contains: search, mode: 'insensitive' } },
        { deskripsi: { contains: search, mode: 'insensitive' } },
        { plantationCode: { contains: search, mode: 'insensitive' } },
        { kodeZona: { contains: search, mode: 'insensitive' } },
        { orderCode: { contains: search, mode: 'insensitive' } },
      ];
    }
    if (plantation && plantation !== 'ALL') {
      const list = plantation.split(',').map((w) => w.trim().toUpperCase()).filter(Boolean);
      if (list.length > 0) where.plantationCode = { in: list };
    }

    const [total, data] = await Promise.all([
      prisma.stsSap.count({ where }),
      prisma.stsSap.findMany({
        where,
        orderBy: [{ id: 'asc' }],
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
    console.error('Error in GET /api/sulam/master-sts-sap:', error);
    return NextResponse.json(
      { success: false, message: 'Gagal memuat data Sts SAP.' },
      { status: 500 }
    );
  }
}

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
      (name) => name.includes('sts sap') || name.includes('sap')
    );
    if (errorResponse || !rows) return errorResponse!;

    // Build normalized header -> column definition map
    const headerDefMap = new Map<string, (typeof STS_SAP_COLUMNS)[number]>();
    for (const col of STS_SAP_COLUMNS) {
      headerDefMap.set(normalizeSapHeader(col.header), col);
    }

    // Detect header row & map first occurrence of each column (safely skipping duplicate headers / blank spacers)
    let headerRowIdx = 0;
    const colIndexMap = new Map<string, number>();

    for (let r = 0; r < Math.min(rows.length, 15); r++) {
      const row = rows[r];
      if (!Array.isArray(row)) continue;
      let matchedCount = 0;
      const candidateMap = new Map<string, number>();
      for (let c = 0; c < row.length; c++) {
        const norm = normalizeSapHeader(row[c]);
        if (!norm) continue;
        const def = headerDefMap.get(norm);
        if (def && !candidateMap.has(def.key)) {
          candidateMap.set(def.key, c);
          matchedCount++;
        }
      }
      if (candidateMap.has('lokasi') && matchedCount >= 3) {
        headerRowIdx = r;
        for (const [k, idx] of candidateMap.entries()) {
          colIndexMap.set(k, idx);
        }
        break;
      }
    }

    const lokasiCol = colIndexMap.get('lokasi');
    if (lokasiCol === undefined) {
      return NextResponse.json(
        { success: false, message: 'Kolom "Lokasi" tidak ditemukan pada file Excel Sts SAP.' },
        { status: 400 }
      );
    }

    const records: any[] = [];
    for (let r = headerRowIdx + 1; r < rows.length; r++) {
      const row = rows[r];
      if (!Array.isArray(row)) continue;
      const rawLok = cleanSapStr(row[lokasiCol]);
      if (!rawLok) continue;
      const lokasi = rawLok.toUpperCase();
      if (isSkippableExcelKey(lokasi)) continue;

      const rec: Record<string, any> = { lokasi };
      for (const col of STS_SAP_COLUMNS) {
        if (col.key === 'lokasi') continue;
        const idx = colIndexMap.get(col.key);
        const val = idx !== undefined ? row[idx] : undefined;
        if (col.type === 'number') {
          rec[col.key] = cleanSapNum(val);
        } else if (col.type === 'date') {
          rec[col.key] = parseSapExcelDate(val);
        } else {
          rec[col.key] = cleanSapStr(val);
        }
      }
      records.push(rec);
    }

    if (records.length === 0) {
      return NextResponse.json(
        { success: false, message: 'Tidak ada baris data Sts SAP yang valid untuk diimpor.' },
        { status: 400 }
      );
    }

    await prisma.$transaction(
      async (tx) => {
        if (mode === 'full_replace') {
          await tx.stsSap.deleteMany({});
        } else {
          // Mode Tambah Data: hapus baris lama untuk lokasi yang sama agar status baru tidak tertimpa baris lama
          const uniqueLocations = Array.from(new Set<string>(records.map((r) => r.lokasi)));
          for (let i = 0; i < uniqueLocations.length; i += 1000) {
            await tx.stsSap.deleteMany({
              where: { lokasi: { in: uniqueLocations.slice(i, i + 1000) } },
            });
          }
        }
        for (let i = 0; i < records.length; i += 200) {
          await tx.stsSap.createMany({ data: records.slice(i, i + 200) });
        }
      },
      { timeout: 60000 }
    );

    const totalCount = await prisma.stsSap.count();
    await syncListSulamTable();

    return NextResponse.json({
      success: true,
      message:
        mode === 'full_replace'
          ? `Replace All berhasil: ${records.length} data Sts SAP baru menggantikan data lama.`
          : `Tambah Data berhasil: ${records.length} baris diproses (Total: ${totalCount} data).`,
      data: { processedCount: records.length, totalCount, mode },
    });
  } catch (error: any) {
    console.error('Error in POST /api/sulam/master-sts-sap:', error);
    return NextResponse.json(
      { success: false, message: 'Gagal mengunggah data Sts SAP: ' + (error?.message || 'Unknown error') },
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

    const existing = await prisma.stsSap.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ success: false, message: 'Data master Sts SAP tidak ditemukan.' }, { status: 404 });
    }

    await prisma.stsSap.delete({ where: { id } });
    await syncListSulamTable();

    return NextResponse.json({ success: true, message: 'Data master Sts SAP berhasil dihapus.' });
  } catch (error: any) {
    console.error('Error in DELETE /api/sulam/master-sts-sap:', error);
    return NextResponse.json(
      { success: false, message: 'Gagal menghapus data Sts SAP: ' + (error?.message || 'Unknown error') },
      { status: 500 }
    );
  }
}

