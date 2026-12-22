import { NextRequest, NextResponse } from 'next/server';
import { requireAuthenticatedUser } from '@/lib/auth';
import ExcelJS from 'exceljs';
import { computeListSulamRows, filterAndSortListSulamRows } from '@/lib/listSulamCalculator';
import { parseSulamPeriodParams } from '@/lib/sulamClassOptions';
import { loadSulamPrioritySettings } from '@/lib/sulamPriorityConfigServer';

export const dynamic = 'force-dynamic';

interface HeaderStyleSpec {
  fillArgb: string;
  fontArgb: string;
}

const SLATE_HEADER: HeaderStyleSpec = { fillArgb: 'FFF1F5F9', fontArgb: 'FF334155' };
const BLUE_HEADER: HeaderStyleSpec = { fillArgb: 'FFDBEAFE', fontArgb: 'FF1E3A8A' };
const AMBER_HEADER: HeaderStyleSpec = { fillArgb: 'FFFEF3C7', fontArgb: 'FF78350F' };
const EMERALD_HEADER: HeaderStyleSpec = { fillArgb: 'FFD1FAE5', fontArgb: 'FF064E3B' };

const HEADER_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  bottom: { style: 'medium', color: { argb: 'FF94A3B8' } },
  left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
};

const DATA_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
  bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
  left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
  right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
};

const COLUMNS: Array<{ header: string; width: number; style: HeaderStyleSpec }> = [
  { header: 'NO.', width: 7, style: SLATE_HEADER },
  { header: 'WIL', width: 9, style: SLATE_HEADER },
  { header: 'LOKASI', width: 11, style: SLATE_HEADER },
  { header: 'STS SAAT INI', width: 14, style: SLATE_HEADER },
  { header: 'JENIS BIBIT', width: 12, style: SLATE_HEADER },
  { header: 'KELAS BIBIT', width: 12, style: SLATE_HEADER },
  { header: 'TGL RAWAT', width: 13, style: SLATE_HEADER },
  { header: 'TGL F MAX', width: 13, style: SLATE_HEADER },
  { header: 'TGL ORDER', width: 13, style: SLATE_HEADER },
  { header: 'UMUR FORCING', width: 14, style: SLATE_HEADER },
  { header: 'PRIORITAS', width: 11, style: SLATE_HEADER },
  { header: 'SPEK BIBIT', width: 22, style: SLATE_HEADER },
  { header: 'PERMINTAAN JUMLAH', width: 16, style: BLUE_HEADER },
  { header: 'PERMINTAAN RIT', width: 15, style: BLUE_HEADER },
  { header: 'DROP REAL', width: 12, style: AMBER_HEADER },
  { header: 'DROP DEV', width: 12, style: AMBER_HEADER },
  { header: '%DROP', width: 11, style: AMBER_HEADER },
  { header: 'SULAM REAL', width: 13, style: EMERALD_HEADER },
  { header: 'SULAM SALDO', width: 13, style: EMERALD_HEADER },
  { header: '%SULAM', width: 11, style: EMERALD_HEADER },
  { header: 'LAST SULAM', width: 14, style: EMERALD_HEADER },
  { header: 'TK', width: 10, style: EMERALD_HEADER },
  { header: 'JUMLAH BIBIT/TK', width: 16, style: EMERALD_HEADER },
  { header: 'KET PROSES', width: 15, style: SLATE_HEADER },
  { header: 'ALASAN SULAM', width: 22, style: SLATE_HEADER },
  { header: 'KET RITASE', width: 18, style: SLATE_HEADER },
];

function parseOptionalInt(val: string | null): number | null {
  if (val === null || val.trim() === '') return null;
  const n = parseInt(val, 10);
  return isNaN(n) ? null : n;
}

export async function GET(request: NextRequest) {
  const auth = await requireAuthenticatedUser(request);
  if (!auth.user) return auth.response;

  try {
    const { searchParams } = new URL(request.url);
    const proses = searchParams.get('proses')?.trim() || '';
    const wilayah = searchParams.get('wilayah')?.trim() || '';
    const search = searchParams.get('search')?.trim() || '';
    const locations = searchParams.get('locations')?.trim() || '';
    const spekBibit = searchParams.get('spekBibit')?.trim() || '';
    const alasanSulam = searchParams.get('alasanSulam')?.trim() || '';
    const prioritas = searchParams.get('prioritas')?.trim() || '';
    const umurMin = parseOptionalInt(searchParams.get('umurMin'));
    const umurMax = parseOptionalInt(searchParams.get('umurMax'));
    const period = parseSulamPeriodParams(searchParams);
    const sortBy = searchParams.get('sortBy')?.trim() || '';
    const sortOrder: 'asc' | 'desc' = searchParams.get('sortOrder') === 'desc' ? 'desc' : 'asc';

    const [{ allCalculatedRows }, prioritySettings] = await Promise.all([
      computeListSulamRows(),
      loadSulamPrioritySettings(),
    ]);
    const exportRows = filterAndSortListSulamRows(allCalculatedRows, {
      proses,
      wilayah,
      search,
      locations,
      period,
      umurMin,
      umurMax,
      spekBibit,
      alasanSulam,
      prioritas,
      sortBy,
      sortOrder,
      prioritySettings,
    });

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'PT GGP - PG1 Monitoring System';
    workbook.created = new Date();

    const worksheet = workbook.addWorksheet('List Sulam', {
      views: [{ showGridLines: true }],
    });

    COLUMNS.forEach((col, idx) => {
      worksheet.getColumn(idx + 1).width = col.width;
    });

    // Header 1 baris tanpa merge agar seluruh kolom langsung bisa difilter di Excel
    const headerRow = worksheet.getRow(1);
    headerRow.height = 28;
    COLUMNS.forEach((col, idx) => {
      const cell = headerRow.getCell(idx + 1);
      cell.value = col.header;
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: col.style.fillArgb },
      };
      cell.font = { bold: true, color: { argb: col.style.fontArgb }, size: 10 };
      cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
      cell.border = HEADER_BORDER;
    });

    exportRows.forEach((row, idx) => {
      const umurDisplay =
        row.umurForcing !== '' && row.umurForcing !== '-' ? `${row.umurForcing} bln` : '';
      const excelRow = worksheet.addRow([
        idx + 1,
        row.wilayah || '',
        row.lokasi,
        row.stsSaatIni || '',
        row.jenisBibit || '',
        row.kelasBibit || '',
        row.tglRawat || '',
        row.tglFMax || '',
        row.tglOrder || '',
        umurDisplay,
        row.prioritas || '-',
        row.spekBibit || '-',
        row.permintaanJumlah ?? 0,
        row.permintaanRit ?? 0,
        row.dropReal ?? 0,
        row.dropDev ?? 0,
        row.dropPct !== null && row.dropPct !== undefined ? `${row.dropPct}%` : '',
        row.sulamReal ?? 0,
        row.sulamSaldo ?? 0,
        row.sulamPct !== '-' ? `${row.sulamPct}%` : '-',
        row.sulamLastDate || '-',
        row.tk !== null && row.tk !== undefined && row.tk > 0 ? Number(row.tk) : '-',
        row.jumlahBibitPerTk !== null && row.jumlahBibitPerTk !== undefined
          ? Number(row.jumlahBibitPerTk)
          : '-',
        row.keteranganProses || '-',
        row.keteranganMati || '-',
        row.keteranganRitase || '-',
      ]);

      excelRow.height = 20;
      const isAlt = idx % 2 === 1;
      for (let c = 1; c <= COLUMNS.length; c++) {
        const cell = excelRow.getCell(c);
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
        cell.border = DATA_BORDER;
        cell.font = {
          size: 9.5,
          bold: c === 3 || c === 11 || c === 13 || c === 15 || c === 18,
          color: { argb: 'FF1E293B' },
        };
        if (isAlt) {
          cell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: 'FFF8FAFC' },
          };
        }
        if (c === 13) {
          cell.numFmt = '#,##0';
        }
      }
    });

    const lastRow = Math.max(1, exportRows.length + 1);
    worksheet.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: lastRow, column: COLUMNS.length },
    };

    const buf = await workbook.xlsx.writeBuffer();

    return new NextResponse(buf, {
      status: 200,
      headers: {
        'Content-Disposition': `attachment; filename="Monitor_List_Sulam_${new Date().toISOString().slice(0, 10)}.xlsx"`,
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      },
    });
  } catch (error: any) {
    console.error('Error in GET /api/sulam/export:', error);
    return NextResponse.json(
      { success: false, message: 'Gagal mengekspor data monitoring sulam.' },
      { status: 500 }
    );
  }
}
