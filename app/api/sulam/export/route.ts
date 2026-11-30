import { NextRequest, NextResponse } from 'next/server';
import * as XLSX from 'xlsx';
import { computeListSulamRows } from '@/lib/listSulamCalculator';

export const dynamic = 'force-dynamic';

export async function GET(_request: NextRequest) {
  try {
    const { allCalculatedRows } = await computeListSulamRows();

    const exportRows = allCalculatedRows.map((row, idx) => ({
      'No.': idx + 1,
      'Wilayah': row.wilayah,
      'Lokasi': row.lokasi,
      'Sts Saat Ini': row.stsSaatIni,
      'Jenis Bibit': row.jenisBibit,
      'Kelas Bibit': row.kelasBibit,
      'Tanggal Rawat': row.tglRawat,
      'Tanggal STD Forcing': row.tglStdForcing,
      'Tanggal F Prod': row.tglFProd,
      'Tanggal F Max': row.tglFMax,
      'Tanggal Order': row.tglOrder,
      'Umur Forcing (Bulan)': row.umurForcingNum !== null ? row.umurForcingNum : '',
      'Permintaan Jumlah': row.permintaanJumlah,
      'Permintaan Rit': row.permintaanRit,
      'Permintaan Real Rit': row.permintaanRealRit,
      'Drop Real': row.dropReal,
      'Drop Total': row.dropTotal,
      'Drop Dev': row.dropDev,
      'Drop %Drop': row.dropPct !== null ? `${row.dropPct}%` : '',
      'Sulam Real': row.sulamReal,
      'Sulam Manual': row.sulamManual,
      'Sulam Saldo': row.sulamSaldo,
      'Sulam %Sulam': row.sulamPct !== '-' ? `${row.sulamPct}%` : '-',
      'Sulam Last Sulam': row.sulamLastDate,
      'Spek Bibit': row.spekBibit,
      'Keterangan Proses': row.keteranganProses,
      'Keterangan Mati': row.keteranganMati,
      'Keterangan Ritase': row.keteranganRitase,
    }));

    const ws = XLSX.utils.json_to_sheet(exportRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'List Sulam');

    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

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
