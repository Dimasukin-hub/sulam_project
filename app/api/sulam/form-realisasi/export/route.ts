import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAuthenticatedUser } from '@/lib/auth';
import { getLockedActorWilayah } from '@/lib/sulamFormSync';
import { formatOrderDateDDMMYYYY } from '@/lib/sulamClassOptions';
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
        { jenisBibitDrop: { contains: search, mode: 'insensitive' } },
        { namaPenginput: { contains: search, mode: 'insensitive' } },
      ];
    }
    const effectiveWilayah = lockedWilayah || (wilayah && wilayah !== 'ALL' ? wilayah : '');
    if (effectiveWilayah) {
      where.wilayah = { equals: effectiveWilayah, mode: 'insensitive' };
    }

    const rawData = await prisma.formRealisasiSulam.findMany({
      where,
      orderBy: [{ tanggal: 'desc' }, { id: 'desc' }],
    });

    const missingRows = rawData.filter((r) => !r.namaPenginput);
    let rows = rawData;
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

      rows = rawData.map((row) => {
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

    const excelRows = rows.map((item, idx) => ({
      no: idx + 1,
      lokasi: item.lokasi,
      wilayah: item.wilayah || '-',
      tanggal: formatOrderDateDDMMYYYY(item.tanggal),
      jenisBibitDrop: item.jenisBibitDrop || '-',
      jumlahTk: item.jumlahTk ? `${item.jumlahTk} Org` : '-',
      jumlahBibit: Number(item.jumlahBibit || 0),
      estimasiRit: `~${Math.max(1, Math.ceil(Number(item.jumlahBibit || 0) / 2000))} Rit`,
      namaPenginput: item.namaPenginput || '-',
    }));

    const buffer = await buildCenteredExcelBuffer({
      sheetName: 'Riwayat Form Realisasi Sulam',
      headerBgArgb: 'FF0D9488',
      columns: [
        { header: 'No', key: 'no', width: 7 },
        { header: 'Lokasi', key: 'lokasi', width: 14 },
        { header: 'Wilayah', key: 'wilayah', width: 12 },
        { header: 'Tanggal', key: 'tanggal', width: 15 },
        { header: 'Jenis Bibit Drop', key: 'jenisBibitDrop', width: 24 },
        { header: 'Jumlah TK', key: 'jumlahTk', width: 14 },
        { header: 'Jumlah Bibit (Btg)', key: 'jumlahBibit', width: 20, numFmt: '#,##0' },
        { header: 'Estimasi Rit', key: 'estimasiRit', width: 15 },
        { header: 'Nama Penginput', key: 'namaPenginput', width: 22 },
      ],
      rows: excelRows,
    });

    const dateTag = new Date().toISOString().slice(0, 10);
    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="Riwayat_Form_Realisasi_Sulam_${dateTag}.xlsx"`,
      },
    });
  } catch (error: any) {
    console.error('Error exporting form realisasi sulam:', error);
    return NextResponse.json(
      { success: false, message: 'Gagal mengekspor data form realisasi sulam.' },
      { status: 500 }
    );
  }
}
