import { prisma } from '@/lib/prisma';
import {
  computeMonthsFromTodayWib,
  isDateInSulamPeriod,
  normalizeSpekBibitLabel,
  normalizeSulamWilayah,
  resolveJenisSpekPair,
  resolveMaxForcingDate,
  SulamPeriodRange,
} from '@/lib/sulamClassOptions';
import { compareUtcCalendarDates } from '@/lib/sulamUploadHelper';
import {
  compareSulamPriorityRows,
  computeSulamRowPrioritas,
  getDefaultSulamPrioritySettings,
  SulamPrioritas,
  SulamPrioritySettings,
} from '@/lib/sulamPriorityConfig';

export interface ListSulamDropDateDetail {
  date: string;
  rit: number;
}

export interface ListSulamRealDateDetail {
  date: string;
  rit: number;
  btg: number;
}

export interface ListSulamTransactionDetail {
  id: number;
  date: string;
  dateIso: string;
  keterangan: 'Order' | 'Drop' | 'Sulam';
  ritase: number;
  jenisRit: string;
  btg: number;
  jenisBibit: string;
}

export interface ListSulamCalculatedRow {
  orderId: number | null;
  prioritas?: SulamPrioritas;
  wilayah: string;
  lokasi: string;
  stsSaatIni: string;
  jenisBibit: string;
  kelasBibit: string;
  tglRawat: string;
  umurRawat?: number | null;
  tglFMax: string;
  tglOrder: string;
  tglOrderDate: Date | null;
  umurForcing: string;
  umurForcingNum: number | null;
  hasOrder: boolean;
  permintaanJumlah: number;
  permintaanRit: number;
  dropReal: number;
  dropDev: number;
  dropPct: number | null;
  sulamReal: number;
  sulamSaldo: number;
  sulamPct: number | string;
  sulamPctNum: number;
  sulamLastDate: string;
  totalHasilBtg: number;
  totalTenagaKerja: number;
  tk: number | null;
  jumlahBibitPerTk: number | null;
  spekBibit: string;
  namaPenginput?: string;
  keteranganProses: string;
  keteranganMati: string;
  keteranganRitase: string;
  dropDates?: string[];
  realDates?: string[];
  dropDetails?: ListSulamDropDateDetail[];
  realDetails?: ListSulamRealDateDetail[];
  transactionTimeline?: ListSulamTransactionDetail[];
}

function formatToDDMMYYYY(dt: Date | string | null | undefined, emptyVal = '-'): string {
  if (!dt || dt === '-') return emptyVal;
  const dObj = typeof dt === 'string' ? new Date(dt) : dt;
  if (isNaN(dObj.getTime())) return String(dt);
  const day = String(dObj.getUTCDate()).padStart(2, '0');
  const month = String(dObj.getUTCMonth() + 1).padStart(2, '0');
  const year = dObj.getUTCFullYear();
  return `${day}-${month}-${year}`;
}

function extractChronologicalDates(
  records: Array<{ id: number; tanggal?: Date | null }>
): string[] {
  return [...records]
    .filter((r) => Boolean(r?.tanggal))
    .sort((a, b) => {
      const ta = a.tanggal ? a.tanggal.getTime() : 0;
      const tb = b.tanggal ? b.tanggal.getTime() : 0;
      return ta !== tb ? ta - tb : a.id - b.id;
    })
    .map((r) => formatToDDMMYYYY(r.tanggal))
    .filter((s) => s !== '-');
}

function extractDropDateDetails(
  records: Array<{ id: number; tanggal?: Date | null; jumlahRit?: number | null }>
): ListSulamDropDateDetail[] {
  const byDate = new Map<string, number>();
  const sorted = [...records]
    .filter((r) => Boolean(r?.tanggal))
    .sort((a, b) => {
      const ta = a.tanggal ? a.tanggal.getTime() : 0;
      const tb = b.tanggal ? b.tanggal.getTime() : 0;
      return ta !== tb ? ta - tb : a.id - b.id;
    });
  for (const r of sorted) {
    const key = formatToDDMMYYYY(r.tanggal);
    if (!key || key === '-') continue;
    byDate.set(key, (byDate.get(key) || 0) + (r.jumlahRit || 0));
  }
  return Array.from(byDate.entries()).map(([date, rit]) => ({
    date,
    rit: Number(rit.toFixed(2)),
  }));
}

function extractRealDateDetails(
  records: Array<{ id: number; tanggal?: Date | null; ritPlanted?: number | null; hasilBtg?: number | null }>
): ListSulamRealDateDetail[] {
  const byDate = new Map<string, { rit: number; btg: number }>();
  const sorted = [...records]
    .filter((r) => Boolean(r?.tanggal))
    .sort((a, b) => {
      const ta = a.tanggal ? a.tanggal.getTime() : 0;
      const tb = b.tanggal ? b.tanggal.getTime() : 0;
      return ta !== tb ? ta - tb : a.id - b.id;
    });
  for (const r of sorted) {
    const key = formatToDDMMYYYY(r.tanggal);
    if (!key || key === '-') continue;
    const prev = byDate.get(key) || { rit: 0, btg: 0 };
    prev.rit += r.ritPlanted || 0;
    prev.btg += r.hasilBtg || 0;
    byDate.set(key, prev);
  }
  return Array.from(byDate.entries()).map(([date, val]) => ({
    date,
    rit: Number(val.rit.toFixed(2)),
    btg: Math.round(val.btg),
  }));
}

function normalizeDropJenisRit(val?: string | null): string {
  const raw = (val || '').trim().toUpperCase();
  if (!raw || raw === '-') return '-';
  if (raw === 'FUSO' || raw === 'FS') return 'FS';
  if (raw === 'CD + FUSO' || raw === 'CD + FS') return 'CD + FS';
  return raw;
}

function cleanOptionalText(val: string | null | undefined): string | null {
  const trimmed = (val || '').trim();
  return trimmed && trimmed !== '-' ? trimmed : null;
}

export interface ListSulamSummaryResult {
  allCalculatedRows: ListSulamCalculatedRow[];
  prosesList: string[];
}

interface ListSulamDbSyncRow {
  orderId: number | null;
  wilayah: string | null;
  lokasi: string;
  stsSaatIni: string | null;
  jenisBibit: string | null;
  kelasBibit: string | null;
  tglRawat: Date | null;
  tglFMax: Date | null;
  tglOrder: Date | null;
  umurForcing: number | null;
  permintaanJumlah: number;
  permintaanRit: number;
  dropReal: number;
  dropDev: number;
  dropPct: number;
  sulamReal: number;
  sulamSaldo: number;
  sulamPct: number | null;
  sulamLastDate: Date | null;
  tk: number | null;
  jumlahBibitPerTk: number | null;
  spekBibit: string | null;
  keteranganProses: string | null;
  keteranganMati: string | null;
  keteranganRitase: string | null;
}

function isValidDropSpekText(val?: string | null): boolean {
  const cleaned = (val || '').trim();
  if (!cleaned || cleaned === '-' || cleaned === '0') return false;
  if (/^\d+(\.\d+)?$/.test(cleaned)) return false;
  return true;
}

/**
 * Compute all ListSulam columns using MasterStatusLokasi (Sts Saat Ini = statusLengkap, Wil = strucPlant)
 * and isolated per-order Drop / Real allocation.
 */
async function computeListSulamInternal(): Promise<{
  allCalculatedRows: ListSulamCalculatedRow[];
  prosesList: string[];
  dbSyncRows: ListSulamDbSyncRow[];
}> {
  const [masterLocations, allOrders, allDrops, allReals, formDrops, allSpek] = await Promise.all([
    prisma.masterStatusLokasi.findMany({
      orderBy: [{ strucPlant: 'asc' }, { lokasi: 'asc' }],
    }),
    prisma.masterDataOrderSulam.findMany({
      orderBy: [{ tanggalOrder: 'desc' }, { id: 'desc' }],
    }),
    prisma.masterDataDropBibitSulam.findMany({
      orderBy: [{ tanggal: 'desc' }, { id: 'desc' }],
    }),
    prisma.masterDataRealSulam.findMany({
      orderBy: [{ tanggal: 'desc' }, { id: 'desc' }],
    }),
    prisma.formDropSulam.findMany({
      select: { lokasi: true, wilayah: true },
      orderBy: [{ id: 'desc' }],
    }),
    prisma.masterSpekBibitSulam.findMany({
      select: { spekBBSulamBtg: true, cd: true },
    }),
  ]);

  const spekCdMap = new Map<string, number>();
  for (const sp of allSpek) {
    spekCdMap.set(sp.spekBBSulamBtg.trim().toLowerCase(), sp.cd || 2000);
  }
  const resolveSpekCd = (spekName?: string | null): number => {
    if (!spekName) return 2000;
    const norm = normalizeSpekBibitLabel(spekName).toLowerCase();
    return spekCdMap.get(spekName.trim().toLowerCase()) || spekCdMap.get(norm) || 2000;
  };

  const buildTransactionTimeline = (
    ord: (typeof allOrders)[number] | null,
    drops: typeof allDrops,
    reals: typeof allReals,
    fallbackSpek: string
  ): ListSulamTransactionDetail[] => {
    const fallbackLabel = fallbackSpek && fallbackSpek.trim() && fallbackSpek.trim() !== '-' ? fallbackSpek.trim() : '-';
    const items: ListSulamTransactionDetail[] = [];

    if (ord) {
      const ordSpekLabel = ord.spekBibit && ord.spekBibit.trim() && ord.spekBibit.trim() !== '-'
        ? normalizeSpekBibitLabel(ord.spekBibit)
        : fallbackLabel;
      const ordRit = Number((ord.rit || 0).toFixed(2));
      const ordBtg =
        ord.jumlah && ord.jumlah > 0
          ? Math.round(ord.jumlah)
          : ordRit > 0
          ? Math.round(ordRit * resolveSpekCd(ordSpekLabel))
          : 0;
      items.push({
        id: ord.id,
        date: formatToDDMMYYYY(ord.tanggalOrder),
        dateIso: ord.tanggalOrder ? ord.tanggalOrder.toISOString().slice(0, 10) : '',
        keterangan: 'Order',
        ritase: ordRit,
        jenisRit: 'CD',
        btg: ordBtg,
        jenisBibit: ordSpekLabel,
      });
    }

    for (const drp of drops) {
      const spekText = isValidDropSpekText(drp.bibitOrdered)
        ? normalizeSpekBibitLabel(drp.bibitOrdered)
        : fallbackLabel;
      const drpRit = Number((drp.jumlahRit || 0).toFixed(2));
      const drpBtg =
        drp.hasilBtg && drp.hasilBtg > 0
          ? Math.round(drp.hasilBtg)
          : drpRit > 0
          ? Math.round(drpRit * (drp.stdRit || resolveSpekCd(spekText)))
          : 0;
      items.push({
        id: drp.id,
        date: formatToDDMMYYYY(drp.tanggal),
        dateIso: drp.tanggal ? drp.tanggal.toISOString().slice(0, 10) : '',
        keterangan: 'Drop',
        ritase: drpRit,
        jenisRit: normalizeDropJenisRit(drp.jenisUnit),
        btg: drpBtg,
        jenisBibit: spekText,
      });
    }

    for (const rel of reals) {
      const spekText = isValidDropSpekText(rel.bibitOrdered)
        ? normalizeSpekBibitLabel(rel.bibitOrdered)
        : fallbackLabel;
      const relRit = Number((rel.ritPlanted || 0).toFixed(2));
      const relBtg =
        rel.hasilBtg && rel.hasilBtg > 0
          ? Math.round(rel.hasilBtg)
          : relRit > 0
          ? Math.round(relRit * (rel.stdRit || resolveSpekCd(spekText)))
          : 0;
      items.push({
        id: rel.id,
        date: formatToDDMMYYYY(rel.tanggal),
        dateIso: rel.tanggal ? rel.tanggal.toISOString().slice(0, 10) : '',
        keterangan: 'Sulam',
        ritase: relRit,
        jenisRit: 'CD',
        btg: relBtg,
        jenisBibit: spekText,
      });
    }

    const typeRank: Record<ListSulamTransactionDetail['keterangan'], number> = {
      Order: 0,
      Drop: 1,
      Sulam: 2,
    };

    items.sort((a, b) => {
      if (a.dateIso !== b.dateIso) {
        if (!a.dateIso) return 1;
        if (!b.dateIso) return -1;
        return b.dateIso.localeCompare(a.dateIso);
      }
      if (typeRank[a.keterangan] !== typeRank[b.keterangan]) {
        return typeRank[a.keterangan] - typeRank[b.keterangan];
      }
      return b.id - a.id;
    });

    return items;
  };

  // Map MasterStatusLokasi by Lokasi (statically ordered)
  const masterByLocationMap = new Map<string, (typeof masterLocations)[number]>();
  const orderedLocationKeys: string[] = [];
  const seenLocationKeys = new Set<string>();

  for (const mLoc of masterLocations) {
    const lok = mLoc.lokasi.trim().toUpperCase();
    if (!lok) continue;
    if (!seenLocationKeys.has(lok)) {
      seenLocationKeys.add(lok);
      orderedLocationKeys.push(lok);
    }
    if (!masterByLocationMap.has(lok)) {
      masterByLocationMap.set(lok, mLoc);
    }
  }

  // Group ALL Orders per Lokasi (keep each order row separate, newest first) & distinct Keterangan Proses
  const ordersByLokMap = new Map<string, any[]>();
  const prosesMap = new Map<string, string>();
  prosesMap.set('proses', 'Proses');
  prosesMap.set('selesai', 'Selesai');
  for (const ord of allOrders) {
    const lok = ord.lokasi.trim().toUpperCase();
    if (!lok) continue;
    if (!ordersByLokMap.has(lok)) {
      ordersByLokMap.set(lok, []);
    }
    ordersByLokMap.get(lok)!.push(ord);
    if (ord.keteranganProses && ord.keteranganProses.trim()) {
      const raw = ord.keteranganProses.trim();
      const lower = raw.toLowerCase();
      if (lower !== 'pangkas produksi' && !prosesMap.has(lower)) {
        const canonical = raw.charAt(0).toUpperCase() + raw.slice(1);
        prosesMap.set(lower, canonical);
      }
    }
  }

  // Map Drop per Lokasi (disimpan per baris statusDrop === 'V' agar multi-order tidak tercampur)
  const dropsByLokMap = new Map<string, typeof allDrops>();
  for (const drp of allDrops) {
    const lok = drp.lokasi.trim().toUpperCase();
    if (!lok || drp.statusDrop !== 'V') continue;
    if (!dropsByLokMap.has(lok)) {
      dropsByLokMap.set(lok, []);
    }
    dropsByLokMap.get(lok)!.push(drp);
  }

  // Map Real Sulam per Lokasi (disimpan per baris agar alokasi multi-order seperti 050B2B/001A tidak saling menggandakan)
  const realsByLokMap = new Map<string, typeof allReals>();
  for (const rel of allReals) {
    const lok = rel.lokasi.trim().toUpperCase();
    if (!lok) continue;
    if (!realsByLokMap.has(lok)) {
      realsByLokMap.set(lok, []);
    }
    realsByLokMap.get(lok)!.push(rel);
  }

  // Lokasi yang diinput lewat Form Drop Sulam (ikut dibuatkan baris ListSulam meski ordernya belum ada)
  const formDropLocations = new Set<string>();
  const formDropWilayahMap = new Map<string, string>();
  for (const fd of formDrops) {
    const lok = fd.lokasi.trim().toUpperCase();
    if (!lok) continue;
    formDropLocations.add(lok);
    if (fd.wilayah && fd.wilayah.trim() && !formDropWilayahMap.has(lok)) {
      formDropWilayahMap.set(lok, fd.wilayah.trim().toUpperCase());
    }
  }

  // Sertakan lokasi yang memiliki order di MasterDataOrderSulam PLUS lokasi inputan Form Drop Sulam
  // (tanpa menyeret lokasi upload Excel Drop/Real lama yang tidak terorder).
  const activeSulamKeys = new Set<string>(ordersByLokMap.keys());
  for (const lok of formDropLocations) {
    if (dropsByLokMap.has(lok)) {
      activeSulamKeys.add(lok);
    }
  }
  const filteredMasterLocationKeys = orderedLocationKeys.filter((lok) => activeSulamKeys.has(lok));
  const extraLocations: string[] = [];
  for (const lok of activeSulamKeys) {
    if (!seenLocationKeys.has(lok)) {
      seenLocationKeys.add(lok);
      extraLocations.push(lok);
    }
  }
  extraLocations.sort();
  const allLocationKeys = [...filteredMasterLocationKeys, ...extraLocations];

  // Helper bersama: memasangkan Drop atau Realisasi ke baris Order spesifik untuk lokasi dengan multi-order (mis. 001A, 050B2B)
  const partitionRecordsByOrder = <
    T extends { id: number; orderId?: number | null; bibitOrdered?: string | null; tanggal?: Date | null }
  >(
    lokOrders: Array<(typeof allOrders)[number] | null>,
    records: T[],
    fallbackJenis = ''
  ): T[][] => {
    const buckets: T[][] = lokOrders.map(() => []);
    if (lokOrders.length <= 1 || records.length === 0) {
      if (buckets.length > 0) buckets[0] = [...records];
      return buckets;
    }

    const orderIdToIdx = new Map<number, number>();
    lokOrders.forEach((ord, idx) => {
      if (ord?.id) orderIdToIdx.set(ord.id, idx);
    });

    const spekCursor = new Map<string, number>();
    const orderSpekIndices = new Map<string, number[]>();
    // Sort chronological candidate order lists oldest -> newest
    const ascOrderIndices = lokOrders
      .map((ord, idx) => ({
        id: ord?.id ?? idx,
        time: ord?.tanggalOrder ? ord.tanggalOrder.getTime() : 0,
        idx,
      }))
      .sort((a, b) => (a.time !== b.time ? a.time - b.time : a.id - b.id))
      .map((x) => x.idx);

    for (const idx of ascOrderIndices) {
      const pair = resolveJenisSpekPair(lokOrders[idx]?.spekBibit, fallbackJenis);
      if (pair.pairKey) {
        if (!orderSpekIndices.has(pair.pairKey)) orderSpekIndices.set(pair.pairKey, []);
        orderSpekIndices.get(pair.pairKey)!.push(idx);
      }
    }

    const ascRecords = [...records].sort((a, b) => {
      const ta = a.tanggal ? a.tanggal.getTime() : 0;
      const tb = b.tanggal ? b.tanggal.getTime() : 0;
      return ta !== tb ? ta - tb : a.id - b.id;
    });

    const distinctMatchedSpeks = new Set<string>();
    for (const rec of ascRecords) {
      const key = resolveJenisSpekPair(rec.bibitOrdered, fallbackJenis).pairKey;
      if (key && orderSpekIndices.has(key)) distinctMatchedSpeks.add(key);
    }

    const hasExplicitOrderIds = ascRecords.some((r) => Boolean(r.orderId && orderIdToIdx.has(r.orderId)));

    if (!hasExplicitOrderIds && distinctMatchedSpeks.size <= 1 && orderSpekIndices.size <= 1) {
      // Semua order memiliki spek sama/kosong & tanpa orderId eksplisit: cocokkan kronologis tanggal record >= tanggalOrder
      let fallbackCursor = 0;
      for (const rec of ascRecords) {
        if (rec.tanggal) {
          let chosen = ascOrderIndices[0];
          for (const idx of ascOrderIndices) {
            const ordDate = lokOrders[idx]?.tanggalOrder;
            if (!ordDate || compareUtcCalendarDates(rec.tanggal, ordDate) >= 0) {
              chosen = idx;
            }
          }
          buckets[chosen].push(rec);
        } else {
          const targetIdx = fallbackCursor < ascOrderIndices.length ? ascOrderIndices[fallbackCursor] : 0;
          fallbackCursor++;
          buckets[targetIdx].push(rec);
        }
      }
      return buckets;
    }

    for (const rec of ascRecords) {
      if (rec.orderId && orderIdToIdx.has(rec.orderId)) {
        buckets[orderIdToIdx.get(rec.orderId)!].push(rec);
        continue;
      }

      const key = resolveJenisSpekPair(rec.bibitOrdered, fallbackJenis).pairKey;
      const candidates = key ? orderSpekIndices.get(key) : undefined;

      if (candidates && candidates.length > 0) {
        if (rec.tanggal) {
          const dateEligible = candidates.filter((idx) => {
            const ordDate = lokOrders[idx]?.tanggalOrder;
            return !ordDate || compareUtcCalendarDates(rec.tanggal!, ordDate) >= 0;
          });
          if (dateEligible.length > 0) {
            buckets[dateEligible[dateEligible.length - 1]].push(rec);
            continue;
          }
        }
        const cur = spekCursor.get(key) || 0;
        const targetIdx = candidates[cur % candidates.length];
        spekCursor.set(key, cur + 1);
        buckets[targetIdx].push(rec);
      } else {
        // Fallback ke order yang tanggalOrder-nya paling mendekati <= tanggal transaksi
        let chosen = ascOrderIndices[0];
        if (rec.tanggal) {
          for (const idx of ascOrderIndices) {
            const ordDate = lokOrders[idx]?.tanggalOrder;
            if (!ordDate || compareUtcCalendarDates(rec.tanggal, ordDate) >= 0) {
              chosen = idx;
            }
          }
        }
        buckets[chosen].push(rec);
      }
    }

    return buckets;
  };

  const summarizeDropBucket = (bucket: typeof allDrops): number => {
    let total = 0;
    for (const drp of bucket) {
      total += drp.jumlahRit || 0;
    }
    return Number(total.toFixed(2));
  };

  const parseRealTkCount = (tenagaKerja?: number | null, keterangan?: string | null): number | null => {
    if (typeof tenagaKerja === 'number' && Number.isFinite(tenagaKerja) && tenagaKerja >= 0) {
      return Math.round(tenagaKerja);
    }
    if (typeof keterangan === 'string' && keterangan.trim()) {
      const match = keterangan.match(/TK\s*:\s*(\d+)/i);
      if (match) {
        const parsed = parseInt(match[1], 10);
        if (Number.isFinite(parsed) && parsed >= 0) return parsed;
      }
    }
    return null;
  };

  const summarizeRealBucket = (bucket: typeof allReals) => {
    let bucketPlanted = 0;
    let bucketHasilBtg = 0;
    let bucketTenagaKerja = 0;
    let lastDate: Date | null = null;
    for (const rel of bucket) {
      bucketPlanted += rel.ritPlanted || 0;
      bucketHasilBtg += rel.hasilBtg || 0;
      const tk = parseRealTkCount((rel as any).tenagaKerja, rel.keterangan);
      if (tk !== null && tk > 0) {
        bucketTenagaKerja += tk;
      }
      if (rel.tanggal && (!lastDate || rel.tanggal > lastDate)) {
        lastDate = rel.tanggal;
      }
    }
    const jumlahBibitPerTk =
      bucketTenagaKerja > 0 ? Number((bucketHasilBtg / bucketTenagaKerja).toFixed(1)) : null;
    return {
      sulamReal: Number(bucketPlanted.toFixed(2)),
      totalHasilBtg: Math.round(bucketHasilBtg),
      totalTenagaKerja: Math.round(bucketTenagaKerja),
      jumlahBibitPerTk,
      lastDate,
    };
  };

  const dbSyncRows: ListSulamDbSyncRow[] = [];
  const allCalculatedRows: ListSulamCalculatedRow[] = [];

  for (const cleanLok of allLocationKeys) {
    const matchedMaster = masterByLocationMap.get(cleanLok) || null;
    const lokOrders = ordersByLokMap.get(cleanLok) || [];
    const displayLokasi = matchedMaster?.lokasi || lokOrders[0]?.lokasi || cleanLok;
    const stsSaatIni = matchedMaster?.statusLengkap?.trim() || '';

    const lokDrops = dropsByLokMap.get(cleanLok) || [];
    const lokReals = realsByLokMap.get(cleanLok) || [];

    // #1 Wilayah (MasterStatusLokasi.strucPlant -> fallback MasterDataOrderSulam.wilayah -> FormDropSulam.wilayah)
    const fallbackOrderWil =
      lokOrders.find((o) => o.wilayah && o.wilayah.trim())?.wilayah?.trim().toUpperCase() ||
      formDropWilayahMap.get(cleanLok) ||
      '';
    const wil = normalizeSulamWilayah(matchedMaster?.strucPlant?.trim() || fallbackOrderWil || '');
    const jenisBibit = matchedMaster?.jenis?.trim() || '';
    const kelasBibit = matchedMaster?.kelas?.trim() || '';
    const tglRawatStr = matchedMaster?.tglRawat ? formatToDDMMYYYY(matchedMaster.tglRawat, '') : '';

    // Tanggal F Max: MAX(forcingStd, forcingProd2026)
    const tglFMaxDate = resolveMaxForcingDate(matchedMaster?.forcingStd, matchedMaster?.forcingProd2026);
    const tglFMaxStr = tglFMaxDate ? formatToDDMMYYYY(tglFMaxDate, '') : '';

    // #11 Umur Forcing: Today - MAX(forcingStd, forcingProd2026) (fallback ke umurFProd bila tanggal forcing kosong)
    // #6 Umur Rawat: Today - tglRawat (fallback ke umurRawat tersimpan bila tglRawat kosong)
    const umurRawatNum: number | null =
      computeMonthsFromTodayWib(matchedMaster?.tglRawat) ??
      (typeof matchedMaster?.umurRawat === 'number' && Number.isFinite(matchedMaster.umurRawat)
        ? Math.round(matchedMaster.umurRawat)
        : null);
    const umurForcingNum: number | null =
      computeMonthsFromTodayWib(tglFMaxDate) ??
      (typeof matchedMaster?.umurFProd === 'number' && Number.isFinite(matchedMaster.umurFProd)
        ? matchedMaster.umurFProd
        : null);
    const umurForcingStr = umurForcingNum !== null ? String(Math.round(umurForcingNum)) : '';

    // Pisahkan Drop milik Order yang ada vs Drop kelas bibit berbeda (membedakan jenis CR vs SC maupun spek)
    const orderByLokIdMap = new Map<number, (typeof lokOrders)[number]>();
    const orderPairSet = new Set<string>();
    for (const ord of lokOrders) {
      orderByLokIdMap.set(ord.id, ord);
      const ordPair = resolveJenisSpekPair(ord.spekBibit, jenisBibit);
      if (ordPair.pairKey) orderPairSet.add(ordPair.pairKey);
    }

    const orderMatchedDrops: typeof allDrops = [];
    const unmatchedSpecDrops: typeof allDrops = [];
    for (const drp of lokDrops) {
      const validSpek = isValidDropSpekText(drp.bibitOrdered);
      const drpPair = validSpek ? resolveJenisSpekPair(drp.bibitOrdered, jenisBibit) : null;

      if (drp.orderId && orderByLokIdMap.has(drp.orderId)) {
        const linkedOrd = orderByLokIdMap.get(drp.orderId)!;
        const linkedPair = resolveJenisSpekPair(linkedOrd.spekBibit, jenisBibit);
        if (!drpPair || !drpPair.pairKey || !linkedPair.pairKey || drpPair.pairKey === linkedPair.pairKey) {
          orderMatchedDrops.push(drp);
          continue;
        }
      }

      if (lokOrders.length === 0) {
        unmatchedSpecDrops.push(drp);
      } else if (drpPair && drpPair.pairKey && !orderPairSet.has(drpPair.pairKey)) {
        unmatchedSpecDrops.push(drp);
      } else {
        orderMatchedDrops.push(drp);
      }
    }

    // Kelompokkan unmatchedSpecDrops per pasangan (jenis, spek) agar masing-masing tampil sebagai baris ListSulam
    const extraDropGroupMap = new Map<
      string,
      { pairKey: string; jenisLabel: string; spekLabel: string; drops: typeof allDrops; reals: typeof allReals }
    >();
    for (const drp of unmatchedSpecDrops) {
      const validSpek = isValidDropSpekText(drp.bibitOrdered);
      const drpPair = validSpek ? resolveJenisSpekPair(drp.bibitOrdered, jenisBibit) : null;
      const groupKey = drpPair?.pairKey || '__none__';
      const displayJenis = drpPair?.jenis || jenisBibit;
      const displaySpek =
        drpPair && drpPair.spek !== '-'
          ? drpPair.spek
          : validSpek
            ? drp.bibitOrdered!.trim()
            : '-';

      if (!extraDropGroupMap.has(groupKey)) {
        extraDropGroupMap.set(groupKey, {
          pairKey: groupKey,
          jenisLabel: displayJenis,
          spekLabel: displaySpek,
          drops: [],
          reals: [],
        });
      }
      extraDropGroupMap.get(groupKey)!.drops.push(drp);
    }

    // Alokasikan Real Sulam yang (jenis, spek)-nya cocok ke extraDropGroups bila tidak terikat ke orderId di lokOrders
    const orderMatchedReals: typeof allReals = [];
    for (const rel of lokReals) {
      if (rel.orderId && orderByLokIdMap.has(rel.orderId)) {
        orderMatchedReals.push(rel);
        continue;
      }
      const relPairKey = isValidDropSpekText(rel.bibitOrdered)
        ? resolveJenisSpekPair(rel.bibitOrdered, jenisBibit).pairKey
        : '';
      if (relPairKey && extraDropGroupMap.has(relPairKey) && !orderPairSet.has(relPairKey)) {
        extraDropGroupMap.get(relPairKey)!.reals.push(rel);
      } else if (lokOrders.length === 0 && extraDropGroupMap.size > 0) {
        const firstGrp = extraDropGroupMap.values().next().value;
        firstGrp?.reals.push(rel);
      } else {
        orderMatchedReals.push(rel);
      }
    }

    // Partisi Drop & Real per baris Order agar order baru di lokasi lama (mis. 001A) tidak bercampur
    const dropBuckets = partitionRecordsByOrder(lokOrders, orderMatchedDrops, jenisBibit);
    const realBuckets = partitionRecordsByOrder(lokOrders, orderMatchedReals, jenisBibit);

    for (let ordIdx = 0; ordIdx < lokOrders.length; ordIdx++) {
      const ord = lokOrders[ordIdx];
      const ordDrops = dropBuckets[ordIdx] || [];
      const ordReals = realBuckets[ordIdx] || [];
      const drpBucketRit = summarizeDropBucket(ordDrops);
      const {
        sulamReal,
        totalHasilBtg,
        totalTenagaKerja,
        jumlahBibitPerTk,
        lastDate: rowLastDate,
      } = summarizeRealBucket(ordReals);
      const dropDates = extractChronologicalDates(ordDrops);
      const realDates = extractChronologicalDates(ordReals);
      const dropDetails = extractDropDateDetails(ordDrops);
      const realDetails = extractRealDateDetails(ordReals);
      const sulamLastDateStr = formatToDDMMYYYY(rowLastDate);
      const tglOrderStr = formatToDDMMYYYY(ord?.tanggalOrder);
      const permintaanJumlah = ord?.jumlah ?? 0;
      const permintaanRit = ord?.rit ?? 0;
      const dropReal = Number(drpBucketRit.toFixed(2));
      const dropDev = Number((permintaanRit - dropReal).toFixed(2));
      let dropPct: number | null = null;
      if (permintaanRit > 0) {
        const pct = (dropReal / permintaanRit) * 100;
        if (Number.isFinite(pct)) {
          dropPct = Number(pct.toFixed(1));
        }
      }

      const sulamSaldo = Number((dropReal - sulamReal).toFixed(2));
      let sulamPct: number | string = '-';
      let sulamPctNum = 0;
      if (dropReal > 0) {
        sulamPctNum = Number(((sulamReal / dropReal) * 100).toFixed(1));
        sulamPct = sulamPctNum;
      }

      const rowWil = normalizeSulamWilayah(
        matchedMaster?.strucPlant?.trim() || ord?.wilayah?.trim() || fallbackOrderWil || ''
      );
      const rawKp = ord?.keteranganProses?.trim();
      const canonicalKp = rawKp ? prosesMap.get(rawKp.toLowerCase()) || rawKp : '-';

      const ordPair = resolveJenisSpekPair(ord?.spekBibit, jenisBibit);
      const ordJenisBibit = ordPair.jenis || jenisBibit;
      const ordSpekDisplay = ordPair.spek !== '-' ? ordPair.spek : (ord?.spekBibit || '-');
      const tkValue = totalTenagaKerja > 0 ? totalTenagaKerja : null;
      const transactionTimeline = buildTransactionTimeline(ord, ordDrops, ordReals, ordSpekDisplay);

      allCalculatedRows.push({
        orderId: ord?.id ?? null,
        wilayah: rowWil,
        lokasi: displayLokasi,
        stsSaatIni,
        jenisBibit: ordJenisBibit,
        kelasBibit,
        tglRawat: tglRawatStr,
        umurRawat: umurRawatNum,
        tglFMax: tglFMaxStr,
        tglOrder: tglOrderStr,
        tglOrderDate: ord?.tanggalOrder ?? null,
        umurForcing: umurForcingStr,
        umurForcingNum,
        hasOrder: Boolean(ord),
        permintaanJumlah,
        permintaanRit,
        dropReal,
        dropDev,
        dropPct,
        sulamReal,
        sulamSaldo,
        sulamPct,
        sulamPctNum,
        sulamLastDate: sulamLastDateStr,
        totalHasilBtg,
        totalTenagaKerja,
        tk: tkValue,
        jumlahBibitPerTk,
        spekBibit: ordSpekDisplay,
        namaPenginput: ord?.namaPenginput ? String(ord.namaPenginput).trim() : '-',
        keteranganProses: canonicalKp,
        keteranganMati: ord?.keteranganMati || '-',
        keteranganRitase: ord?.keteranganRitase || '-',
        dropDates,
        realDates,
        dropDetails,
        realDetails,
        transactionTimeline,
      });

      // Simpan 1 baris per baris Order di tabel database ListSulam
      dbSyncRows.push({
        orderId: ord?.id ?? null,
        wilayah: cleanOptionalText(rowWil || wil),
        lokasi: cleanLok,
        stsSaatIni: cleanOptionalText(stsSaatIni),
        jenisBibit: cleanOptionalText(ordJenisBibit),
        kelasBibit: cleanOptionalText(kelasBibit),
        tglRawat: matchedMaster?.tglRawat ?? null,
        tglFMax: tglFMaxDate,
        tglOrder: ord?.tanggalOrder ?? null,
        umurForcing: umurForcingNum,
        permintaanJumlah,
        permintaanRit,
        dropReal,
        dropDev,
        dropPct: dropPct ?? 0,
        sulamReal,
        sulamSaldo,
        sulamPct: sulamPct === '-' ? null : sulamPctNum,
        sulamLastDate: rowLastDate,
        tk: tkValue,
        jumlahBibitPerTk,
        spekBibit: cleanOptionalText(ordSpekDisplay),
        keteranganProses: cleanOptionalText(canonicalKp),
        keteranganMati: cleanOptionalText(ord?.keteranganMati),
        keteranganRitase: cleanOptionalText(ord?.keteranganRitase),
      });
    }

    // Emit baris tambahan di ListSulam untuk transaksi Drop (Form Drop) dengan kelas bibit berbeda / belum ada Order-nya
    for (const grp of extraDropGroupMap.values()) {
      const dropReal = summarizeDropBucket(grp.drops);
      const {
        sulamReal,
        totalHasilBtg,
        totalTenagaKerja,
        jumlahBibitPerTk,
        lastDate: rowLastDate,
      } = summarizeRealBucket(grp.reals);
      const sulamLastDateStr = formatToDDMMYYYY(rowLastDate);
      const dropDev = Number((0 - dropReal).toFixed(2));
      const sulamSaldo = Number((dropReal - sulamReal).toFixed(2));
      let sulamPct: number | string = '-';
      let sulamPctNum = 0;
      if (dropReal > 0) {
        sulamPctNum = Number(((sulamReal / dropReal) * 100).toFixed(1));
        sulamPct = sulamPctNum;
      }

      const grpTkValue = totalTenagaKerja > 0 ? totalTenagaKerja : null;
      const grpTimeline = buildTransactionTimeline(null, grp.drops, grp.reals, grp.spekLabel);

      allCalculatedRows.push({
        orderId: null,
        wilayah: wil,
        lokasi: displayLokasi,
        stsSaatIni,
        jenisBibit: grp.jenisLabel,
        kelasBibit,
        tglRawat: tglRawatStr,
        umurRawat: umurRawatNum,
        tglFMax: tglFMaxStr,
        tglOrder: '-',
        tglOrderDate: null,
        umurForcing: umurForcingStr,
        umurForcingNum,
        hasOrder: false,
        permintaanJumlah: 0,
        permintaanRit: 0,
        dropReal,
        dropDev,
        dropPct: null,
        sulamReal,
        sulamSaldo,
        sulamPct,
        sulamPctNum,
        sulamLastDate: sulamLastDateStr,
        totalHasilBtg,
        totalTenagaKerja,
        tk: grpTkValue,
        jumlahBibitPerTk,
        spekBibit: grp.spekLabel,
        namaPenginput:
          grp.drops.find((d) => d.namaPenginput && d.namaPenginput.trim())?.namaPenginput?.trim() ||
          grp.reals.find((r) => r.namaPenginput && r.namaPenginput.trim())?.namaPenginput?.trim() ||
          '-',
        keteranganProses: '-',
        keteranganMati: '-',
        keteranganRitase: '-',
        dropDates: extractChronologicalDates(grp.drops),
        realDates: extractChronologicalDates(grp.reals),
        dropDetails: extractDropDateDetails(grp.drops),
        realDetails: extractRealDateDetails(grp.reals),
        transactionTimeline: grpTimeline,
      });

      dbSyncRows.push({
        orderId: null,
        wilayah: cleanOptionalText(wil),
        lokasi: cleanLok,
        stsSaatIni: cleanOptionalText(stsSaatIni),
        jenisBibit: cleanOptionalText(grp.jenisLabel),
        kelasBibit: cleanOptionalText(kelasBibit),
        tglRawat: matchedMaster?.tglRawat ?? null,
        tglFMax: tglFMaxDate,
        tglOrder: null,
        umurForcing: umurForcingNum,
        permintaanJumlah: 0,
        permintaanRit: 0,
        dropReal,
        dropDev,
        dropPct: 0,
        sulamReal,
        sulamSaldo,
        sulamPct: sulamPct === '-' ? null : sulamPctNum,
        sulamLastDate: rowLastDate,
        tk: grpTkValue,
        jumlahBibitPerTk,
        spekBibit: cleanOptionalText(grp.spekLabel),
        keteranganProses: null,
        keteranganMati: null,
        keteranganRitase: null,
      });
    }
  }

  return {
    allCalculatedRows,
    prosesList: Array.from(prosesMap.values()).sort(),
    dbSyncRows,
  };
}

export async function computeListSulamRows(): Promise<ListSulamSummaryResult> {
  const { allCalculatedRows, prosesList } = await computeListSulamInternal();
  return { allCalculatedRows, prosesList };
}

/**
 * Rebuild the physical ListSulam table from computeListSulamInternal() without modifying MasterStatusLokasi.
 */
export async function syncListSulamTable(): Promise<{ syncedCount: number }> {
  const { dbSyncRows } = await computeListSulamInternal();

  await prisma.$transaction(
    async (tx) => {
      await tx.listSulam.deleteMany({});
      for (let i = 0; i < dbSyncRows.length; i += 200) {
        await tx.listSulam.createMany({
          data: dbSyncRows.slice(i, i + 200),
          skipDuplicates: true,
        });
      }
    },
    { timeout: 20000 }
  );

  return { syncedCount: dbSyncRows.length };
}

export interface ListSulamFilterSortParams {
  proses?: string;
  wilayah?: string;
  search?: string;
  locations?: string;
  period?: SulamPeriodRange | null;
  umurMin?: number | null;
  umurMax?: number | null;
  spekBibit?: string;
  alasanSulam?: string;
  prioritas?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  prioritySettings?: SulamPrioritySettings | null;
}

export function normalizeSulamProsesKey(val?: string | null): string {
  const t = (val || '').trim();
  return t && t !== '-' ? t.toLowerCase() : '-';
}

function parseDateSortKey(val: string | null | undefined): string {
  const s = (val || '').trim();
  if (!s || s === '-') return '';
  if (/^\d{2}-\d{2}-\d{4}$/.test(s)) {
    const [d, m, y] = s.split('-');
    return `${y}${m}${d}`;
  }
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
    return s.slice(0, 10).replace(/-/g, '');
  }
  const dt = new Date(s);
  return isNaN(dt.getTime()) ? '' : dt.toISOString().slice(0, 10).replace(/-/g, '');
}

function compareEmptyLast(aEmpty: boolean, bEmpty: boolean): number | null {
  if (aEmpty && bEmpty) return 0;
  if (aEmpty) return 1;
  if (bEmpty) return -1;
  return null;
}

function compareStrings(aVal: string | null | undefined, bVal: string | null | undefined, order: 'asc' | 'desc'): number {
  const aStr = (aVal || '').trim();
  const bStr = (bVal || '').trim();
  const emptyCmp = compareEmptyLast(!aStr || aStr === '-', !bStr || bStr === '-');
  if (emptyCmp !== null) return emptyCmp;
  const cmp = aStr.localeCompare(bStr, 'id', { numeric: true, sensitivity: 'base' });
  return order === 'asc' ? cmp : -cmp;
}

function compareNumbers(aVal: number | null | undefined, bVal: number | null | undefined, order: 'asc' | 'desc'): number {
  const aValid = aVal !== null && aVal !== undefined && Number.isFinite(aVal);
  const bValid = bVal !== null && bVal !== undefined && Number.isFinite(bVal);
  const emptyCmp = compareEmptyLast(!aValid, !bValid);
  if (emptyCmp !== null) return emptyCmp;
  const diff = (aVal as number) - (bVal as number);
  return order === 'asc' ? diff : -diff;
}

function compareDates(aVal: string | null | undefined, bVal: string | null | undefined, order: 'asc' | 'desc'): number {
  const aKey = parseDateSortKey(aVal);
  const bKey = parseDateSortKey(bVal);
  const emptyCmp = compareEmptyLast(!aKey, !bKey);
  if (emptyCmp !== null) return emptyCmp;
  const cmp = aKey.localeCompare(bKey);
  return order === 'asc' ? cmp : -cmp;
}

/**
 * Filter and sort ListSulamCalculatedRow rows consistently for both Monitoring and Excel Export.
 */
export function filterAndSortListSulamRows(
  rows: ListSulamCalculatedRow[],
  params: ListSulamFilterSortParams
): ListSulamCalculatedRow[] {
  const proses = params.proses?.trim() || '';
  const prosesFilterKey = proses && proses !== 'ALL' ? proses.toLowerCase() : '';
  let result = prosesFilterKey
    ? rows.filter((r) => normalizeSulamProsesKey(r.keteranganProses) === prosesFilterKey)
    : rows;

  if (params.period) {
    result = result.filter((r) => isDateInSulamPeriod(r.tglOrderDate, params.period!));
  }

  const uMin = params.umurMin;
  const uMax = params.umurMax;
  const isUmurActive =
    typeof uMin === 'number' &&
    typeof uMax === 'number' &&
    Number.isFinite(uMin) &&
    Number.isFinite(uMax) &&
    !(uMin <= -17 && uMax >= 0);
  if (isUmurActive) {
    const low = Math.min(uMin!, uMax!);
    const high = Math.max(uMin!, uMax!);
    result = result.filter((r) => {
      if (r.umurForcingNum === null || !Number.isFinite(r.umurForcingNum)) return false;
      const roundedAge = Math.round(r.umurForcingNum);
      return roundedAge >= low && roundedAge <= high;
    });
  }

  const spekParam = params.spekBibit?.trim() || '';
  if (spekParam && spekParam !== 'ALL') {
    const targetSpek = normalizeSpekBibitLabel(spekParam).toLowerCase();
    result = result.filter((r) => normalizeSpekBibitLabel(r.spekBibit).toLowerCase() === targetSpek);
  }

  const alasanParam = params.alasanSulam?.trim() || '';
  if (alasanParam && alasanParam !== 'ALL') {
    const targetAlasan = alasanParam.toLowerCase();
    result = result.filter((r) => (r.keteranganMati || '').trim().toLowerCase() === targetAlasan);
  }

  const locationsParam = params.locations?.trim() || '';
  const search = params.search?.trim() || '';
  const selectedLocationTokens = locationsParam
    ? locationsParam
        .split(',')
        .map((t) => t.trim().toUpperCase())
        .filter(Boolean)
    : [];

  if (selectedLocationTokens.length > 0 || search) {
    const searchTokens = search
      ? search
          .split(',')
          .map((t) => t.trim().toLowerCase())
          .filter(Boolean)
      : [];
    const matchesFreeText = (r: ListSulamCalculatedRow, q: string) =>
      r.lokasi.toLowerCase().startsWith(q) ||
      r.stsSaatIni.toLowerCase().includes(q) ||
      r.jenisBibit.toLowerCase().includes(q) ||
      r.kelasBibit.toLowerCase().includes(q) ||
      r.wilayah.toLowerCase().includes(q) ||
      r.spekBibit.toLowerCase().includes(q) ||
      r.keteranganProses.toLowerCase().includes(q);

    result = result.filter((r) => {
      const lokUpper = r.lokasi.trim().toUpperCase();
      const matchSelected =
        selectedLocationTokens.length > 0 &&
        selectedLocationTokens.some((tok) => lokUpper === tok || lokUpper.startsWith(tok));
      const matchQuery =
        searchTokens.length > 0 && searchTokens.some((tok) => matchesFreeText(r, tok));

      if (selectedLocationTokens.length > 0 && searchTokens.length > 0) {
        return matchSelected || matchQuery;
      }
      return selectedLocationTokens.length > 0 ? matchSelected : matchQuery;
    });
  }

  const wilayah = params.wilayah?.trim() || '';
  if (wilayah && wilayah !== 'ALL' && wilayah !== 'Semua Wilayah') {
    const wilList = wilayah.split(',').map((w) => normalizeSulamWilayah(w));
    result = result.filter((r) => wilList.includes(normalizeSulamWilayah(r.wilayah)));
  }

  const activePrioritySettings = params.prioritySettings || getDefaultSulamPrioritySettings();
  result = result.map((r) => ({
    ...r,
    prioritas: computeSulamRowPrioritas(r, activePrioritySettings),
  }));

  const prioritasParam = params.prioritas?.trim() || '';
  if (prioritasParam && prioritasParam !== 'ALL') {
    const allowedPrios = new Set(
      prioritasParam
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean)
    );
    if (allowedPrios.size > 0) {
      result = result.filter((r) => allowedPrios.has(String(r.prioritas || '-')));
    }
  }

  const sortBy = params.sortBy?.trim() || '';
  const sortOrder: 'asc' | 'desc' = params.sortOrder === 'desc' ? 'desc' : 'asc';
  if (sortBy === 'no') {
    result = [...result].sort((a, b) => compareSulamPriorityRows(a, b, activePrioritySettings));
    if (sortOrder === 'desc') {
      result = [...result].reverse();
    }
  } else if (sortBy) {
    const prioOrder: Record<string, number> = { '1': 1, '2': 2, '3': 3, '4': 4, '5': 5, '-': 6, '': 7 };
    result = [...result].sort((a, b) => {
      let cmp = 0;
      switch (sortBy) {
        case 'prioritas': {
          const pA = prioOrder[String(a.prioritas || '-')] ?? 99;
          const pB = prioOrder[String(b.prioritas || '-')] ?? 99;
          cmp = sortOrder === 'asc' ? pA - pB : pB - pA;
          if (cmp === 0) return compareSulamPriorityRows(a, b, activePrioritySettings);
          break;
        }
        case 'wilayah':
          cmp = compareStrings(a.wilayah, b.wilayah, sortOrder);
          break;
        case 'lokasi':
          cmp = compareStrings(a.lokasi, b.lokasi, sortOrder);
          break;
        case 'stsSaatIni':
          cmp = compareStrings(a.stsSaatIni, b.stsSaatIni, sortOrder);
          break;
        case 'jenisBibit':
          cmp = compareStrings(a.jenisBibit, b.jenisBibit, sortOrder);
          break;
        case 'kelasBibit':
          cmp = compareStrings(a.kelasBibit, b.kelasBibit, sortOrder);
          break;
        case 'tglRawat':
          cmp = compareDates(a.tglRawat, b.tglRawat, sortOrder);
          break;
        case 'tglFMax':
          cmp = compareDates(a.tglFMax, b.tglFMax, sortOrder);
          break;
        case 'tglOrder':
          cmp = compareDates(a.tglOrder, b.tglOrder, sortOrder);
          break;
        case 'umurForcing':
          cmp = compareNumbers(a.umurForcingNum, b.umurForcingNum, sortOrder);
          break;
        case 'spekBibit':
          cmp = compareStrings(a.spekBibit, b.spekBibit, sortOrder);
          break;
        case 'permintaanJumlah':
          cmp = compareNumbers(a.permintaanJumlah, b.permintaanJumlah, sortOrder);
          break;
        case 'permintaanRit':
          cmp = compareNumbers(a.permintaanRit, b.permintaanRit, sortOrder);
          break;
        case 'dropReal':
          cmp = compareNumbers(a.dropReal, b.dropReal, sortOrder);
          break;
        case 'dropDev':
          cmp = compareNumbers(a.dropDev, b.dropDev, sortOrder);
          break;
        case 'dropPct':
          cmp = compareNumbers(a.dropPct, b.dropPct, sortOrder);
          break;
        case 'sulamReal':
          cmp = compareNumbers(a.sulamReal, b.sulamReal, sortOrder);
          break;
        case 'sulamSaldo':
          cmp = compareNumbers(a.sulamSaldo, b.sulamSaldo, sortOrder);
          break;
        case 'sulamPct':
          cmp = compareNumbers(
            a.sulamPct === '-' ? null : a.sulamPctNum,
            b.sulamPct === '-' ? null : b.sulamPctNum,
            sortOrder
          );
          break;
        case 'sulamLastDate':
          cmp = compareDates(a.sulamLastDate, b.sulamLastDate, sortOrder);
          break;
        case 'tk':
          cmp = compareNumbers(a.tk, b.tk, sortOrder);
          break;
        case 'jumlahBibitPerTk':
          cmp = compareNumbers(a.jumlahBibitPerTk, b.jumlahBibitPerTk, sortOrder);
          break;
        case 'keteranganProses':
          cmp = compareStrings(
            a.hasOrder ? a.keteranganProses : '-',
            b.hasOrder ? b.keteranganProses : '-',
            sortOrder
          );
          break;
        case 'keteranganMati':
          cmp = compareStrings(a.keteranganMati, b.keteranganMati, sortOrder);
          break;
        case 'keteranganRitase':
          cmp = compareStrings(a.keteranganRitase, b.keteranganRitase, sortOrder);
          break;
        default:
          cmp = 0;
      }
      return cmp !== 0 ? cmp : compareStrings(a.lokasi, b.lokasi, 'asc');
    });
  } else {
    result = [...result].sort((a, b) => compareSulamPriorityRows(a, b, activePrioritySettings));
  }

  return result;
}

export const UMUR_FORCING_CHART_CATEGORIES = [-12, -11, -10, -9, -8, -7, -6, -5, -4, -3, -2, -1, 0] as const;

export interface ListSulamForcingChartRowInput {
  umurForcing: number | null;
  keteranganProses: string | null;
  dropPct: number | null;
  sulamPct: number | null;
  tglOrder?: Date | null;
}

export interface UmurForcingChartPoint {
  kategori: string;
  umurForcing: number;
  pctDrop: number | null;
  pctSulam: number | null;
}

/**
 * Compute Distribusi/Umur Tanaman chart series directly from ListSulam rows:
 * - Categories: umurForcing from -12 to 0 (rounded to integer month)
 * - %Drop: average of ListSulam.dropPct for matching umurForcing & keteranganProses (including 0; null if no rows)
 * - %Sulam: average of valid ListSulam.sulamPct for matching umurForcing & keteranganProses (null / '-' if no valid data)
 */
export function buildUmurForcingChartData(
  listSulamRows: ListSulamForcingChartRowInput[],
  prosesFilterKey: string,
  period?: SulamPeriodRange | null
): UmurForcingChartPoint[] {
  const buckets = new Map<
    number,
    { dropSum: number; dropCount: number; sulamSum: number; sulamCount: number }
  >();

  for (const r of listSulamRows) {
    if (period && !isDateInSulamPeriod(r.tglOrder ?? null, period)) {
      continue;
    }
    if (prosesFilterKey && normalizeSulamProsesKey(r.keteranganProses) !== prosesFilterKey) {
      continue;
    }
    if (r.umurForcing === null || r.umurForcing === undefined || !Number.isFinite(r.umurForcing)) {
      continue;
    }

    const roundedAge = Math.round(r.umurForcing);
    if (roundedAge < -12 || roundedAge > 0) {
      continue;
    }

    let bucket = buckets.get(roundedAge);
    if (!bucket) {
      bucket = { dropSum: 0, dropCount: 0, sulamSum: 0, sulamCount: 0 };
      buckets.set(roundedAge, bucket);
    }

    if (typeof r.dropPct === 'number' && Number.isFinite(r.dropPct)) {
      bucket.dropSum += r.dropPct;
      bucket.dropCount += 1;
    }

    if (r.sulamPct !== null && r.sulamPct !== undefined && Number.isFinite(r.sulamPct)) {
      bucket.sulamSum += r.sulamPct;
      bucket.sulamCount += 1;
    }
  }

  return UMUR_FORCING_CHART_CATEGORIES.map((age) => {
    const bucket = buckets.get(age);
    const pctDrop =
      bucket && bucket.dropCount > 0 && Number.isFinite(bucket.dropSum / bucket.dropCount)
        ? parseFloat((bucket.dropSum / bucket.dropCount).toFixed(1))
        : null;
    const pctSulam =
      bucket && bucket.sulamCount > 0 && Number.isFinite(bucket.sulamSum / bucket.sulamCount)
        ? parseFloat((bucket.sulamSum / bucket.sulamCount).toFixed(1))
        : null;

    return {
      kategori: String(age),
      umurForcing: age,
      pctDrop,
      pctSulam,
    };
  });
}

