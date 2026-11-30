import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import ExcelJS from 'exceljs';
import { STS_SAP_COLUMNS, formatSapDateDisplay } from '@/lib/stsSapColumns';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search')?.trim() || '';
    const plantation = searchParams.get('plantation')?.trim() || '';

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

    const records = await prisma.stsSap.findMany({
      where,
      orderBy: [{ id: 'asc' }],
    });

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'PT GGP - PG1 Monitoring System';
    workbook.created = new Date();

    const worksheet = workbook.addWorksheet('Sts SAP', {
      views: [{ showGridLines: true, state: 'frozen', ySplit: 1 }],
    });

    worksheet.columns = STS_SAP_COLUMNS.map((col) => ({
      header: col.header,
      key: col.key,
      width: col.width || 16,
    }));

    const headerRow = worksheet.getRow(1);
    headerRow.height = 28;
    headerRow.eachCell((cell) => {
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF059669' },
      };
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
      cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFD1D5DB' } },
        bottom: { style: 'medium', color: { argb: 'FF9CA3AF' } },
        left: { style: 'thin', color: { argb: 'FFD1D5DB' } },
        right: { style: 'thin', color: { argb: 'FFD1D5DB' } },
      };
    });

    for (const rec of records) {
      const rowData: Record<string, any> = {};
      for (const col of STS_SAP_COLUMNS) {
        const val = (rec as any)[col.key];
        if (col.type === 'date') {
          rowData[col.key] = val ? formatSapDateDisplay(val) : '';
        } else if (col.type === 'number') {
          rowData[col.key] = val !== null && val !== undefined ? val : '';
        } else {
          rowData[col.key] = val ?? '';
        }
      }
      const row = worksheet.addRow(rowData);
      row.height = 20;
      row.eachCell({ includeEmpty: true }, (cell) => {
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
        cell.border = {
          top: { style: 'thin', color: { argb: 'FFE5E7EB' } },
          bottom: { style: 'thin', color: { argb: 'FFE5E7EB' } },
          left: { style: 'thin', color: { argb: 'FFE5E7EB' } },
          right: { style: 'thin', color: { argb: 'FFE5E7EB' } },
        };
        cell.font = { size: 9 };
      });
    }

    const buffer = await workbook.xlsx.writeBuffer();

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': 'attachment; filename="Master_Data_Sts_SAP.xlsx"',
      },
    });
  } catch (error: any) {
    console.error('Error exporting Sts SAP:', error);
    return NextResponse.json(
      { success: false, message: 'Gagal mengekspor data Sts SAP.' },
      { status: 500 }
    );
  }
}

