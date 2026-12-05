import { prisma } from '@/lib/prisma';
import { normalizeSulamWilayah } from '@/lib/sulamClassOptions';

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

  // Map Real Sulam per Lokasi (Opsi 2: jika sulamManual > 0 pakai sulamManual saja; fallback ke ritPlanted bila sulamManual = 0)
  const realMap = new Map<string, { totalSulamManual: number; totalRitPlanted: number; lastDate: Date | null }>();
  for (const rel of allReals) {
    const lok = rel.lokasi.trim().toUpperCase();
    if (!lok) continue;
    if (!realMap.has(lok)) {
      realMap.set(lok, { totalSulamManual: 0, totalRitPlanted: 0, lastDate: null });
    }
    const ent = realMap.get(lok)!;
    ent.totalSulamManual += rel.sulamManual || 0;
    ent.totalRitPlanted += rel.ritPlanted || 0;
    if (rel.tanggal && (!ent.lastDate || rel.tanggal > ent.lastDate)) {
      ent.lastDate = rel.tanggal;
    }
  }

  // Include any locations present in Order, Drop, or Real that are missing from MasterStatusLokasi
  const extraLocations: string[] = [];
  for (const lok of [...ordersByLokMap.keys(), ...dropMap.keys(), ...realMap.keys()]) {
    if (!seenLocationKeys.has(lok)) {
      seenLocationKeys.add(lok);
      extraLocations.push(lok);
    }
  }
  extraLocations.sort();
  const allLocationKeys = [...orderedLocationKeys, ...extraLocations];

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
    const relData = realMap.get(cleanLok) || { totalSulamManual: 0, totalRitPlanted: 0, lastDate: null };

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

    // Opsi 2: Jika sulamManual > 0 gunakan sulamManual saja (hindari double-count dengan ritPlanted)
    const sulamReal = relData.totalSulamManual > 0 ? relData.totalSulamManual : relData.totalRitPlanted;
    const sulamLastDateStr = formatToDDMMYYYY(relData.lastDate);

    // Opsi 2: Jika order memiliki permintaanRealRit > 0 gunakan permintaanRealRit saja (hindari double-count dengan Master Drop)
    const totalOrderRealRit = lokOrders.reduce((acc, o) => acc + (o.permintaanRealRit ?? 0), 0);
    const effectiveDrpRealRit = totalOrderRealRit > 0 ? 0 : drpRealRit;

    // Emit each MasterDataOrderSulam row separately (or a single empty-order row if location has none)
    const orderEntries = lokOrders.length > 0 ? lokOrders : [null];
    for (const ord of orderEntries) {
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
    const aggSulamSaldo = aggDropReal - sulamReal;
    const aggSulamPct =
      aggDropReal > 0 && Number.isFinite((sulamReal / aggDropReal) * 100)
        ? Number(((sulamReal / aggDropReal) * 100).toFixed(1))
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
      sulamReal,
      sulamSaldo: aggSulamSaldo,
      sulamPct: aggSulamPct,
      sulamLastDate: relData.lastDate ?? null,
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

