import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAuthenticatedUser } from '@/lib/auth';
import {
  formatSulamClassLabel,
  isDateInSulamPeriod,
  normalizeSulamWilayah,
  parseSulamPeriodParams,
} from '@/lib/sulamClassOptions';
import {
  buildUmurForcingChartData,
  computeListSulamRows,
  filterAndSortListSulamRows,
  normalizeSulamProsesKey,
} from '@/lib/listSulamCalculator';
import { syncAllSulamData } from '@/lib/sulamMasterSync';
import { isAuthorizedForSulamForm } from '@/lib/sulamFormSync';
import { loadSulamPrioritySettings } from '@/lib/sulamPriorityConfigServer';

export const dynamic = 'force-dynamic';

const WILAYAH_DEFAULT = ['AW01', 'AW02', 'AW03', 'AW04', 'AW05', 'AW06', 'AW07'];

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
    const search = searchParams.get('search')?.trim() || '';
    const locationsParam = searchParams.get('locations')?.trim() || '';
    const wilayah = searchParams.get('wilayah')?.trim() || '';
    const proses = searchParams.get('proses')?.trim() || '';
    const spekBibit = searchParams.get('spekBibit')?.trim() || '';
    const alasanSulam = searchParams.get('alasanSulam')?.trim() || '';
    const prioritas = searchParams.get('prioritas')?.trim() || '';
    const umurMin = parseOptionalInt(searchParams.get('umurMin'));
    const umurMax = parseOptionalInt(searchParams.get('umurMax'));
    const period = parseSulamPeriodParams(searchParams);
    const sortBy = searchParams.get('sortBy')?.trim() || '';
    const sortOrder: 'asc' | 'desc' = searchParams.get('sortOrder') === 'desc' ? 'desc' : 'asc';
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
    const limit = Math.max(1, Math.min(500, parseInt(searchParams.get('limit') || '50', 10)));

    const listSulamSelect = {
      orderId: true,
      spekBibit: true,
      keteranganProses: true,
      dropDev: true,
      umurForcing: true,
      dropPct: true,
      sulamPct: true,
      tglOrder: true,
    } as const;

    // Kalkulasi baris tabel Monitoring & sinkronisasi ListSulam DB per baris Order
    const [{ allCalculatedRows, prosesList }, initialDbListRows, masterSpekRows, prioritySettings] = await Promise.all([
      computeListSulamRows(),
      prisma.listSulam.findMany({
        select: listSulamSelect,
      }),
      prisma.masterSpekBibitSulam.findMany({
        orderBy: { id: 'asc' },
        select: { spekBBSulamBtg: true, cd: true },
      }),
      loadSulamPrioritySettings(),
    ]);

    let dbListRows = initialDbListRows;
    const expectedOrderRowCount = allCalculatedRows.filter((r) => r.orderId !== null).length;
    const actualOrderRowCount = dbListRows.filter((r) => r.orderId !== null).length;
    const dbUmurByOrderId = new Map<number, number | null>();
    for (const dbRow of dbListRows) {
      if (dbRow.orderId !== null) dbUmurByOrderId.set(dbRow.orderId, dbRow.umurForcing ?? null);
    }
    const hasUmurDrift = allCalculatedRows.some(
      (calcRow) =>
        calcRow.orderId !== null &&
        (dbUmurByOrderId.get(calcRow.orderId) ?? null) !== (calcRow.umurForcingNum ?? null)
    );
    const needsListSync =
      dbListRows.length !== allCalculatedRows.length ||
      actualOrderRowCount !== expectedOrderRowCount ||
      hasUmurDrift;
    if (needsListSync) {
      await syncAllSulamData();
      dbListRows = await prisma.listSulam.findMany({
        select: listSulamSelect,
      });
    }

    const prosesFilterKey = proses && proses !== 'ALL' ? proses.trim().toLowerCase() : '';

    // Summary Cards, Wilayah Summary & 4 Charts mengikuti filter Proses + Periode Tahun/Bulan
    const filteredSummaryRows = allCalculatedRows.filter((r) => {
      if (prosesFilterKey && normalizeSulamProsesKey(r.keteranganProses) !== prosesFilterKey) {
        return false;
      }
      if (period && !isDateInSulamPeriod(r.tglOrderDate, period)) {
        return false;
      }
      return true;
    });

    // 4. Kalkulasi Summary Monitor Sulam Per Wilayah (AW01 s/d AW07) langsung dari tabel database ListSulam
    // 1) Order: Total permintaanRit
    // 2) Drop: Total dropReal
    // 3) Deviasi: Order - Drop
    // 4) Sulam: Total sulamReal
    // 5) %Drop: (Drop / Order) * 100
    // 6) %Sulam: (Sulam / Drop) * 100
    // 7) Total Card: Jumlah masing-masing, untuk %drop dan %sulam dijumlahkan lalu dibagi 7
    let sumPctDrop = 0;
    let sumPctSulam = 0;
    let sumBibitPerTk = 0;

    const sumListSulamMetrics = (rows: typeof filteredSummaryRows) => {
      let order = 0;
      let drop = 0;
      let sulam = 0;
      let hasilBtg = 0;
      let tenagaKerja = 0;
      for (const r of rows) {
        order += r.permintaanRit || 0;
        drop += r.dropReal || 0;
        sulam += r.sulamReal || 0;
        hasilBtg += r.totalHasilBtg || 0;
        tenagaKerja += r.totalTenagaKerja || 0;
      }
      return {
        order: parseFloat(order.toFixed(2)),
        drop: parseFloat(drop.toFixed(2)),
        sulam: parseFloat(sulam.toFixed(2)),
        hasilBtg,
        tenagaKerja,
      };
    };

    const wilayahSummary = WILAYAH_DEFAULT.map((wil) => {
      const wilRows = filteredSummaryRows.filter((r) => normalizeSulamWilayah(r.wilayah) === wil);
      const { order, drop, sulam, hasilBtg, tenagaKerja } = sumListSulamMetrics(wilRows);
      const deviasi = parseFloat((order - drop).toFixed(1));

      const pctDrop = order > 0 ? parseFloat(((drop / order) * 100).toFixed(1)) : 0;
      const pctSulam = drop > 0 ? parseFloat(((sulam / drop) * 100).toFixed(1)) : 0;
      const bibitPerTk = tenagaKerja > 0 ? parseFloat((hasilBtg / tenagaKerja).toFixed(1)) : 0;

      sumPctDrop += pctDrop;
      sumPctSulam += pctSulam;
      sumBibitPerTk += bibitPerTk;

      return {
        wilayah: wil,
        order,
        drop,
        deviasi,
        sulam,
        pctDrop,
        pctSulam,
        bibitPerTk,
      };
    });

    const unmappedWilayahRows = filteredSummaryRows.filter((r) => {
      const normWil = normalizeSulamWilayah(r.wilayah);
      return !WILAYAH_DEFAULT.includes(normWil);
    });
    const unmappedMetrics = sumListSulamMetrics(unmappedWilayahRows);
    if (unmappedMetrics.order > 0 || unmappedMetrics.drop > 0 || unmappedMetrics.sulam > 0) {
      const pctDrop =
        unmappedMetrics.order > 0
          ? parseFloat(((unmappedMetrics.drop / unmappedMetrics.order) * 100).toFixed(1))
          : 0;
      const pctSulam =
        unmappedMetrics.drop > 0
          ? parseFloat(((unmappedMetrics.sulam / unmappedMetrics.drop) * 100).toFixed(1))
          : 0;
      const bibitPerTk =
        unmappedMetrics.tenagaKerja > 0
          ? parseFloat((unmappedMetrics.hasilBtg / unmappedMetrics.tenagaKerja).toFixed(1))
          : 0;
      wilayahSummary.push({
        wilayah: 'Lainnya',
        order: unmappedMetrics.order,
        drop: unmappedMetrics.drop,
        deviasi: parseFloat((unmappedMetrics.order - unmappedMetrics.drop).toFixed(1)),
        sulam: unmappedMetrics.sulam,
        pctDrop,
        pctSulam,
        bibitPerTk,
      });
    }

    const overallTotals = sumListSulamMetrics(filteredSummaryRows);
    const totalDeviasi = parseFloat((overallTotals.order - overallTotals.drop).toFixed(1));
    const avgPctDrop = parseFloat((sumPctDrop / WILAYAH_DEFAULT.length).toFixed(1));
    const avgPctSulam = parseFloat((sumPctSulam / WILAYAH_DEFAULT.length).toFixed(1));
    const avgBibitPerTk = parseFloat((sumBibitPerTk / WILAYAH_DEFAULT.length).toFixed(1));

    const summaryCards = {
      order: overallTotals.order,
      drop: overallTotals.drop,
      deviasi: totalDeviasi,
      sulam: overallTotals.sulam,
      pctDrop: avgPctDrop,
      pctSulam: avgPctSulam,
      bibitPerTk: avgBibitPerTk,
    };

    // 5. Grafik Batang & Garis Distribusi/Umur Tanaman langsung dari tabel database ListSulam
    // Kategori umurForcing -12 s/d 0; %Drop = rata-rata dropPct (termasuk 0), %Sulam = rata-rata sulamPct ('-' bila kosong/error)
    const umurForcingChart = buildUmurForcingChartData(dbListRows, prosesFilterKey, period);

    // 6. Grafik Batang %Drop vs %Sulam (Perbandingan Keseluruhan)
    const overallDropVsSulam = [
      {
        name: '% Drop',
        value: avgPctDrop,
        fill: '#0ea5e9',
        order: overallTotals.order,
        drop: overallTotals.drop,
        sulam: overallTotals.sulam,
      },
      {
        name: '% Sulam',
        value: avgPctSulam,
        fill: '#10b981',
        order: overallTotals.order,
        drop: overallTotals.drop,
        sulam: overallTotals.sulam,
      },
    ];

    // 7. Grafik Donat Sebaran Kebutuhan Bibit / Kelas (Proporsi Sisa Kebutuhan / Deviasi Per Kelas dari ListSulam)
    const bibitMap = new Map<string, number>();
    for (const r of filteredSummaryRows) {
      const sisa = Number(r.dropDev || 0);
      if (sisa > 0) {
        const key = formatSulamClassLabel(r.jenisBibit, r.spekBibit, r.kelasBibit);
        bibitMap.set(key, (bibitMap.get(key) || 0) + sisa);
      }
    }

    const DONUT_COLORS = [
      '#10b981', '#3b82f6', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4', '#84cc16',
      '#f97316', '#14b8a6', '#6366f1', '#eab308', '#ef4444', '#a855f7', '#0ea5e9',
    ];
    const sebaranTotal = Array.from(bibitMap.values()).reduce((sum, val) => sum + val, 0);
    const sebaranBibitChart = Array.from(bibitMap.entries())
      .map(([name, value], idx) => ({
        name,
        value: parseFloat(value.toFixed(2)),
        pct: sebaranTotal > 0 ? parseFloat(((value / sebaranTotal) * 100).toFixed(1)) : 0,
        color: DONUT_COLORS[idx % DONUT_COLORS.length],
      }))
      .sort((a, b) => b.value - a.value);

    // 8. Grafik Distribusi Kebutuhan Bibit Sulam (MasterSpekBibitSulam x ListSulam.dropDev sesuai filter Status Proses)
    const distribusiKebutuhanBibitChart = masterSpekRows.map((spek) => {
      const jenisBibit = (spek.spekBBSulamBtg || '').trim();
      let jmlRit = 0;
      for (const row of dbListRows) {
        if ((row.spekBibit || '').trim() !== jenisBibit) continue;
        if (prosesFilterKey && normalizeSulamProsesKey(row.keteranganProses) !== prosesFilterKey) {
          continue;
        }
        jmlRit += Number(row.dropDev || 0);
      }

      let btg: number | null = null;
      try {
        if (typeof spek.cd === 'number' && Number.isFinite(spek.cd)) {
          if (jmlRit > 0) {
            const rawBtg = spek.cd * jmlRit;
            btg = Number.isFinite(rawBtg) ? parseFloat(rawBtg.toFixed(6)) : null;
          } else {
            btg = 0;
          }
        }
      } catch {
        btg = null;
      }

      return {
        jenisBibit: spek.spekBBSulamBtg,
        jmlRit: parseFloat(jmlRit.toFixed(6)),
        cd: spek.cd,
        btg,
      };
    });

    // 8. Filter Tabel List Sulam (Multi-Search Lokasi + Text Search + Wilayah + Sort via shared helper)
    const availableLocations = Array.from(
      new Set(allCalculatedRows.map((r) => String(r.lokasi || '').trim()).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b, 'id', { numeric: true }));

    const filteredListRows = filterAndSortListSulamRows(allCalculatedRows, {
      proses,
      wilayah,
      search,
      locations: locationsParam,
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
      distribusiKebutuhanBibitChart,
      prosesList,
      availableLocations,
      priorityConfig: prioritySettings,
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
  const auth = await requireAuthenticatedUser(request);
  if (!auth.user) return auth.response;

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

    await syncAllSulamData();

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
