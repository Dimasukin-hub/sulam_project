import { prisma } from '@/lib/prisma';
import { normalizeSpekBibitLabel, normalizeSulamWilayah } from '@/lib/sulamClassOptions';

export interface ListSulamCalculatedRow {
  wilayah: string;
  lokasi: string;
  stsSaatIni: string;
  jenisBibit: string;
  kelasBibit: string;
  tglRawat: string;
  tglFMax: string;
  tglOrder: string;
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
 * Compute all 27 ListSulam columns using StsSap (Sts Saat Ini) and two-key
 * MasterStatusLokasi matching (lokasi + statusLengkap === stsSaatIni).
 */
async function computeListSulamInternal(): Promise<{
  allCalculatedRows: ListSulamCalculatedRow[];
  prosesList: string[];
  dbSyncRows: ListSulamDbSyncRow[];
}> {
  const [masterLocations, stsSapRows, allOrders, allDrops, allReals] = await Promise.all([
    prisma.masterStatusLokasi.findMany({
      orderBy: [{ strucPlant: 'asc' }, { lokasi: 'asc' }],
    }),
    prisma.stsSap.findMany({
      select: { lokasi: true, statusLokasi: true, plantationCode: true },
      orderBy: [{ id: 'asc' }],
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

  // #3 Sts Saat Ini: exact Lokasi match -> first statusLokasi & plantationCode in StsSap
  const stsSapMap = new Map<string, string>();
  const stsSapWilMap = new Map<string, string>();
  for (const sap of stsSapRows) {
    const lok = sap.lokasi.trim().toUpperCase();
    if (!lok) continue;
    if (!stsSapMap.has(lok)) {
      stsSapMap.set(lok, (sap.statusLokasi || '').trim());
    }
    if (sap.plantationCode && sap.plantationCode.trim() && !stsSapWilMap.has(lok)) {
      stsSapWilMap.set(lok, sap.plantationCode.trim().toUpperCase());
    }
  }

  // Map MasterStatusLokasi by (lokasi + statusLengkap) and fallback by lokasi alone (Opsi B)
  const masterTwoKeyMap = new Map<string, (typeof masterLocations)[number]>();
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
    const sts = (mLoc.statusLengkap || '').trim().toUpperCase();
    const compositeKey = `${lok}||${sts}`;
    if (!masterTwoKeyMap.has(compositeKey)) {
      masterTwoKeyMap.set(compositeKey, mLoc);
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

  // Map Drop per Lokasi (statusDrop === 'V')
  const dropMap = new Map<string, number>();
  for (const drp of allDrops) {
    const lok = drp.lokasi.trim().toUpperCase();
    if (!lok) continue;
    if (drp.statusDrop === 'V') {
      dropMap.set(lok, (dropMap.get(lok) || 0) + (drp.jumlahRit || 0));
    }
  }

  // Map Real Sulam per Lokasi (disimpan per baris agar alokasi multi-order seperti 050B2B tidak saling menggandakan)
  const realsByLokMap = new Map<string, typeof allReals>();
  for (const rel of allReals) {
    const lok = rel.lokasi.trim().toUpperCase();
    if (!lok) continue;
    if (!realsByLokMap.has(lok)) {
      realsByLokMap.set(lok, []);
    }
    realsByLokMap.get(lok)!.push(rel);
  }

  // Sertakan hanya lokasi yang memiliki data aktual pada Master Order, Drop ('V'), atau Real Sulam.
  // MasterStatusLokasi tetap dipakai sebagai referensi lookup kolom tanaman.
  const activeSulamKeys = new Set<string>([
    ...ordersByLokMap.keys(),
    ...dropMap.keys(),
    ...realsByLokMap.keys(),
  ]);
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
    return {
      sulamReal: bucketManual > 0 ? bucketManual : bucketPlanted,
      lastDate,
    };
  };

  const allocateRealsToOrders = (
    lokOrders: Array<(typeof allOrders)[number] | null>,
    lokReals: typeof allReals
  ): Array<{ sulamReal: number; lastDate: Date | null }> => {
    if (lokOrders.length <= 1) {
      return [summarizeRealBucket(lokReals)];
    }

    const buckets: Array<typeof allReals> = lokOrders.map(() => []);
    if (lokReals.length === 0) {
      return buckets.map(() => ({ sulamReal: 0, lastDate: null }));
    }

    const orderSpekIndices = new Map<string, number[]>();
    lokOrders.forEach((ord, idx) => {
      const norm = normalizeSpekBibitLabel(ord?.spekBibit);
      if (norm !== '-') {
        const key = norm.toLowerCase();
        if (!orderSpekIndices.has(key)) orderSpekIndices.set(key, []);
        orderSpekIndices.get(key)!.push(idx);
      }
    });

    const matchedRealSpeks = new Set<string>();
    for (const rel of lokReals) {
      const norm = normalizeSpekBibitLabel(rel.bibitOrdered);
      const key = norm !== '-' ? norm.toLowerCase() : '';
      if (key && orderSpekIndices.has(key)) {
        matchedRealSpeks.add(key);
      }
    }

    if (matchedRealSpeks.size >= 2) {
      const spekCursor = new Map<string, number>();
      for (const rel of lokReals) {
        const norm = normalizeSpekBibitLabel(rel.bibitOrdered);
        const key = norm !== '-' ? norm.toLowerCase() : '';
        const candidates = key ? orderSpekIndices.get(key) : undefined;
        if (candidates && candidates.length > 0) {
          const cur = spekCursor.get(key) || 0;
          const targetIdx = candidates[cur % candidates.length];
          spekCursor.set(key, cur + 1);
          buckets[targetIdx].push(rel);
        } else {
          buckets[0].push(rel);
        }
      }
    } else {
      // Pasangkan 1-ke-1 urut ID naik agar 2 baris lokasi yang sama (mis. 050B2B) tidak menumpuk di semua baris
      const ascOrderIndices = lokOrders
        .map((ord, idx) => ({ id: ord?.id ?? idx, idx }))
        .sort((a, b) => a.id - b.id)
        .map((x) => x.idx);
      const ascReals = [...lokReals].sort((a, b) => a.id - b.id);
      ascReals.forEach((rel, i) => {
        const targetIdx = i < ascOrderIndices.length ? ascOrderIndices[i] : 0;
        buckets[targetIdx].push(rel);
      });
    }

    return buckets.map(summarizeRealBucket);
  };

  const dbSyncMap = new Map<string, ListSulamDbSyncRow>();
  const allCalculatedRows: ListSulamCalculatedRow[] = [];

  for (const cleanLok of allLocationKeys) {
    const mLoc = masterByLocationMap.get(cleanLok) || null;
    const lokOrders = ordersByLokMap.get(cleanLok) || [];
    const displayLokasi = mLoc?.lokasi || lokOrders[0]?.lokasi || cleanLok;
    const stsSaatIni = stsSapMap.get(cleanLok) || '';

    // Two-criteria lookup first, fallback to MasterStatusLokasi by Lokasi (Opsi B)
    const twoKeyMatched = stsSaatIni
      ? masterTwoKeyMap.get(`${cleanLok}||${stsSaatIni.trim().toUpperCase()}`) || null
      : null;
    const matchedMaster = twoKeyMatched || mLoc;

    const drpRealRit = dropMap.get(cleanLok) || 0;
    const lokReals = realsByLokMap.get(cleanLok) || [];

    // #1 Wilayah (fallback to Order/StsSap wilayah if not in MasterStatusLokasi), #4 Jenis BB, #5 Kelas BB, #6 Tgl Rawat
    const fallbackOrderWil = lokOrders.find((o) => o.wilayah && o.wilayah.trim())?.wilayah?.trim().toUpperCase() || '';
    const wil = normalizeSulamWilayah(
      matchedMaster?.strucPlant?.trim() || fallbackOrderWil || stsSapWilMap.get(cleanLok) || ''
    );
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

    // Opsi 2: Jika order memiliki permintaanRealRit > 0 gunakan permintaanRealRit saja (hindari double-count dengan Master Drop)
    const totalOrderRealRit = lokOrders.reduce((acc, o) => acc + (o.permintaanRealRit ?? 0), 0);
    const effectiveDrpRealRit = totalOrderRealRit > 0 ? 0 : drpRealRit;

    // Emit each MasterDataOrderSulam row separately (or a single empty-order row if location has none)
    const orderEntries = lokOrders.length > 0 ? lokOrders : [null];
    const allocatedReals = allocateRealsToOrders(orderEntries, lokReals);

    for (let ordIdx = 0; ordIdx < orderEntries.length; ordIdx++) {
      const ord = orderEntries[ordIdx];
      const { sulamReal, lastDate: rowLastDate } = allocatedReals[ordIdx] || { sulamReal: 0, lastDate: null };
      const sulamLastDateStr = formatToDDMMYYYY(rowLastDate);
      const tglOrderStr = formatToDDMMYYYY(ord?.tanggalOrder);
      const permintaanJumlah = ord?.jumlah ?? 0;
      const permintaanRit = ord?.rit ?? 0;
      const orderRealRit = ord?.permintaanRealRit ?? 0;
      const dropReal = orderRealRit + effectiveDrpRealRit;
      const dropDev = permintaanRit - dropReal;
      let dropPct: number | null = null;
      if (permintaanRit > 0) {
        const pct = (dropReal / permintaanRit) * 100;
        if (Number.isFinite(pct)) {
          dropPct = Number(pct.toFixed(1));
        }
      }

      const sulamSaldo = dropReal - sulamReal;
      let sulamPct: number | string = '-';
      let sulamPctNum = 0;
      if (dropReal > 0) {
        sulamPctNum = Number(((sulamReal / dropReal) * 100).toFixed(1));
        sulamPct = sulamPctNum;
      }

      const rawKp = ord?.keteranganProses?.trim();
      const canonicalKp = rawKp ? prosesMap.get(rawKp.toLowerCase()) || rawKp : '-';

      allCalculatedRows.push({
        wilayah: wil,
        lokasi: displayLokasi,
        stsSaatIni,
        jenisBibit,
        kelasBibit,
        tglRawat: tglRawatStr,
        tglFMax: tglFMaxStr,
        tglOrder: tglOrderStr,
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
    const totalPermintaanJumlah = lokOrders.reduce((acc, o) => acc + (o.jumlah ?? 0), 0);
    const totalPermintaanRit = lokOrders.reduce((acc, o) => acc + (o.rit ?? 0), 0);
    const aggDropReal = totalOrderRealRit + effectiveDrpRealRit;
    const aggDropDev = totalPermintaanRit - aggDropReal;
    const aggDropPct =
      totalPermintaanRit > 0 && Number.isFinite((aggDropReal / totalPermintaanRit) * 100)
        ? Number(((aggDropReal / totalPermintaanRit) * 100).toFixed(1))
        : 0;
    const aggSulamReal = allocatedReals.reduce((acc, b) => acc + b.sulamReal, 0);
    let aggSulamLastDate: Date | null = null;
    for (const b of allocatedReals) {
      if (b.lastDate && (!aggSulamLastDate || b.lastDate > aggSulamLastDate)) {
        aggSulamLastDate = b.lastDate;
      }
    }
    const aggSulamSaldo = aggDropReal - aggSulamReal;
    const aggSulamPct =
      aggDropReal > 0 && Number.isFinite((aggSulamReal / aggDropReal) * 100)
        ? Number(((aggSulamReal / aggDropReal) * 100).toFixed(1))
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
      permintaanJumlah: totalPermintaanJumlah,
      permintaanRit: totalPermintaanRit,
      dropReal: aggDropReal,
      dropDev: aggDropDev,
      dropPct: aggDropPct,
      sulamReal: aggSulamReal,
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
  if (sortBy) {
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

