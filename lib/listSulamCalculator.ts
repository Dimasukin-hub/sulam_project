import { prisma } from '@/lib/prisma';
import {
  isDateInSulamPeriod,
  normalizeSpekBibitLabel,
  normalizeSulamWilayah,
  SulamPeriodRange,
} from '@/lib/sulamClassOptions';
import { compareUtcCalendarDates } from '@/lib/sulamUploadHelper';

export interface ListSulamCalculatedRow {
  orderId: number | null;
  wilayah: string;
  lokasi: string;
  stsSaatIni: string;
  jenisBibit: string;
  kelasBibit: string;
  tglRawat: string;
  tglFMax: string;
  tglOrder: string;
  tglOrderDate: Date | null;
  umurForcing: string;
  umurForcingNum: number | null;
  hasOrder: boolean;
  permintaanJumlah: number;
  permintaanRit: number;
  orderRealRit: number;
  dropReal: number;
  dropDev: number;
  dropPct: number | null;
  sulamReal: number;
  sulamSaldo: number;
  sulamPct: number | string;
  sulamPctNum: number;
  sulamLastDate: string;
  spekBibit: string;
  keteranganProses: string;
  keteranganMati: string;
  keteranganRitase: string;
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

function cleanOptionalText(val: string | null | undefined): string | null {
  const trimmed = (val || '').trim();
  return trimmed && trimmed !== '-' ? trimmed : null;
}

export interface ListSulamSummaryResult {
  allCalculatedRows: ListSulamCalculatedRow[];
  prosesList: string[];
}

interface ListSulamDbSyncRow {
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
  spekBibit: string | null;
  keteranganProses: string | null;
  keteranganMati: string | null;
  keteranganRitase: string | null;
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
  const [masterLocations, allOrders, allDrops, allReals] = await Promise.all([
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
  ]);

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

  // Sertakan hanya lokasi yang memiliki data order pada MasterDataOrderSulam
  // sehingga jumlah baris "Semua Proses" sama persis dengan isi MasterDataOrderSulam.
  // MasterStatusLokasi tetap dipakai sebagai referensi lookup kolom tanaman.
  const activeSulamKeys = new Set<string>(ordersByLokMap.keys());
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
    records: T[]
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
      const norm = normalizeSpekBibitLabel(lokOrders[idx]?.spekBibit);
      if (norm !== '-') {
        const key = norm.toLowerCase();
        if (!orderSpekIndices.has(key)) orderSpekIndices.set(key, []);
        orderSpekIndices.get(key)!.push(idx);
      }
    }

    const ascRecords = [...records].sort((a, b) => {
      const ta = a.tanggal ? a.tanggal.getTime() : 0;
      const tb = b.tanggal ? b.tanggal.getTime() : 0;
      return ta !== tb ? ta - tb : a.id - b.id;
    });

    const distinctMatchedSpeks = new Set<string>();
    for (const rec of ascRecords) {
      const norm = normalizeSpekBibitLabel(rec.bibitOrdered);
      const key = norm !== '-' ? norm.toLowerCase() : '';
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

      const norm = normalizeSpekBibitLabel(rec.bibitOrdered);
      const key = norm !== '-' ? norm.toLowerCase() : '';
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

  const summarizeRealBucket = (bucket: typeof allReals) => {
    let bucketManual = 0;
    let bucketPlanted = 0;
    let lastDate: Date | null = null;
    for (const rel of bucket) {
      bucketManual += rel.sulamManual || 0;
      bucketPlanted += rel.ritPlanted || 0;
      if (rel.tanggal && (!lastDate || rel.tanggal > lastDate)) {
        lastDate = rel.tanggal;
      }
    }
    const raw = bucketManual > 0 ? bucketManual : bucketPlanted;
    return {
      sulamReal: Number(raw.toFixed(2)),
      lastDate,
    };
  };

  const dbSyncMap = new Map<string, ListSulamDbSyncRow>();
  const allCalculatedRows: ListSulamCalculatedRow[] = [];

  for (const cleanLok of allLocationKeys) {
    const matchedMaster = masterByLocationMap.get(cleanLok) || null;
    const lokOrders = ordersByLokMap.get(cleanLok) || [];
    const displayLokasi = matchedMaster?.lokasi || lokOrders[0]?.lokasi || cleanLok;
    const stsSaatIni = matchedMaster?.statusLengkap?.trim() || '';

    const lokDrops = dropsByLokMap.get(cleanLok) || [];
    const lokReals = realsByLokMap.get(cleanLok) || [];

    // #1 Wilayah (MasterStatusLokasi.strucPlant -> fallback MasterDataOrderSulam.wilayah)
    const fallbackOrderWil = lokOrders.find((o) => o.wilayah && o.wilayah.trim())?.wilayah?.trim().toUpperCase() || '';
    const wil = normalizeSulamWilayah(matchedMaster?.strucPlant?.trim() || fallbackOrderWil || '');
    const jenisBibit = matchedMaster?.jenis?.trim() || '';
    const kelasBibit = matchedMaster?.kelas?.trim() || '';
    const tglRawatStr = matchedMaster?.tglRawat ? formatToDDMMYYYY(matchedMaster.tglRawat, '') : '';

    // Tanggal F Max: MAX(forcingStd, forcingProd2026)
    let tglFMaxDate: Date | null = null;
    if (matchedMaster?.forcingStd && matchedMaster?.forcingProd2026) {
      tglFMaxDate =
        matchedMaster.forcingStd.getTime() >= matchedMaster.forcingProd2026.getTime()
          ? matchedMaster.forcingStd
          : matchedMaster.forcingProd2026;
    } else if (matchedMaster?.forcingStd) {
      tglFMaxDate = matchedMaster.forcingStd;
    } else if (matchedMaster?.forcingProd2026) {
      tglFMaxDate = matchedMaster.forcingProd2026;
    }
    const tglFMaxStr = tglFMaxDate ? formatToDDMMYYYY(tglFMaxDate, '') : '';

    // #11 Umur Forcing: langsung dari MasterStatusLokasi.umurFProd (kosong jika umurFProd null)
    const umurForcingNum: number | null =
      typeof matchedMaster?.umurFProd === 'number' && Number.isFinite(matchedMaster.umurFProd)
        ? matchedMaster.umurFProd
        : null;
    const umurForcingStr = umurForcingNum !== null ? String(Math.round(umurForcingNum)) : '';

    // Partisi Drop & Real per baris Order agar order baru di lokasi lama (mis. 001A) tidak bercampur
    const orderEntries = lokOrders.length > 0 ? lokOrders : [null];
    const dropBuckets = partitionRecordsByOrder(orderEntries, lokDrops);
    const realBuckets = partitionRecordsByOrder(orderEntries, lokReals);

    let aggPermintaanJumlah = 0;
    let aggPermintaanRit = 0;
    let aggDropReal = 0;
    let aggSulamReal = 0;
    let aggSulamLastDate: Date | null = null;

    for (let ordIdx = 0; ordIdx < orderEntries.length; ordIdx++) {
      const ord = orderEntries[ordIdx];
      const drpBucketRit = summarizeDropBucket(dropBuckets[ordIdx] || []);
      const { sulamReal, lastDate: rowLastDate } = summarizeRealBucket(realBuckets[ordIdx] || []);
      const sulamLastDateStr = formatToDDMMYYYY(rowLastDate);
      const tglOrderStr = formatToDDMMYYYY(ord?.tanggalOrder);
      const permintaanJumlah = ord?.jumlah ?? 0;
      const permintaanRit = ord?.rit ?? 0;
      const orderRealRit = ord?.permintaanRealRit ?? 0;
      // Opsi 2: Jika baris order ini memiliki permintaanRealRit > 0 gunakan itu, jika tidak pakai drop bucket-nya
      const effectiveBucketDropRit = orderRealRit > 0 ? 0 : drpBucketRit;
      const dropReal = Number((orderRealRit + effectiveBucketDropRit).toFixed(2));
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

      aggPermintaanJumlah += permintaanJumlah;
      aggPermintaanRit += permintaanRit;
      aggDropReal += dropReal;
      aggSulamReal += sulamReal;
      if (rowLastDate && (!aggSulamLastDate || rowLastDate > aggSulamLastDate)) {
        aggSulamLastDate = rowLastDate;
      }

      const rowWil = normalizeSulamWilayah(
        matchedMaster?.strucPlant?.trim() || ord?.wilayah?.trim() || fallbackOrderWil || ''
      );
      const rawKp = ord?.keteranganProses?.trim();
      const canonicalKp = rawKp ? prosesMap.get(rawKp.toLowerCase()) || rawKp : '-';

      allCalculatedRows.push({
        orderId: ord?.id ?? null,
        wilayah: rowWil,
        lokasi: displayLokasi,
        stsSaatIni,
        jenisBibit,
        kelasBibit,
        tglRawat: tglRawatStr,
        tglFMax: tglFMaxStr,
        tglOrder: tglOrderStr,
        tglOrderDate: ord?.tanggalOrder ?? null,
        umurForcing: umurForcingStr,
        umurForcingNum,
        hasOrder: Boolean(ord),
        permintaanJumlah,
        permintaanRit,
        orderRealRit,
        dropReal,
        dropDev,
        dropPct,
        sulamReal,
        sulamSaldo,
        sulamPct,
        sulamPctNum,
        sulamLastDate: sulamLastDateStr,
        spekBibit: ord?.spekBibit || '-',
        keteranganProses: canonicalKp,
        keteranganMati: ord?.keteranganMati || '-',
        keteranganRitase: ord?.keteranganRitase || '-',
      });
    }

    // Aggregate per-location totals for physical ListSulam DB table (lokasi is @unique)
    const latestOrd = lokOrders[0] || null;
    const aggDropRealRounded = Number(aggDropReal.toFixed(2));
    const aggSulamRealRounded = Number(aggSulamReal.toFixed(2));
    const aggDropDev = Number((aggPermintaanRit - aggDropRealRounded).toFixed(2));
    const aggDropPct =
      aggPermintaanRit > 0 && Number.isFinite((aggDropRealRounded / aggPermintaanRit) * 100)
        ? Number(((aggDropRealRounded / aggPermintaanRit) * 100).toFixed(1))
        : 0;
    const aggSulamSaldo = Number((aggDropRealRounded - aggSulamRealRounded).toFixed(2));
    const aggSulamPct =
      aggDropRealRounded > 0 && Number.isFinite((aggSulamRealRounded / aggDropRealRounded) * 100)
        ? Number(((aggSulamRealRounded / aggDropRealRounded) * 100).toFixed(1))
        : null;
    const latestKpRaw = latestOrd?.keteranganProses?.trim();
    const latestCanonicalKp = latestKpRaw ? prosesMap.get(latestKpRaw.toLowerCase()) || latestKpRaw : '-';

    dbSyncMap.set(cleanLok, {
      wilayah: cleanOptionalText(wil),
      lokasi: cleanLok,
      stsSaatIni: cleanOptionalText(stsSaatIni),
      jenisBibit: cleanOptionalText(jenisBibit),
      kelasBibit: cleanOptionalText(kelasBibit),
      tglRawat: matchedMaster?.tglRawat ?? null,
      tglFMax: tglFMaxDate,
      tglOrder: latestOrd?.tanggalOrder ?? null,
      umurForcing: umurForcingNum,
      permintaanJumlah: aggPermintaanJumlah,
      permintaanRit: aggPermintaanRit,
      dropReal: aggDropRealRounded,
      dropDev: aggDropDev,
      dropPct: aggDropPct,
      sulamReal: aggSulamRealRounded,
      sulamSaldo: aggSulamSaldo,
      sulamPct: aggSulamPct,
      sulamLastDate: aggSulamLastDate,
      spekBibit: cleanOptionalText(latestOrd?.spekBibit),
      keteranganProses: cleanOptionalText(latestCanonicalKp),
      keteranganMati: cleanOptionalText(latestOrd?.keteranganMati),
      keteranganRitase: cleanOptionalText(latestOrd?.keteranganRitase),
    });
  }

  return {
    allCalculatedRows,
    prosesList: Array.from(prosesMap.values()).sort(),
    dbSyncRows: Array.from(dbSyncMap.values()),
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
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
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
    !(uMin <= -12 && uMax >= 0);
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
      r.lokasi.toLowerCase().includes(q) ||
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
        selectedLocationTokens.some((tok) => lokUpper === tok || lokUpper.includes(tok));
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

  const sortBy = params.sortBy?.trim() || '';
  const sortOrder: 'asc' | 'desc' = params.sortOrder === 'desc' ? 'desc' : 'asc';
  if (sortBy === 'no') {
    if (sortOrder === 'desc') {
      result = [...result].reverse();
    }
  } else if (sortBy) {
    result = [...result].sort((a, b) => {
      let cmp = 0;
      switch (sortBy) {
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
  }

  return result;
}

