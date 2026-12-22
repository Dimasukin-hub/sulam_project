import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAuthenticatedUser } from '@/lib/auth';
import ExcelJS from 'exceljs';
import {
  buildNamaPenginputWhereClause,
  buildSpekCapMap,
  formatWibDateDDMMYYYY,
  normalizeSulamWilayah,
  parseNamaPenginputFilter,
} from '@/lib/sulamClassOptions';
import { buildLatestOrderLookupMap, deriveMasterDropFields } from '@/lib/sulamMasterSync';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const auth = await requireAuthenticatedUser(request);
  if (!auth.user) return auth.response;

  try {
    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search')?.trim() || '';
    const wilayah = searchParams.get('wilayah')?.trim() || '';
    const penginputList = parseNamaPenginputFilter(searchParams.get('namaPenginput'));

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

    const [rawDrops, orders, speks] = await Promise.all([
      prisma.masterDataDropBibitSulam.findMany({
        where,
        orderBy: [{ tanggal: 'desc' }, { id: 'desc' }],
      }),
      prisma.masterDataOrderSulam.findMany({
        select: { lokasi: true, wilayah: true, spekBibit: true, tanggalOrder: true },
        orderBy: [{ tanggalOrder: 'desc' }, { id: 'desc' }],
      }),
      prisma.masterSpekBibitSulam.findMany({}),
    ]);

    const orderMap = buildLatestOrderLookupMap(orders);
    const spekCapMap = buildSpekCapMap(speks);

    // Filter wilayah bila diminta
    let filteredDrops = rawDrops;
    if (wilayah && wilayah !== 'ALL' && wilayah !== 'Semua Wilayah') {
      const wilList = wilayah.split(',').map((w) => normalizeSulamWilayah(w));
      filteredDrops = rawDrops.filter((d) => {
        const lok = d.lokasi.trim().toUpperCase();
        const matched = orderMap.get(lok);
        return matched?.wilayah && wilList.includes(matched.wilayah);
      });
    }

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'PT GGP - PG1 Monitoring System';
    workbook.created = new Date();

    const worksheet = workbook.addWorksheet('Master Drop Sulam', {
      views: [{ showGridLines: true }],
    });

    worksheet.columns = [
      { header: 'No', key: 'no', width: 6 },
      { header: 'Lokasi', key: 'lokasi', width: 12 },
      { header: 'Hasil Ha', key: 'hasilHa', width: 12 },
      { header: 'Hasil Btg', key: 'hasilBtg', width: 14 },
      { header: 'Tanggal', key: 'tanggal', width: 14 },
      { header: 'Tanggal Masuk Sistem', key: 'tanggalMasukSistem', width: 20 },
      { header: 'Bibit Ordered', key: 'bibitOrdered', width: 22 },
      { header: 'Std Rit', key: 'stdRit', width: 12 },
      { header: 'Jumlah Rit', key: 'jumlahRit', width: 12 },
      { header: 'Jenis Unit', key: 'jenisUnit', width: 12 },
      { header: 'Tanggal Order', key: 'tanggalOrder', width: 14 },
      { header: 'Nama Penginput', key: 'namaPenginput', width: 18 },
      { header: 'Status Drop', key: 'statusDrop', width: 14 },
    ];

    const headerRow = worksheet.getRow(1);
    headerRow.height = 26;
    headerRow.eachCell((cell) => {
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFD97706' }, // Amber theme
      };
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFD1D5DB' } },
        bottom: { style: 'medium', color: { argb: 'FF9CA3AF' } },
        left: { style: 'thin', color: { argb: 'FFD1D5DB' } },
        right: { style: 'thin', color: { argb: 'FFD1D5DB' } },
      };
    });

    filteredDrops.forEach((d, idx) => {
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
      const bibitOrdered = derived.bibitOrdered || '-';
      const stdRit = derived.stdRit;
      const jumlahRit: number | string = derived.jumlahRit !== null ? derived.jumlahRit : '-';
      const tanggalOrder = derived.tanggalOrder;
      const statusDrop = derived.statusDrop;

      let tglStr = '-';
      if (d.tanggal) {
        const dt = new Date(d.tanggal);
        if (!isNaN(dt.getTime())) {
          tglStr = `${String(dt.getUTCDate()).padStart(2, '0')}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${dt.getUTCFullYear()}`;
        }
      }

      let tglOrderStr = '-';
      if (tanggalOrder) {
        const dto = new Date(tanggalOrder);
        if (!isNaN(dto.getTime())) {
          tglOrderStr = `${String(dto.getUTCDate()).padStart(2, '0')}-${String(dto.getUTCMonth() + 1).padStart(2, '0')}-${dto.getUTCFullYear()}`;
        }
      }

      const row = worksheet.addRow({
        no: idx + 1,
        lokasi: d.lokasi,
        hasilHa: d.hasilHa ?? 0,
        hasilBtg: derived.hasilBtg ?? 0,
        tanggal: tglStr,
        tanggalMasukSistem: formatWibDateDDMMYYYY((d as any).tanggalMasukSistem || d.createdAt),
        bibitOrdered: bibitOrdered,
        stdRit: stdRit !== null ? stdRit : '-',
        jumlahRit: jumlahRit,
        jenisUnit: d.jenisUnit || 'CD',
        tanggalOrder: tglOrderStr,
        namaPenginput: (d as any).namaPenginput || '-',
        statusDrop: statusDrop,
      });

      row.height = 20;
      row.eachCell((cell) => {
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
        cell.border = {
          top: { style: 'thin', color: { argb: 'FFE5E7EB' } },
          bottom: { style: 'thin', color: { argb: 'FFE5E7EB' } },
          left: { style: 'thin', color: { argb: 'FFE5E7EB' } },
          right: { style: 'thin', color: { argb: 'FFE5E7EB' } },
        };
        cell.font = { size: 9 };
      });
    });

    const buffer = await workbook.xlsx.writeBuffer();

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="Master_Data_Drop_Bibit_Sulam_${new Date().toISOString().slice(0, 10)}.xlsx"`,
      },
    });
  } catch (error: any) {
    console.error('Error exporting master drop sulam:', error);
    return NextResponse.json(
      { success: false, message: 'Gagal mengekspor data master drop sulam: ' + error.message },
      { status: 500 }
    );
  }
}
