import { prisma } from '@/lib/prisma';
import {
  buildSpekCapMap,
  findSpekCapacity,
  normalizeSpekBibitLabel,
  normalizeSulamWilayah,
  SulamSpekCap,
} from '@/lib/sulamClassOptions';
import { compareUtcCalendarDates } from '@/lib/sulamUploadHelper';
import { syncListSulamTable } from '@/lib/listSulamCalculator';

export { normalizeSulamWilayah };

export function isValidSulamSpekName(val?: string | null): boolean {
  const cleaned = (val || '').trim();
  if (!cleaned || cleaned === '-' || cleaned === '0') return false;
  // Excel Real Sulam broken VLOOKUPs sometimes produce numbers like "2", "42", "0.25"
  if (/^\d+(\.\d+)?$/.test(cleaned)) return false;
  return true;
}

export interface OrderLookupInfo {
  spekBibit: string | null;
  tanggalOrder: Date | null;
  wilayah: string | null;
}

export function buildLatestOrderLookupMap(
  orders: Array<{
    lokasi: string;
    spekBibit?: string | null;
    tanggalOrder?: Date | null;
    wilayah?: string | null;
  }>
): Map<string, OrderLookupInfo> {
  const map = new Map<string, OrderLookupInfo>();
  for (const ord of orders) {
    const lok = ord.lokasi.trim().toUpperCase();
    if (!lok) continue;
    const validSpek = isValidSulamSpekName(ord.spekBibit) ? ord.spekBibit!.trim() : null;
    const wil = normalizeSulamWilayah(ord.wilayah) || null;
    const existing = map.get(lok);
    if (!existing) {
      map.set(lok, {
        spekBibit: validSpek,
        tanggalOrder: ord.tanggalOrder ?? null,
        wilayah: wil,
      });
    } else {
      if (!existing.spekBibit && validSpek) existing.spekBibit = validSpek;
      if (!existing.tanggalOrder && ord.tanggalOrder) existing.tanggalOrder = ord.tanggalOrder;
      if (!existing.wilayah && wil) existing.wilayah = wil;
    }
  }
  return map;
}

export function normalizeExplicitStatusDrop(val?: string | null): 'V' | '-' | null {
  const cleaned = (val || '').trim().toUpperCase();
  if (cleaned === 'V') return 'V';
  if (cleaned === '-') return '-';
  return null;
}

export interface DropDerivationInput {
  hasilHa?: number | null;
  hasilBtg?: number | null;
  tanggal?: Date | null;
  bibitOrdered?: string | null;
  stdRit?: number | null;
  jumlahRit?: number | null;
  tanggalOrder?: Date | null;
  statusDrop?: string | null;
  explicitStatusDrop?: 'V' | '-' | null;
}

export interface DerivedDropFields {
  bibitOrdered: string | null;
  stdRit: number | null;
  jumlahRit: number | null;
  tanggalOrder: Date | null;
  statusDrop: string;
}

export function deriveMasterDropFields(
  input: DropDerivationInput,
  matchedOrder: OrderLookupInfo | undefined,
  spekCapMap: Map<string, SulamSpekCap>
): DerivedDropFields {
  const fileOrStoredBibit = isValidSulamSpekName(input.bibitOrdered) ? input.bibitOrdered!.trim() : null;
  const bibitOrdered = matchedOrder?.spekBibit || fileOrStoredBibit || null;

  let stdRit: number | null = null;
  if (bibitOrdered) {
    const cap = findSpekCapacity(spekCapMap, bibitOrdered);
    if (cap.cd > 0) stdRit = cap.cd;
  }
  if (stdRit === null && input.stdRit && input.stdRit > 0) {
    stdRit = Math.round(input.stdRit);
  }

  const hasilHa = input.hasilHa && input.hasilHa > 0 ? input.hasilHa : null;
  const hasilBtg = Math.max(0, Math.round(input.hasilBtg ?? 0));

  let jumlahRit: number | null = null;
  if (hasilHa && stdRit && stdRit > 0) {
    jumlahRit = Number(((hasilHa * 73423) / stdRit).toFixed(2));
  } else if (input.jumlahRit !== null && input.jumlahRit !== undefined && input.jumlahRit > 0) {
    jumlahRit = Number(input.jumlahRit.toFixed(2));
  } else if (hasilBtg > 0 && stdRit && stdRit > 0) {
    jumlahRit = Number((hasilBtg / stdRit).toFixed(2));
  } else if (input.jumlahRit !== null && input.jumlahRit !== undefined) {
    jumlahRit = Number(input.jumlahRit.toFixed(2));
  }

  const tanggalOrder = matchedOrder?.tanggalOrder || input.tanggalOrder || null;

  let statusDrop: string;
  if (input.explicitStatusDrop !== undefined && input.explicitStatusDrop !== null) {
    statusDrop = input.explicitStatusDrop;
  } else {
    const storedStatus = normalizeExplicitStatusDrop(input.statusDrop);
    const prevOrdMs = input.tanggalOrder ? input.tanggalOrder.getTime() : null;
    const nextOrdMs = tanggalOrder ? tanggalOrder.getTime() : null;
    const orderDateUpdated = prevOrdMs !== nextOrdMs;

    if (storedStatus && !orderDateUpdated) {
      statusDrop = storedStatus;
    } else if (storedStatus === 'V' && nextOrdMs === null) {
      // Preserve explicit 'V' on Form Drop records when no Order date exists yet
      statusDrop = 'V';
    } else if (input.tanggal && tanggalOrder) {
      statusDrop = compareUtcCalendarDates(input.tanggal, tanggalOrder) >= 0 ? 'V' : '-';
    } else {
      statusDrop = storedStatus || '-';
    }
  }

  return {
    bibitOrdered,
    stdRit,
    jumlahRit,
    tanggalOrder,
    statusDrop,
  };
}

export interface RealDerivationInput {
  hasilHa?: number | null;
  hasilBtg?: number | null;
  bibitOrdered?: string | null;
  stdRit?: number | null;
  ritPlanted?: number | null;
  explicitRitPlanted?: number | null;
}

export interface DerivedRealFields {
  bibitOrdered: string | null;
  stdRit: number | null;
  ritPlanted: number | null;
}

export function deriveMasterRealFields(
  input: RealDerivationInput,
  orderSpek: string | null | undefined,
  listSpek: string | null | undefined,
  spekCapMap: Map<string, SulamSpekCap>
): DerivedRealFields {
  const validOrderSpek = isValidSulamSpekName(orderSpek) ? orderSpek!.trim() : null;
  const validListSpek = isValidSulamSpekName(listSpek) ? listSpek!.trim() : null;
  const validStoredSpek = isValidSulamSpekName(input.bibitOrdered) ? input.bibitOrdered!.trim() : null;
  const bibitOrdered = validStoredSpek || validOrderSpek || validListSpek || null;

  let stdRit: number | null = null;
  if (bibitOrdered) {
    const cap = findSpekCapacity(spekCapMap, bibitOrdered);
    if (cap.cd > 0) stdRit = cap.cd;
  }
  if (stdRit === null && input.stdRit && input.stdRit > 0) {
    stdRit = Math.round(input.stdRit);
  }

  const hasilBtg = Math.max(0, Math.round(input.hasilBtg ?? 0));
  const hasilHa = input.hasilHa && input.hasilHa > 0 ? input.hasilHa : null;

  let ritPlanted: number | null = null;
  if (input.explicitRitPlanted !== undefined && input.explicitRitPlanted !== null && input.explicitRitPlanted > 0) {
    ritPlanted = Math.round(input.explicitRitPlanted);
  } else if (stdRit && stdRit > 0 && hasilBtg > 0) {
    ritPlanted = Math.ceil(hasilBtg / stdRit);
  } else if (stdRit && stdRit > 0 && hasilHa) {
    ritPlanted = Math.ceil((hasilHa * 73423) / stdRit);
  } else if (input.ritPlanted !== null && input.ritPlanted !== undefined && input.ritPlanted > 0) {
    ritPlanted = Math.round(input.ritPlanted);
  }

  return {
    bibitOrdered,
    stdRit,
    ritPlanted,
  };
}

/**
 * Recompute stored derived fields on MasterDataOrderSulam, MasterDataDropBibitSulam, and
 * MasterDataRealSulam from authoritative Order + Spek tables, then rebuild ListSulam.
 */
export async function syncAllSulamData(): Promise<{ syncedCount: number }> {
  const [orders, speks, drops, reals] = await Promise.all([
    prisma.masterDataOrderSulam.findMany({
      orderBy: [{ tanggalOrder: 'desc' }, { id: 'desc' }],
    }),
    prisma.masterSpekBibitSulam.findMany({
      select: { spekBBSulamBtg: true, cd: true, fuso: true },
    }),
    prisma.masterDataDropBibitSulam.findMany(),
    prisma.masterDataRealSulam.findMany(),
  ]);

  const spekCapMap = buildSpekCapMap(speks);
  const orderMap = buildLatestOrderLookupMap(orders);
  const orderByIdMap = new Map(orders.map((o) => [o.id, o]));
  const ordersByLokMap = new Map<string, (typeof orders)[number][]>();
  for (const ord of orders) {
    const lok = ord.lokasi.trim().toUpperCase();
    if (!lok) continue;
    if (!ordersByLokMap.has(lok)) ordersByLokMap.set(lok, []);
    ordersByLokMap.get(lok)!.push(ord);
  }

  const toOrderLookupInfo = (ord: (typeof orders)[number]): OrderLookupInfo => ({
    spekBibit: isValidSulamSpekName(ord.spekBibit) ? ord.spekBibit!.trim() : null,
    tanggalOrder: ord.tanggalOrder ?? null,
    wilayah: normalizeSulamWilayah(ord.wilayah) || null,
  });

  const orderUpdates: Array<{ id: number; jumlah: number; wilayah: string | null }> = [];
  for (const ord of orders) {
    const normWil = ord.wilayah ? normalizeSulamWilayah(ord.wilayah) || null : null;
    let nextJumlah = ord.jumlah;
    if ((ord.jumlah ?? 0) <= 0 && (ord.rit ?? 0) > 0 && isValidSulamSpekName(ord.spekBibit)) {
      const { cd } = findSpekCapacity(spekCapMap, ord.spekBibit);
      nextJumlah = Math.round(ord.rit * cd);
    }
    if (nextJumlah !== ord.jumlah || normWil !== ord.wilayah) {
      orderUpdates.push({ id: ord.id, jumlah: nextJumlah, wilayah: normWil });
    }
  }

  const dropUpdates: Array<{ id: number; data: DerivedDropFields }> = [];
  for (const d of drops) {
    const lok = d.lokasi.trim().toUpperCase();
    const explicitOrder = d.orderId ? orderByIdMap.get(d.orderId) : undefined;
    let matchedOrder: OrderLookupInfo | undefined;
    if (explicitOrder) {
      matchedOrder = toOrderLookupInfo(explicitOrder);
    } else if (isValidSulamSpekName(d.bibitOrdered)) {
      const targetNorm = normalizeSpekBibitLabel(d.bibitOrdered).toLowerCase();
      const lokOrds = ordersByLokMap.get(lok) || [];
      const specOrd = lokOrds.find(
        (o) => normalizeSpekBibitLabel(o.spekBibit).toLowerCase() === targetNorm
      );
      matchedOrder = specOrd ? toOrderLookupInfo(specOrd) : undefined;
    } else {
      matchedOrder = orderMap.get(lok);
    }
    const derived = deriveMasterDropFields(
      {
        hasilHa: d.hasilHa,
        hasilBtg: d.hasilBtg,
        tanggal: d.tanggal,
        bibitOrdered: d.bibitOrdered,
        stdRit: d.stdRit,
        jumlahRit: d.jumlahRit,
        tanggalOrder: d.tanggalOrder,
        statusDrop: d.statusDrop,
      },
      matchedOrder,
      spekCapMap
    );

    const prevOrdTime = d.tanggalOrder ? d.tanggalOrder.getTime() : null;
    const nextOrdTime = derived.tanggalOrder ? derived.tanggalOrder.getTime() : null;
    if (
      derived.bibitOrdered !== d.bibitOrdered ||
      derived.stdRit !== d.stdRit ||
      derived.jumlahRit !== d.jumlahRit ||
      prevOrdTime !== nextOrdTime ||
      derived.statusDrop !== d.statusDrop
    ) {
      dropUpdates.push({ id: d.id, data: derived });
    }
  }

  const realUpdates: Array<{ id: number; data: DerivedRealFields }> = [];
  for (const r of reals) {
    const lok = r.lokasi.trim().toUpperCase();
    const explicitOrder = r.orderId ? orderByIdMap.get(r.orderId) : undefined;
    const matchedOrder = explicitOrder
      ? {
          spekBibit: isValidSulamSpekName(explicitOrder.spekBibit) ? explicitOrder.spekBibit!.trim() : null,
          tanggalOrder: explicitOrder.tanggalOrder ?? null,
          wilayah: normalizeSulamWilayah(explicitOrder.wilayah) || null,
        }
      : orderMap.get(lok);
    const derived = deriveMasterRealFields(
      {
        hasilHa: r.hasilHa,
        hasilBtg: r.hasilBtg,
        bibitOrdered: r.bibitOrdered,
        stdRit: r.stdRit,
        ritPlanted: r.ritPlanted,
      },
      matchedOrder?.spekBibit,
      null,
      spekCapMap
    );

    if (
      derived.bibitOrdered !== r.bibitOrdered ||
      derived.stdRit !== r.stdRit ||
      derived.ritPlanted !== r.ritPlanted
    ) {
      realUpdates.push({ id: r.id, data: derived });
    }
  }

  if (orderUpdates.length > 0 || dropUpdates.length > 0 || realUpdates.length > 0) {
    await prisma.$transaction(
      async (tx) => {
        for (const u of orderUpdates) {
          await tx.masterDataOrderSulam.update({
            where: { id: u.id },
            data: { jumlah: u.jumlah, wilayah: u.wilayah },
          });
        }
        for (const u of dropUpdates) {
          await tx.masterDataDropBibitSulam.update({
            where: { id: u.id },
            data: u.data,
          });
        }
        for (const u of realUpdates) {
          await tx.masterDataRealSulam.update({
            where: { id: u.id },
            data: u.data,
          });
        }
      },
      { timeout: 60000 }
    );
  }

  return syncListSulamTable();
}
