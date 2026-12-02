import { prisma } from '@/lib/prisma';

export interface ListSulamCalculatedRow {
  wilayah: string;
  lokasi: string;
  stsSaatIni: string;
  jenisBibit: string;
  kelasBibit: string;
  tglRawat: string;
  tglStdForcing: string;
  tglFProd: string;
  tglFMax: string;
  tglOrder: string;
  umurForcing: string;
  umurForcingNum: number | null;
  permintaanJumlah: number;
  permintaanRit: number;
  permintaanRealRit: number;
  dropReal: number;
  dropTotal: number;
  dropDev: number;
  dropPct: number | null;
  sulamReal: number;
  sulamManual: number;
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
  tglStdForcing: Date | null;
  tglFProd: Date | null;
  tglFMax: Date | null;
  tglOrder: Date | null;
  umurForcing: number | null;
  permintaanJumlah: number;
  permintaanRit: number;
  permintaanRealRit: number;
  dropReal: number;
  dropTotal: number;
  dropDev: number;
  dropPct: number;
  sulamReal: number;
  sulamManual: number;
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
  const today = new Date();

  const [masterLocations, stsSapRows, allOrders, allDrops, allReals] = await Promise.all([
    prisma.masterStatusLokasi.findMany({
      orderBy: [{ strucPlant: 'asc' }, { lokasi: 'asc' }],
    }),
    prisma.stsSap.findMany({
      select: { lokasi: true, statusLokasi: true },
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

  // #3 Sts Saat Ini: exact Lokasi match -> first statusLokasi in StsSap
  const stsSapMap = new Map<string, string>();
  for (const sap of stsSapRows) {
    const lok = sap.lokasi.trim().toUpperCase();
    if (lok && !stsSapMap.has(lok)) {
      stsSapMap.set(lok, (sap.statusLokasi || '').trim());
    }
  }

  // Two-key MasterStatusLokasi lookup: (lokasi + statusLengkap) -> first row
  const masterTwoKeyMap = new Map<string, (typeof masterLocations)[number]>();
  for (const mLoc of masterLocations) {
    const lok = mLoc.lokasi.trim().toUpperCase();
    const sts = (mLoc.statusLengkap || '').trim().toUpperCase();
    const compositeKey = `${lok}||${sts}`;
    if (!masterTwoKeyMap.has(compositeKey)) {
      masterTwoKeyMap.set(compositeKey, mLoc);
    }
  }

  // Map Order per Lokasi (latest order) & distinct Keterangan Proses
  const orderMap = new Map<string, any>();
  const prosesMap = new Map<string, string>();
  prosesMap.set('proses', 'Proses');
  for (const ord of allOrders) {
    const lok = ord.lokasi.trim().toUpperCase();
    if (!orderMap.has(lok)) {
      orderMap.set(lok, ord);
    }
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
    if (drp.statusDrop === 'V') {
      dropMap.set(lok, (dropMap.get(lok) || 0) + (drp.jumlahRit || 0));
    }
  }

  // Map Real Sulam per Lokasi
  const realMap = new Map<string, { totalRitPlanted: number; lastDate: Date | null }>();
  for (const rel of allReals) {
    const lok = rel.lokasi.trim().toUpperCase();
    if (!realMap.has(lok)) {
      realMap.set(lok, { totalRitPlanted: 0, lastDate: null });
    }
    const ent = realMap.get(lok)!;
    ent.totalRitPlanted += rel.ritPlanted || 0;
    if (rel.tanggal && (!ent.lastDate || rel.tanggal > ent.lastDate)) {
      ent.lastDate = rel.tanggal;
    }
  }

  const dbSyncMap = new Map<string, { row: ListSulamDbSyncRow; matched: boolean }>();

  const allCalculatedRows: ListSulamCalculatedRow[] = masterLocations.map((mLoc) => {
    const cleanLok = mLoc.lokasi.trim().toUpperCase();
    const stsSaatIni = stsSapMap.get(cleanLok) || '';

    // Two-criteria lookup (Lokasi === mLoc.lokasi && Sts Saat Ini === mLoc.statusLengkap)
    const matchedMaster = stsSaatIni
      ? masterTwoKeyMap.get(`${cleanLok}||${stsSaatIni.trim().toUpperCase()}`) || null
      : null;

    const ord = orderMap.get(cleanLok);
    const drpRealRit = dropMap.get(cleanLok) || 0;
    const relData = realMap.get(cleanLok) || { totalRitPlanted: 0, lastDate: null };

    // #1 Wilayah, #4 Jenis BB, #5 Kelas BB, #6 Tgl Rawat, #7 Tgl Std Forcing, #8 Tgl F Prod (fixForcing)
    const wil = matchedMaster?.strucPlant?.trim() || '';
    const jenisBibit = matchedMaster?.jenis?.trim() || '';
    const kelasBibit = matchedMaster?.kelas?.trim() || '';
    const tglRawatStr = matchedMaster?.tglRawat ? formatToDDMMYYYY(matchedMaster.tglRawat, '') : '';
    const tglStdForcingStr = matchedMaster?.forcingStd ? formatToDDMMYYYY(matchedMaster.forcingStd, '') : '';
    const tglFProdStr = matchedMaster?.fixForcing ? formatToDDMMYYYY(matchedMaster.fixForcing, '') : '';

    // #9 Tanggal F Max: MAX(Tanggal Std Forcing, Tanggal F Prod)
    let tglFMaxDate: Date | null = null;
    if (matchedMaster?.forcingStd && matchedMaster?.fixForcing) {
      tglFMaxDate =
        matchedMaster.forcingStd.getTime() >= matchedMaster.fixForcing.getTime()
          ? matchedMaster.forcingStd
          : matchedMaster.fixForcing;
    } else if (matchedMaster?.forcingStd) {
      tglFMaxDate = matchedMaster.forcingStd;
    } else if (matchedMaster?.fixForcing) {
      tglFMaxDate = matchedMaster.fixForcing;
    }
    const tglFMaxStr = tglFMaxDate ? formatToDDMMYYYY(tglFMaxDate, '') : '';

    // #10 Tanggal Order (unchanged)
    const tglOrderStr = formatToDDMMYYYY(ord?.tanggalOrder);

    // #11 Umur Forcing: (today - Tanggal Std Forcing) / 30.4 without rounding; empty if Tanggal Std Forcing is empty
    let umurForcingNum: number | null = null;
    if (matchedMaster?.forcingStd) {
      const diffDays =
        (today.getTime() - new Date(matchedMaster.forcingStd).getTime()) / (1000 * 60 * 60 * 24);
      const computed = diffDays / 30.4;
      if (Number.isFinite(computed)) {
        umurForcingNum = computed;
      }
    }
    const umurForcingStr = umurForcingNum !== null ? String(Math.round(umurForcingNum)) : '';

    // #12-14 Permintaan Ritase (realRit dihapus dari MasterDataOrderSulam; kolom ListSulam tetap dipertahankan = 0)
    const permintaanJumlah = ord?.jumlah ?? 0;
    const permintaanRit = ord?.rit ?? 0;
    const permintaanRealRit = 0;

    // #15-18 Monitor Drop (dropPct empty/null when division by 0 or error)
    const dropReal = drpRealRit;
    const dropTotal = permintaanRealRit + dropReal;
    const dropDev = permintaanRit - dropTotal;
    let dropPct: number | null = null;
    if (permintaanRit > 0) {
      const pct = (dropTotal / permintaanRit) * 100;
      if (Number.isFinite(pct)) {
        dropPct = Number(pct.toFixed(1));
      }
    }

    // #19-23 Monitor Sulam (manual dihapus dari MasterDataOrderSulam; kolom ListSulam tetap dipertahankan = 0)
    const sulamReal = relData.totalRitPlanted;
    const sulamManual = 0;
    const sulamSaldo = dropTotal - sulamReal - sulamManual;
    const pembagiSulam = dropTotal;
    let sulamPct: number | string = '-';
    let sulamPctNum = 0;
    if (pembagiSulam > 0) {
      sulamPctNum = Number((((sulamReal + sulamManual) / pembagiSulam) * 100).toFixed(1));
      sulamPct = sulamPctNum;
    }
    const sulamLastDateStr = formatToDDMMYYYY(relData.lastDate);

    // #24-27 Spek & Keterangan (unchanged)
    const rawKp = ord?.keteranganProses?.trim();
    const canonicalKp = rawKp ? prosesMap.get(rawKp.toLowerCase()) || rawKp : '-';

    const existingSyncEntry = dbSyncMap.get(cleanLok);
    if (!existingSyncEntry || (!existingSyncEntry.matched && matchedMaster !== null)) {
      dbSyncMap.set(cleanLok, {
        matched: matchedMaster !== null,
        row: {
          wilayah: cleanOptionalText(wil),
          lokasi: cleanLok,
          stsSaatIni: cleanOptionalText(stsSaatIni),
          jenisBibit: cleanOptionalText(jenisBibit),
          kelasBibit: cleanOptionalText(kelasBibit),
          tglRawat: matchedMaster?.tglRawat ?? null,
          tglStdForcing: matchedMaster?.forcingStd ?? null,
          tglFProd: matchedMaster?.fixForcing ?? null,
          tglFMax: tglFMaxDate,
          tglOrder: ord?.tanggalOrder ?? null,
          umurForcing: umurForcingNum,
          permintaanJumlah,
          permintaanRit,
          permintaanRealRit,
          dropReal,
          dropTotal,
          dropDev,
          dropPct: dropPct ?? 0,
          sulamReal,
          sulamManual,
          sulamSaldo,
          sulamPct: typeof sulamPct === 'number' ? sulamPct : null,
          sulamLastDate: relData.lastDate ?? null,
          spekBibit: cleanOptionalText(ord?.spekBibit),
          keteranganProses: cleanOptionalText(canonicalKp),
          keteranganMati: cleanOptionalText(ord?.keteranganMati),
          keteranganRitase: cleanOptionalText(ord?.keteranganRitase),
        },
      });
    }

    return {
      wilayah: wil,
      lokasi: mLoc.lokasi,
      stsSaatIni,
      jenisBibit,
      kelasBibit,
      tglRawat: tglRawatStr,
      tglStdForcing: tglStdForcingStr,
      tglFProd: tglFProdStr,
      tglFMax: tglFMaxStr,
      tglOrder: tglOrderStr,
      umurForcing: umurForcingStr,
      umurForcingNum,
      permintaanJumlah,
      permintaanRit,
      permintaanRealRit,
      dropReal,
      dropTotal,
      dropDev,
      dropPct,
      sulamReal,
      sulamManual,
      sulamSaldo,
      sulamPct,
      sulamPctNum,
      sulamLastDate: sulamLastDateStr,
      spekBibit: ord?.spekBibit || '-',
      keteranganProses: canonicalKp,
      keteranganMati: ord?.keteranganMati || '-',
      keteranganRitase: ord?.keteranganRitase || '-',
    };
  });

  return {
    allCalculatedRows,
    prosesList: Array.from(prosesMap.values()).sort(),
    dbSyncRows: Array.from(dbSyncMap.values()).map((entry) => entry.row),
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

