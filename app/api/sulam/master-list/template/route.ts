import { NextResponse } from 'next/server';
import { requireAuthenticatedUser } from '@/lib/auth';
import ExcelJS from 'exceljs';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await requireAuthenticatedUser(request);
  if (!auth.user) return auth.response;

  try {
    const templateData = [
      {
        'Wilayah': 'AW01',
        'Lokasi': '002G',
        'Jenis BB': 'Sucker',
        'Kelas BB': 'No. 2',
        'Spek BB': 'No. 0 Pangkas 60cm',
        'Tgl Rawat': '2025-10-15',
        'Tgl Std Forcing': '2026-08-15',
        'Tgl F Prod': '2026-09-01',
        'Tgl F Max': '2026-09-15',
        'Tgl Order': '2026-09-15',
        'Permintaan Batang': 10000,
        'Permintaan Rit': 5,
        'Keterangan': 'Pangkas Produksi',
        'Status': 'Open',
      },
      {
        'Wilayah': 'AW06',
        'Lokasi': '076J',
        'Jenis BB': 'Crown',
        'Kelas BB': 'No. 2',
        'Spek BB': 'Sucker No. 2',
        'Tgl Rawat': '2025-11-20',
        'Tgl Std Forcing': '2026-09-10',
        'Tgl F Prod': '2026-09-25',
        'Tgl F Max': '2026-10-05',
        'Tgl Order': '2026-09-16',
        'Permintaan Batang': 6000,
        'Permintaan Rit': 2,
        'Keterangan': 'Pangkas Samping',
        'Status': 'Open',
      },
    ];

    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Template List Sulam');
    const headers = Object.keys(templateData[0]);
    ws.addRow(headers);
    for (const row of templateData) {
      ws.addRow(headers.map((h) => (row as Record<string, any>)[h]));
    }

    const buf = Buffer.from(await wb.xlsx.writeBuffer());
    return new NextResponse(buf, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': 'attachment; filename="Template_List_Prioritas_Sulam.xlsx"',
      },
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, message: 'Gagal mengunduh template.' }, { status: 500 });
  }
}

