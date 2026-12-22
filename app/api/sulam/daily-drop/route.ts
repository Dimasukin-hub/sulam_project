import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAuthenticatedUser } from '@/lib/auth';
import {
  buildLocationWilayahMap,
  formatWibDateDDMMYYYY,
  normalizeSpekBibitLabel,
  normalizeSulamWilayah,
  parseSulamPeriodParams,
} from '@/lib/sulamClassOptions';

export const dynamic = 'force-dynamic';

const WILAYAH_LIST = ['AW01', 'AW02', 'AW03', 'AW04', 'AW05', 'AW06', 'AW07'];
const DONUT_COLORS = [
  '#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899',
  '#06b6d4', '#84cc16', '#f97316', '#14b8a6', '#6366f1',
];

function getWibCalendarYmd(date: Date): string {
  const wib = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  const yyyy = wib.getUTCFullYear();
  const mm = String(wib.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(wib.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export async function GET(request: NextRequest) {
  const auth = await requireAuthenticatedUser(request);
  if (!auth.user) return auth.response;

  try {
    const { searchParams } = new URL(request.url);
    const mode = (searchParams.get('mode') || 'both').trim().toLowerCase();
    const dateParam = (searchParams.get('date') || '').trim();
    const period = parseSulamPeriodParams(searchParams);

    const now = new Date();
    const todayYmd = getWibCalendarYmd(now);
    const yesterdayDate = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const yesterdayYmd = getWibCalendarYmd(yesterdayDate);

    let targetDates: string[] = [];
    let queryFrom: Date;
    let queryTo: Date;

    if (period) {
      const startMonthPad = String(period.startMonth + 1).padStart(2, '0');
      const endMonthLastDay = new Date(Date.UTC(period.year, period.endMonth + 1, 0)).getUTCDate();
      const endMonthPad = String(period.endMonth + 1).padStart(2, '0');
      const earliest = new Date(`${period.year}-${startMonthPad}-01T00:00:00.000Z`);
      const latest = new Date(`${period.year}-${endMonthPad}-${String(endMonthLastDay).padStart(2, '0')}T23:59:59.999Z`);
      queryFrom = new Date(earliest.getTime() - 24 * 60 * 60 * 1000);
      queryTo = new Date(latest.getTime() + 24 * 60 * 60 * 1000);
    } else {
      if (dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)) {
        targetDates = [dateParam];
      } else if (mode === 'today') {
        targetDates = [todayYmd];
      } else if (mode === 'yesterday') {
        targetDates = [yesterdayYmd];
      } else {
        targetDates = [todayYmd, yesterdayYmd];
      }
      const sortedTargets = [...targetDates].sort();
      const earliest = new Date(`${sortedTargets[0]}T00:00:00.000Z`);
      const latest = new Date(`${sortedTargets[sortedTargets.length - 1]}T23:59:59.999Z`);
      queryFrom = new Date(earliest.getTime() - 24 * 60 * 60 * 1000);
      queryTo = new Date(latest.getTime() + 24 * 60 * 60 * 1000);
    }
    const targetSet = new Set(targetDates);

    const [candidateDrops, statusLocations, orderLocations, formDropLocations] = await Promise.all([
      prisma.masterDataDropBibitSulam.findMany({
        where: {
          tanggal: { gte: queryFrom, lte: queryTo },
        },
        orderBy: [{ tanggal: 'desc' }, { id: 'desc' }],
      }),
      prisma.masterStatusLokasi.findMany({
        select: { lokasi: true, strucPlant: true },
      }),
      prisma.masterDataOrderSulam.findMany({
        select: { lokasi: true, wilayah: true },
        orderBy: [{ tanggalOrder: 'desc' }, { id: 'desc' }],
      }),
      prisma.formDropSulam.findMany({
        select: { lokasi: true, wilayah: true },
        orderBy: [{ id: 'desc' }],
      }),
    ]);

    const wilMap = buildLocationWilayahMap(statusLocations, orderLocations);
    for (const fd of formDropLocations) {
      const k = (fd.lokasi || '').trim().toUpperCase();
      const nw = normalizeSulamWilayah(fd.wilayah);
      if (k && nw && !wilMap.has(k)) {
        wilMap.set(k, nw);
      }
    }

    const matchingDrops = candidateDrops.filter((row) => {
      if (!row.tanggal) return false;
      const ymd = getWibCalendarYmd(new Date(row.tanggal));
      if (period) {
        const y = Number(ymd.slice(0, 4));
        const m = Number(ymd.slice(5, 7)) - 1;
        return y === period.year && m >= period.startMonth && m <= period.endMonth;
      }
      return targetSet.has(ymd);
    });

    // 1. Donut Summary per Spek Bibit Drop (Rit & Btg)
    const spekAggMap = new Map<string, { rit: number; btg: number }>();
    let totalRit = 0;
    let totalBtg = 0;

    // 2. Wilayah Bar Data (AW01 - AW07)
    const wilAggMap = new Map<string, { rit: number; btg: number }>();
    for (const w of WILAYAH_LIST) {
      wilAggMap.set(w, { rit: 0, btg: 0 });
    }

    const transactions = matchingDrops.map((row) => {
      const lokUpper = (row.lokasi || '').trim().toUpperCase();
      const wil = wilMap.get(lokUpper) || '-';
      const normSpek = normalizeSpekBibitLabel(row.bibitOrdered);
      const spekLabel = normSpek !== '-' ? normSpek : row.bibitOrdered?.trim() || 'Belum Ditentukan';
      const ritVal = Number(row.jumlahRit || 0);
      const btgVal = Number(row.hasilBtg || 0);

      totalRit += ritVal;
      totalBtg += btgVal;

      const prevSpek = spekAggMap.get(spekLabel) || { rit: 0, btg: 0 };
      prevSpek.rit += ritVal;
      prevSpek.btg += btgVal;
      spekAggMap.set(spekLabel, prevSpek);

      if (wilAggMap.has(wil)) {
        const wEntry = wilAggMap.get(wil)!;
        wEntry.rit += ritVal;
        wEntry.btg += btgVal;
      }

      return {
        id: row.id,
        tanggal: formatWibDateDDMMYYYY(row.tanggal),
        lokasi: lokUpper || row.lokasi,
        wilayah: wil,
        bibitOrdered: spekLabel,
        jenisUnit: row.jenisUnit || '-',
        jumlahRit: Number(ritVal.toFixed(2)),
        hasilBtg: Math.round(btgVal),
        namaPenginput: row.namaPenginput?.trim() || '-',
      };
    });

    const cleanTotalRit = Number(totalRit.toFixed(2));
    const chartData = Array.from(spekAggMap.entries())
      .filter(([, agg]) => agg.rit > 0 || agg.btg > 0)
      .sort((a, b) => b[1].rit - a[1].rit)
      .map(([name, agg], idx) => ({
        name,
        rit: Number(agg.rit.toFixed(2)),
        btg: Math.round(agg.btg),
        pct: cleanTotalRit > 0 ? Number(((agg.rit / cleanTotalRit) * 100).toFixed(1)) : 0,
        color: DONUT_COLORS[idx % DONUT_COLORS.length],
      }));

    const wilayahBarData = WILAYAH_LIST.map((w) => {
      const agg = wilAggMap.get(w)!;
      return {
        wilayah: w,
        dropRit: Number(agg.rit.toFixed(2)),
        dropBtg: Math.round(agg.btg),
      };
    });

    return NextResponse.json({
      success: true,
      data: {
        meta: {
          todayYmd,
          yesterdayYmd,
          activeDates: targetDates,
        },
        donutSummary: {
          totalRit: cleanTotalRit,
          totalBtg: Math.round(totalBtg),
          chartData,
        },
        wilayahBarData,
        transactions,
      },
    });
  } catch (error: any) {
    console.error('Error in GET /api/sulam/daily-drop:', error);
    return NextResponse.json(
      { success: false, message: 'Gagal memuat data drop sulam harian.' },
      { status: 500 }
    );
  }
}

