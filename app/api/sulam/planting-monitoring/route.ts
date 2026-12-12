import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { normalizeSulamWilayah } from '@/lib/sulamClassOptions';
import { computeListSulamRows, normalizeSulamProsesKey } from '@/lib/listSulamCalculator';
import { syncAllSulamData } from '@/lib/sulamMasterSync';

export const dynamic = 'force-dynamic';

const WILAYAH_GROUPS = [
  { kode: 'W01', wilayah: 'AW01' },
  { kode: 'W02', wilayah: 'AW02' },
  { kode: 'W03', wilayah: 'AW03' },
  { kode: 'W04', wilayah: 'AW04' },
  { kode: 'W05', wilayah: 'AW05' },
  { kode: 'W06', wilayah: 'AW06' },
  { kode: 'W07', wilayah: 'AW07' },
] as const;

const DONUT_COLORS = [
  '#10b981', '#3b82f6', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4', '#84cc16',
  '#f97316', '#14b8a6', '#6366f1', '#eab308', '#ef4444', '#a855f7', '#0ea5e9',
];

export type PlantingRegion = 'Timur' | 'Barat';

/**
 * Determine Timur (<= 65) or Barat (> 65) from the first 3 numeric characters of `lokasi`.
 * Returns null if `lokasi` is empty, shorter than 3 chars, or its first 3 chars are not numeric.
 */
export function classifyTimurBarat(lokasi?: string | null): PlantingRegion | null {
  const clean = String(lokasi || '').trim();
  if (clean.length < 3) return null;
  const prefix = clean.slice(0, 3);
  if (!/^\d{3}$/.test(prefix)) return null;
  const num = Number(prefix);
  if (!Number.isFinite(num)) return null;
  return num > 65 ? 'Barat' : 'Timur';
}

function formatDateDDMMYYYY(dt?: Date | string | null): string {
  if (!dt) return '-';
  const dObj = typeof dt === 'string' ? new Date(dt) : dt;
  if (isNaN(dObj.getTime())) return '-';
  const day = String(dObj.getUTCDate()).padStart(2, '0');
  const month = String(dObj.getUTCMonth() + 1).padStart(2, '0');
  const year = dObj.getUTCFullYear();
  return `${day}-${month}-${year}`;
}

function findMatchingSpekCd(
  spekBibit: string | null | undefined,
  spekCdMap: Map<string, number>
): number | null {
  const key = String(spekBibit || '').trim().toLowerCase();
  if (!key || key === '-') return null;
  const cd = spekCdMap.get(key);
  if (typeof cd !== 'number' || !Number.isFinite(cd) || cd <= 0) return null;
  return cd;
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const prosesParam = searchParams.get('proses')?.trim();
    const proses = prosesParam || 'Proses';
    const prosesFilterKey = proses && proses !== 'ALL' ? proses.trim().toLowerCase() : '';

    const [{ allCalculatedRows, prosesList }, initialDbRows, masterSpekRows] = await Promise.all([
      computeListSulamRows(),
      prisma.listSulam.findMany({
        orderBy: [{ wilayah: 'asc' }, { lokasi: 'asc' }, { id: 'asc' }],
      }),
      prisma.masterSpekBibitSulam.findMany({
        orderBy: { id: 'asc' },
        select: { spekBBSulamBtg: true, cd: true },
      }),
    ]);

    let dbRows = initialDbRows;
    const expectedOrderRowCount = allCalculatedRows.filter((r) => r.orderId !== null).length;
    const actualOrderRowCount = dbRows.filter((r) => r.orderId !== null).length;
    if (dbRows.length !== allCalculatedRows.length || actualOrderRowCount !== expectedOrderRowCount) {
      await syncAllSulamData();
      dbRows = await prisma.listSulam.findMany({
        orderBy: [{ wilayah: 'asc' }, { lokasi: 'asc' }, { id: 'asc' }],
      });
    }

    // Lookup totalHasilBtg per orderId (or lokasi + spek fallback) for Opsi B realSulamBtg
    const hasilBtgByOrderId = new Map<number, number>();
    const hasilBtgByLocSpek = new Map<string, number>();
    for (const calc of allCalculatedRows) {
      if (calc.orderId !== null) {
        hasilBtgByOrderId.set(calc.orderId, calc.totalHasilBtg || 0);
      } else {
        const key = `${calc.lokasi.trim().toUpperCase()}||${String(calc.spekBibit || '').trim().toLowerCase()}`;
        hasilBtgByLocSpek.set(key, (hasilBtgByLocSpek.get(key) || 0) + (calc.totalHasilBtg || 0));
      }
    }

    // Map MasterSpekBibitSulam.spekBBSulamBtg -> cd
    const spekCdMap = new Map<string, number>();
    for (const sp of masterSpekRows) {
      const k = String(sp.spekBBSulamBtg || '').trim().toLowerCase();
      if (k && typeof sp.cd === 'number' && Number.isFinite(sp.cd) && sp.cd > 0 && !spekCdMap.has(k)) {
        spekCdMap.set(k, sp.cd);
      }
    }

    const filteredRows = dbRows.filter((row) => {
      if (prosesFilterKey && normalizeSulamProsesKey(row.keteranganProses) !== prosesFilterKey) {
        return false;
      }
      return true;
    });

    const buildProgress = (region: PlantingRegion) => {
      let sulamRit = 0;
      let dropRit = 0;
      let orderRit = 0;
      for (const row of filteredRows) {
        if (classifyTimurBarat(row.lokasi) !== region) continue;
        sulamRit += Number(row.sulamReal || 0);
        dropRit += Number(row.dropReal || 0);
        orderRit += Number(row.permintaanRit || 0);
      }
      const cleanSulam = Number(sulamRit.toFixed(2));
      const cleanDrop = Number(dropRit.toFixed(2));
      const cleanOrder = Number(orderRit.toFixed(2));
      const pctDrop = cleanOrder > 0 ? Number(((cleanDrop / cleanOrder) * 100).toFixed(1)) : 0;
      const pctSulam = cleanDrop > 0 ? Number(((cleanSulam / cleanDrop) * 100).toFixed(1)) : 0;
      const pctOrder = cleanOrder > 0 ? 100 : 0;
      return {
        sulamRit: cleanSulam,
        dropRit: cleanDrop,
        orderRit: cleanOrder,
        pctSulam,
        pctDrop,
        pctOrder,
      };
    };

    const buildDonut = (region: PlantingRegion) => {
      const map = new Map<string, number>();
      for (const row of filteredRows) {
        if (classifyTimurBarat(row.lokasi) !== region) continue;
        const sisaRit = Number(row.dropDev || 0);
        if (sisaRit <= 0) continue;
        const rawSpek = String(row.spekBibit || '').trim();
        const label = rawSpek && rawSpek !== '-' ? rawSpek : String(row.kelasBibit || '').trim() || 'Belum Ditentukan';
        map.set(label, (map.get(label) || 0) + sisaRit);
      }
      const totalRit = Array.from(map.values()).reduce((sum, v) => sum + v, 0);
      const items = Array.from(map.entries())
        .map(([name, val], idx) => ({
          name,
          rit: Number(val.toFixed(2)),
          pct: totalRit > 0 ? Number(((val / totalRit) * 100).toFixed(1)) : 0,
          color: DONUT_COLORS[idx % DONUT_COLORS.length],
        }))
        .sort((a, b) => b.rit - a.rit);
      return {
        totalRit: Number(totalRit.toFixed(2)),
        items,
      };
    };

    const buildOrderList = (region: PlantingRegion) => {
      return filteredRows
        .filter((row) => classifyTimurBarat(row.lokasi) === region)
        .filter((row) => row.orderId !== null || Number(row.permintaanRit || 0) > 0)
        .map((row) => {
          const jmlOrder = Number((Number(row.permintaanRit || 0)).toFixed(2));
          const dropDev = Number(row.dropDev || 0);
          const cd = findMatchingSpekCd(row.spekBibit, spekCdMap);
          let realBtg: number | null = null;
          try {
            if (cd !== null && Number.isFinite(dropDev)) {
              realBtg = Number((cd * dropDev).toFixed(1));
            }
          } catch {
            realBtg = null;
          }
          const pct =
            realBtg !== null && jmlOrder > 0
              ? Number(((realBtg / jmlOrder) * 100).toFixed(1))
              : null;

          return {
            id: row.id,
            lokasi: row.lokasi,
            wilayah: normalizeSulamWilayah(row.wilayah) || '-',
            tglOrder: formatDateDDMMYYYY(row.tglOrder),
            jenisBB:
              (row.spekBibit && row.spekBibit.trim() !== '-' ? row.spekBibit.trim() : '') ||
              row.kelasBibit?.trim() ||
              '-',
            jmlOrder,
            real: realBtg,
            pct,
          };
        })
        .sort((a, b) => a.lokasi.localeCompare(b.lokasi, 'id', { numeric: true }));
    };

    const listLokasiSulam = WILAYAH_GROUPS.map(({ kode, wilayah }) => {
      const rows = filteredRows
        .filter((row) => normalizeSulamWilayah(row.wilayah) === wilayah)
        .map((row) => {
          const dropReal = Number(row.dropReal ?? 0);
          const cd = findMatchingSpekCd(row.spekBibit, spekCdMap);

          let jmlBtg: number | null = null;
          try {
            if (!Number.isFinite(dropReal)) {
              jmlBtg = null;
            } else if (dropReal <= 0) {
              jmlBtg = 0;
            } else if (cd !== null) {
              const product = cd * dropReal;
              jmlBtg = Number.isFinite(product) ? Number(product.toFixed(1)) : null;
            } else {
              jmlBtg = null;
            }
          } catch {
            jmlBtg = null;
          }

          const explicitHasilBtg =
            row.orderId !== null
              ? hasilBtgByOrderId.get(row.orderId) ?? 0
              : hasilBtgByLocSpek.get(
                  `${row.lokasi.trim().toUpperCase()}||${String(row.spekBibit || '').trim().toLowerCase()}`
                ) ?? 0;

          let realSulamBtg: number | null = null;
          if (explicitHasilBtg > 0) {
            realSulamBtg = Number(explicitHasilBtg.toFixed(1));
          } else if (Number(row.sulamReal || 0) <= 0) {
            realSulamBtg = 0;
          } else if (cd !== null) {
            realSulamBtg = Number((cd * Number(row.sulamReal || 0)).toFixed(1));
          }

          let sisaSaldoBtg: number | null = null;
          if (jmlBtg !== null && realSulamBtg !== null) {
            sisaSaldoBtg = Number((jmlBtg - realSulamBtg).toFixed(1));
          } else if (cd !== null && Number.isFinite(Number(row.sulamSaldo))) {
            sisaSaldoBtg = Number((cd * Number(row.sulamSaldo)).toFixed(1));
          }

          return {
            id: row.id,
            lokasi: row.lokasi,
            drop: Number(dropReal.toFixed(2)),
            jmlBtg,
            realSulamBtg,
            sisaSaldoBtg,
          };
        })
        .sort((a, b) => a.lokasi.localeCompare(b.lokasi, 'id', { numeric: true }));

      return {
        kode,
        wilayah,
        rows,
      };
    });

    return NextResponse.json({
      success: true,
      prosesList,
      progressDropSulam: {
        timur: buildProgress('Timur'),
        barat: buildProgress('Barat'),
      },
      distribusiKebutuhanBibit: {
        timur: buildDonut('Timur'),
        barat: buildDonut('Barat'),
      },
      listOrderBibitSulam: {
        timur: buildOrderList('Timur'),
        barat: buildOrderList('Barat'),
      },
      listLokasiSulam,
    });
  } catch (error: any) {
    console.error('Error in GET /api/sulam/planting-monitoring:', error);
    return NextResponse.json(
      { success: false, message: 'Gagal memuat data Planting Monitoring.' },
      { status: 500 }
    );
  }
}

