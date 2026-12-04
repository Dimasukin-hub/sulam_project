import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { formatSulamClassLabel } from '@/lib/sulamClassOptions';
import { computeListSulamRows, syncListSulamTable } from '@/lib/listSulamCalculator';
import { isAuthorizedForSulamForm } from '@/lib/sulamFormSync';

export const dynamic = 'force-dynamic';

const WILAYAH_DEFAULT = ['AW01', 'AW02', 'AW03', 'AW04', 'AW05', 'AW06', 'AW07'];

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search')?.trim() || '';
    const wilayah = searchParams.get('wilayah')?.trim() || '';
    const proses = searchParams.get('proses')?.trim() || '';
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
    const limit = Math.max(1, Math.min(500, parseInt(searchParams.get('limit') || '50', 10)));

    // Kalkulasi seluruh baris List Sulam menggunakan helper terpusat (termasuk Sts SAP & pencocokan 2 kriteria)
    const { allCalculatedRows, prosesList } = await computeListSulamRows();

    // 3. Filter data berdasarkan proses jika dipilih (case-insensitive)
    const filteredByProsesRows = proses && proses !== 'ALL'
      ? allCalculatedRows.filter((r) => (r.keteranganProses || '').trim().toLowerCase() === proses.trim().toLowerCase())
      : allCalculatedRows;

    // 4. Kalkulasi Summary Monitor Sulam Per Wilayah (AW01 s/d AW07)
    // Sesuai rumus:
    // 1) Order: Total permintaanRit
    // 2) Drop: Total dropReal
    // 3) Deviasi: Order - Drop
    // 4) Sulam: Total sulamReal
    // 5) %Drop: (Drop / Order) * 100
    // 6) %Sulam: (Sulam / Drop) * 100
    // 7) Total Card: Jumlah masing-masing, untuk %drop dan %sulam dijumlahkan lalu dibagi 7
    let sumTotalOrder = 0;
    let sumTotalDrop = 0;
    let sumTotalSulam = 0;
    let sumPctDrop = 0;
    let sumPctSulam = 0;

    // Helper agregasi Order & orderRealRit (per baris) serta Master Drop & Sulam (1x per lokasi agar tidak double-count)
    const aggregateGroupMetrics = (rows: typeof filteredByProsesRows) => {
      let order = 0;
      let drop = 0;
      let sulam = 0;
      const seenLocs = new Set<string>();
      for (const r of rows) {
        order += r.permintaanRit;
        const ordRealRit = r.orderRealRit || 0;
        drop += ordRealRit;
        const lokKey = r.lokasi.trim().toUpperCase();
        if (!seenLocs.has(lokKey)) {
          seenLocs.add(lokKey);
          drop += Math.max(0, r.dropReal - ordRealRit);
          sulam += r.sulamReal;
        }
      }
      return {
        order: parseFloat(order.toFixed(1)),
        drop: parseFloat(drop.toFixed(1)),
        sulam: parseFloat(sulam.toFixed(1)),
      };
    };

    const wilayahSummary = WILAYAH_DEFAULT.map((wil) => {
      const wilRows = filteredByProsesRows.filter((r) => r.wilayah.toUpperCase() === wil);
      const { order, drop, sulam } = aggregateGroupMetrics(wilRows);
      const deviasi = parseFloat((order - drop).toFixed(1));

      const pctDrop = order > 0 ? parseFloat(((drop / order) * 100).toFixed(1)) : 0;
      const pctSulam = drop > 0 ? parseFloat(((sulam / drop) * 100).toFixed(1)) : 0;

      sumTotalOrder += order;
      sumTotalDrop += drop;
      sumTotalSulam += sulam;
      sumPctDrop += pctDrop;
      sumPctSulam += pctSulam;

      return {
        wilayah: wil,
        order,
        drop,
        deviasi,
        sulam,
        pctDrop,
        pctSulam,
      };
    });

    sumTotalOrder = parseFloat(sumTotalOrder.toFixed(1));
    sumTotalDrop = parseFloat(sumTotalDrop.toFixed(1));
    sumTotalSulam = parseFloat(sumTotalSulam.toFixed(1));
    const totalDeviasi = parseFloat((sumTotalOrder - sumTotalDrop).toFixed(1));
    const avgPctDrop = parseFloat((sumPctDrop / 7).toFixed(1));
    const avgPctSulam = parseFloat((sumPctSulam / 7).toFixed(1));

    const summaryCards = {
      order: sumTotalOrder,
      drop: sumTotalDrop,
      deviasi: totalDeviasi,
      sulam: sumTotalSulam,
      pctDrop: avgPctDrop,
      pctSulam: avgPctSulam,
    };

    // 5. Grafik Batang Proses Sulam berdasarkan Umur Forcing (pengelompokan pakai Math.round agar desimal tetap masuk kategori)
    // Kategori: < 5 Bulan, 5 Bulan, 6 Bulan, 7 Bulan, > 7 Bulan
    const roundAge = (u: number | null) => (u !== null && Number.isFinite(u) ? Math.round(u) : null);
    const umurForcingCategories = [
      { id: '< 5 Bulan', label: '< 5 Bulan', match: (u: number | null) => { const r = roundAge(u); return r !== null && r < 5; } },
      { id: '5 Bulan', label: '5 Bulan', match: (u: number | null) => roundAge(u) === 5 },
      { id: '6 Bulan', label: '6 Bulan', match: (u: number | null) => roundAge(u) === 6 },
      { id: '7 Bulan', label: '7 Bulan', match: (u: number | null) => roundAge(u) === 7 },
      { id: '> 7 Bulan', label: '> 7 Bulan', match: (u: number | null) => { const r = roundAge(u); return r !== null && r > 7; } },
    ];

    const umurForcingChart = umurForcingCategories.map((cat) => {
      const catRows = filteredByProsesRows.filter((r) => cat.match(r.umurForcingNum));
      const { order: catOrder, drop: catDrop, sulam: catSulam } = aggregateGroupMetrics(catRows);

      const pctDrop = catOrder > 0 ? parseFloat(((catDrop / catOrder) * 100).toFixed(1)) : 0;
      const pctSulam = catDrop > 0 ? parseFloat(((catSulam / catDrop) * 100).toFixed(1)) : 0;

      return {
        kategori: cat.label,
        order: catOrder,
        drop: catDrop,
        sulam: catSulam,
        pctDrop,
        pctSulam,
      };
    });

    // 6. Grafik Batang %Drop vs %Sulam (Perbandingan Keseluruhan)
    const overallDropVsSulam = [
      { name: '% Drop', value: avgPctDrop, fill: '#0ea5e9' },
      { name: '% Sulam', value: avgPctSulam, fill: '#10b981' },
    ];

    // 7. Grafik Donat Sebaran Kebutuhan Bibit / Kelas (Proporsi Ritase Order Per Kelas dari List Sulam)
    const bibitMap = new Map<string, number>();
    for (const r of filteredByProsesRows) {
      if (r.permintaanRit > 0) {
        const key = formatSulamClassLabel(r.jenisBibit, r.spekBibit, r.kelasBibit);
        bibitMap.set(key, (bibitMap.get(key) || 0) + r.permintaanRit);
      }
    }
    // Jika tidak ada data order rit, gunakan count per kelas bibit
    if (bibitMap.size === 0) {
      for (const r of filteredByProsesRows) {
        const key = formatSulamClassLabel(r.jenisBibit, r.spekBibit, r.kelasBibit);
        bibitMap.set(key, (bibitMap.get(key) || 0) + 1);
      }
    }

    const DONUT_COLORS = [
      '#10b981', '#3b82f6', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4', '#84cc16',
      '#f97316', '#14b8a6', '#6366f1', '#eab308', '#ef4444', '#a855f7', '#0ea5e9',
    ];
    const sebaranBibitChart = Array.from(bibitMap.entries())
      .map(([name, value], idx) => ({
        name,
        value: parseFloat(value.toFixed(1)),
        color: DONUT_COLORS[idx % DONUT_COLORS.length],
      }))
      .sort((a, b) => b.value - a.value);

    // 8. Filter Tabel List Sulam (Search & Selected Wilayah)
    let filteredListRows = filteredByProsesRows;
    if (search) {
      const s = search.toLowerCase();
      filteredListRows = filteredListRows.filter(
        (r) =>
          r.lokasi.toLowerCase().includes(s) ||
          r.stsSaatIni.toLowerCase().includes(s) ||
          r.jenisBibit.toLowerCase().includes(s) ||
          r.kelasBibit.toLowerCase().includes(s) ||
          r.wilayah.toLowerCase().includes(s) ||
          r.keteranganProses.toLowerCase().includes(s)
      );
    }
    if (wilayah && wilayah !== 'ALL' && wilayah !== 'Semua Wilayah') {
      const wilList = wilayah.split(',').map((w) => w.trim().toUpperCase());
      filteredListRows = filteredListRows.filter((r) => wilList.includes(r.wilayah.toUpperCase()));
    }

    const totalCount = filteredListRows.length;
    const skip = (page - 1) * limit;
    const paginatedRows = filteredListRows.slice(skip, skip + limit);

    return NextResponse.json({
      success: true,
      summaryCards,
      wilayahSummary,
      wilayahChart: wilayahSummary, // Same structure has order, drop, sulam, pctDrop, pctSulam
      umurForcingChart,
      overallDropVsSulam,
      sebaranBibitChart,
      prosesList,
      rows: paginatedRows,
      pagination: {
        page,
        limit,
        total: totalCount,
        totalPages: Math.ceil(totalCount / limit) || 1,
      },
    });
  } catch (error: any) {
    console.error('Error in GET /api/sulam/monitoring:', error);
    return NextResponse.json(
      { success: false, message: 'Gagal memuat monitoring sulam.', error: error.message },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { allowed } = await isAuthorizedForSulamForm(
      request,
      'monitor_sulam',
      ['admin', 'super_admin', 'user_planting', 'user_wilayah', 'kepala_wilayah', 'user'],
      null,
      'create'
    );
    if (!allowed) {
      return NextResponse.json(
        { success: false, message: 'Akses ditolak. Anda tidak memiliki izin mengubah status proses sulam.' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const cleanLokasi = String(body?.lokasi || '').trim().toUpperCase();
    const rawKet = String(body?.keteranganProses || '').trim().toLowerCase();

    if (!cleanLokasi) {
      return NextResponse.json({ success: false, message: 'Lokasi wajib diisi.' }, { status: 400 });
    }
    if (rawKet !== 'proses' && rawKet !== 'selesai') {
      return NextResponse.json(
        { success: false, message: 'Pilihan Keterangan Proses hanya Proses atau Selesai.' },
        { status: 400 }
      );
    }

    const nextStatus = rawKet === 'selesai' ? 'Selesai' : 'Proses';
    const updated = await prisma.masterDataOrderSulam.updateMany({
      where: { lokasi: { equals: cleanLokasi, mode: 'insensitive' } },
      data: { keteranganProses: nextStatus },
    });

    if (updated.count === 0) {
      return NextResponse.json(
        { success: false, message: `Data order untuk lokasi ${cleanLokasi} tidak ditemukan.` },
        { status: 404 }
      );
    }

    await syncListSulamTable();

    return NextResponse.json({
      success: true,
      message: `Status proses lokasi ${cleanLokasi} berhasil diubah menjadi ${nextStatus}.`,
      data: { lokasi: cleanLokasi, keteranganProses: nextStatus },
    });
  } catch (error: any) {
    console.error('Error in PATCH /api/sulam/monitoring:', error);
    return NextResponse.json(
      { success: false, message: 'Gagal mengubah keterangan proses sulam.', error: error.message },
      { status: 500 }
    );
  }
}
