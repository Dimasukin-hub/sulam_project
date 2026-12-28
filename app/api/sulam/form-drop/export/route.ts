import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAuthenticatedUser } from '@/lib/auth';
import { getLockedActorWilayah } from '@/lib/sulamFormSync';
import {
  buildSpekCapMap,
  computeConvertedDropRit,
  findSpekCapacity,
  formatOrderDateDDMMYYYY,
} from '@/lib/sulamClassOptions';
import { buildCenteredExcelBuffer } from '@/lib/sulamFormExport';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const auth = await requireAuthenticatedUser(request);
  if (!auth.user) return auth.response;

  try {
    const { lockedWilayah } = await getLockedActorWilayah(request);
    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search')?.trim() || '';
    const wilayah = searchParams.get('wilayah')?.trim().toUpperCase() || '';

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

    const [rawData, spekList] = await Promise.all([
      prisma.formDropSulam.findMany({
        where,
        orderBy: [{ tanggal: 'desc' }, { id: 'desc' }],
      }),
      prisma.masterSpekBibitSulam.findMany({
        select: { spekBBSulamBtg: true, cd: true, fuso: true },
      }),
    ]);

    const spekCapMap = buildSpekCapMap(spekList);

    const missingRows = rawData.filter((r) => !r.namaPenginput);
    let rows = rawData;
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
          namaPenginput: true,
        },
        orderBy: { id: 'desc' },
      });

      rows = rawData.map((row) => {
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

    const excelRows = rows.map((item, idx) => {
      const cap = findSpekCapacity(spekCapMap, item.jenisBibitOrder || item.kelasBibit);
      const totalConverted = computeConvertedDropRit(
        Number(item.cd || 0),
        Number(item.fuso || 0),
        cap.cd,
        cap.fuso
      );
      return {
        no: idx + 1,
        lokasi: item.lokasi,
        wilayah: item.wilayah || '-',
        tanggal: formatOrderDateDDMMYYYY(item.tanggal),
        jenisBibitOrder: item.jenisBibitOrder || '-',
        cd: Number(item.cd || 0),
        fuso: Number(item.fuso || 0),
        totalRitCd: totalConverted,
        namaPenginput: item.namaPenginput || '-',
      };
    });

    const buffer = await buildCenteredExcelBuffer({
      sheetName: 'Riwayat Form Drop Sulam',
      headerBgArgb: 'FF059669',
      columns: [
        { header: 'No', key: 'no', width: 7 },
        { header: 'Lokasi', key: 'lokasi', width: 14 },
        { header: 'Wilayah', key: 'wilayah', width: 12 },
        { header: 'Tanggal', key: 'tanggal', width: 15 },
        { header: 'Jenis Bibit Order', key: 'jenisBibitOrder', width: 24 },
        { header: 'CD (Rit)', key: 'cd', width: 12 },
        { header: 'Fuso (Rit)', key: 'fuso', width: 12 },
        { header: 'Total (Rit CD)', key: 'totalRitCd', width: 16 },
        { header: 'Nama Penginput', key: 'namaPenginput', width: 22 },
      ],
      rows: excelRows,
    });

    const dateTag = new Date().toISOString().slice(0, 10);
    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="Riwayat_Form_Drop_Sulam_${dateTag}.xlsx"`,
      },
    });
  } catch (error: any) {
    console.error('Error exporting form drop sulam:', error);
    return NextResponse.json(
      { success: false, message: 'Gagal mengekspor data form drop sulam.' },
      { status: 500 }
    );
  }
}
