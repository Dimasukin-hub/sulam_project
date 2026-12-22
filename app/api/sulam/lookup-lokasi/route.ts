import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAuthenticatedUser } from '@/lib/auth';
import {
  computeMonthsFromTodayWib,
  formatSulamClassLabel,
  normalizeSpekBibitLabel,
  resolveMaxForcingDate,
} from '@/lib/sulamClassOptions';
import { computeListSulamRows } from '@/lib/listSulamCalculator';
import { parseSulamTicketItems } from '@/lib/sulamTicketItems';
import { getLockedActorWilayah } from '@/lib/sulamFormSync';
import { parseElItemsJson, parseElLocations } from '@/lib/sulamExceptionHelper';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const auth = await requireAuthenticatedUser(request);
  if (!auth.user) return auth.response;

  try {
    const { searchParams } = new URL(request.url);
    const lokasiParam = searchParams.get('lokasi');
    const { lockedWilayah } = await getLockedActorWilayah(request);

    // Jika dipanggil untuk mengambil seluruh daftar lokasi & ringkasan order/drop per spek
    if (!lokasiParam) {
      const [statusLokasi, listSulam, spekBibit, allOrders, allDrops, allReals, allTikets, allElRows] = await Promise.all([
        prisma.masterStatusLokasi.findMany({
          select: {
            lokasi: true,
            strucPlant: true,
            status: true,
            statusLengkap: true,
            umurFProd: true,
            forcingStd: true,
            forcingProd2026: true,
          },
          orderBy: { lokasi: 'asc' },
        }),
        prisma.listSulam.findMany({
          select: { lokasi: true, wilayah: true, spekBibit: true, tglFMax: true },
        }),
        prisma.masterSpekBibitSulam.findMany({
          orderBy: { spekBBSulamBtg: 'asc' },
        }),
        prisma.masterDataOrderSulam.findMany({
          select: { id: true, lokasi: true, tanggalOrder: true, rit: true, spekBibit: true },
          orderBy: [{ tanggalOrder: 'desc' }, { id: 'desc' }],
        }),
        prisma.masterDataDropBibitSulam.findMany({
          where: { statusDrop: 'V' },
          select: { id: true, lokasi: true, orderId: true, jumlahRit: true, hasilBtg: true, stdRit: true, bibitOrdered: true, tanggal: true },
          orderBy: [{ tanggal: 'desc' }, { id: 'desc' }],
        }),
        prisma.masterDataRealSulam.findMany({
          select: { id: true, lokasi: true, orderId: true, hasilBtg: true, ritPlanted: true, stdRit: true, bibitOrdered: true },
        }),
        prisma.formTiketOrderSulam.findMany({
          where: { status: { not: 'DITOLAK' } },
          select: {
            lokasi: true,
            ritCD: true,
            ritFuso: true,
            kelasBibit: true,
            itemsJson: true,
            exceptionLetterId: true,
            exceptionLetterNo: true,
            createdAt: true,
          } as any,
          orderBy: [{ id: 'desc' }],
        }),
        prisma.formExceptionLetterSulam
          ? prisma.formExceptionLetterSulam.findMany({
              where: { status: { not: 'DITOLAK' } },
              orderBy: [{ id: 'desc' }],
            })
          : Promise.resolve([]),
      ]);

      const spekCdMap = new Map<string, number>();
      for (const sp of spekBibit) {
        spekCdMap.set(sp.spekBBSulamBtg.trim().toLowerCase(), sp.cd || 2000);
      }
      const getCd = (spekName?: string | null) => {
        if (!spekName) return 2000;
        const norm = normalizeSpekBibitLabel(spekName).toLowerCase();
        return spekCdMap.get(spekName.trim().toLowerCase()) || spekCdMap.get(norm) || 2000;
      };

      const orderSummaryMap = new Map<string, { date: Date | null; rit: number; spek: string | null }>();
      const orderedSpeksMap = new Map<string, Set<string>>();
      for (const ord of allOrders) {
        const k = ord.lokasi.trim().toUpperCase();
        const normSpek = normalizeSpekBibitLabel(ord.spekBibit);
        if (normSpek !== '-') {
          if (!orderedSpeksMap.has(k)) orderedSpeksMap.set(k, new Set());
          orderedSpeksMap.get(k)!.add(normSpek);
        }
        if (!orderSummaryMap.has(k)) {
          orderSummaryMap.set(k, {
            date: ord.tanggalOrder ?? null,
            rit: ord.rit || 0,
            spek: ord.spekBibit || null,
          });
        }
      }
      for (const tkt of allTikets as any[]) {
        const tktDate = tkt.createdAt ?? null;
        for (const item of parseSulamTicketItems(tkt)) {
          const k = item.lokasi.trim().toUpperCase();
          if (!k) continue;
          const prev = orderSummaryMap.get(k);
          if (!prev || (tktDate && (!prev.date || tktDate.getTime() > prev.date.getTime()))) {
            orderSummaryMap.set(k, {
              date: tktDate,
              rit: (item.ritCD || 0) + (item.ritFuso || 0),
              spek: item.kelasBibit || prev?.spek || null,
            });
          }
        }
      }

      const droppedSpeksMap = new Map<string, Set<string>>();
      const dropSummaryMap = new Map<
        string,
        { ritTotal: number; btgTotal: number; spek: string | null; stdRit: number; lastDate: Date | null }
      >();
      for (const drp of allDrops) {
        const k = drp.lokasi.trim().toUpperCase();
        const normSpek = normalizeSpekBibitLabel(drp.bibitOrdered);
        if (normSpek !== '-') {
          if (!droppedSpeksMap.has(k)) droppedSpeksMap.set(k, new Set());
          droppedSpeksMap.get(k)!.add(normSpek);
        }
        const prev = dropSummaryMap.get(k) || {
          ritTotal: 0,
          btgTotal: 0,
          spek: drp.bibitOrdered || null,
          stdRit: drp.stdRit || getCd(drp.bibitOrdered),
          lastDate: drp.tanggal ?? null,
        };
        const rit = drp.jumlahRit || 0;
        const std = drp.stdRit || prev.stdRit || 2000;
        const btg = drp.hasilBtg && drp.hasilBtg > 0 ? drp.hasilBtg : Math.round(rit * std);
        prev.ritTotal = Number((prev.ritTotal + rit).toFixed(2));
        prev.btgTotal += btg;
        if (!prev.spek && drp.bibitOrdered) prev.spek = drp.bibitOrdered;
        if (drp.tanggal && (!prev.lastDate || drp.tanggal.getTime() > prev.lastDate.getTime())) {
          prev.lastDate = drp.tanggal;
        }
        dropSummaryMap.set(k, prev);
      }

      const realSummaryMap = new Map<string, number>();
      for (const rel of allReals) {
        const k = rel.lokasi.trim().toUpperCase();
        const btg = rel.hasilBtg && rel.hasilBtg > 0 ? rel.hasilBtg : Math.round((rel.ritPlanted || 0) * (rel.stdRit || 2000));
        realSummaryMap.set(k, (realSummaryMap.get(k) || 0) + btg);
      }

      const lokasiMap = new Map<
        string,
        {
          lokasi: string;
          wilayah: string | null;
          lastOrderDate: string | null;
          lastOrderRit: number | null;
          lastDropDate: string | null;
          dropRitTotal: number;
          dropBtgTotal: number;
          dropSpek: string | null;
          dropStdRit: number;
          realBtgTotal: number;
          saldoBibitBtg: number;
          orderedSpeks: string[];
          droppedSpeks: string[];
        }
      >();

      const buildEntry = (lok: string, wil: string | null) => {
        const ordInfo = orderSummaryMap.get(lok);
        const drpInfo = dropSummaryMap.get(lok);
        const realBtgTotal = realSummaryMap.get(lok) || 0;
        const dropBtgTotal = drpInfo?.btgTotal || 0;
        return {
          lokasi: lok,
          wilayah: wil,
          lastOrderDate: ordInfo?.date ? ordInfo.date.toISOString() : null,
          lastOrderRit: ordInfo ? ordInfo.rit : null,
          lastDropDate: drpInfo?.lastDate ? drpInfo.lastDate.toISOString() : null,
          dropRitTotal: drpInfo?.ritTotal || 0,
          dropBtgTotal,
          dropSpek: drpInfo?.spek || ordInfo?.spek || null,
          dropStdRit: drpInfo?.stdRit || getCd(ordInfo?.spek),
          realBtgTotal,
          saldoBibitBtg: Math.max(0, dropBtgTotal - realBtgTotal),
          orderedSpeks: Array.from(orderedSpeksMap.get(lok) || []),
          droppedSpeks: Array.from(droppedSpeksMap.get(lok) || []),
        };
      };

      const statusUsiaMap = new Map<string, number | null>();
      for (const s of statusLokasi) {
        const lok = s.lokasi.trim().toUpperCase();
        lokasiMap.set(lok, buildEntry(lok, s.strucPlant ? s.strucPlant.trim().toUpperCase() : null));
        const dynUsia =
          computeMonthsFromTodayWib(resolveMaxForcingDate(s.forcingStd, s.forcingProd2026)) ??
          s.umurFProd ??
          null;
        statusUsiaMap.set(
          lok,
          dynUsia !== null && Number.isFinite(Number(dynUsia)) ? Math.round(Number(dynUsia)) : null
        );
      }
      for (const l of listSulam) {
        const k = l.lokasi.trim().toUpperCase();
        if (!lokasiMap.has(k)) {
          lokasiMap.set(k, buildEntry(k, l.wilayah ? l.wilayah.trim().toUpperCase() : null));
        }
      }
      for (const [lok, entry] of lokasiMap.entries()) {
        (entry as any).umurForcing = statusUsiaMap.get(lok) ?? null;
      }

      const allSorted = Array.from(lokasiMap.values()).sort((a, b) => a.lokasi.localeCompare(b.lokasi));
      const filteredSorted = lockedWilayah
        ? allSorted.filter((entry) => String(entry.wilayah || '').trim().toUpperCase() === lockedWilayah)
        : allSorted;

      const usedElIds = new Set<number>();
      const usedElNos = new Set<string>();
      for (const tkt of allTikets as any[]) {
        if (tkt.exceptionLetterId) usedElIds.add(Number(tkt.exceptionLetterId));
        if (tkt.exceptionLetterNo) {
          for (const token of String(tkt.exceptionLetterNo).split(/[,;\s]+/)) {
            const cleanNo = token.trim().toUpperCase();
            if (cleanNo) usedElNos.add(cleanNo);
          }
        }
      }

      const approvedElMap: Record<string, { id: number; nomorEl: string; approvedAt: string | null }> = {};
      const pendingElMap: Record<string, { id: number; nomorEl: string; status: string }> = {};
      const pendingApprovedElSlots: any[] = [];
      const seenPendingApprovedLok = new Set<string>();

      for (const elRow of allElRows) {
        const elItems = parseElItemsJson(elRow);
        const locs = Array.from(
          new Set([
            ...parseElLocations(elRow.lokasi),
            ...elItems.map((it) => it.lokasi),
          ])
        );
        const st = String(elRow.status || '').toUpperCase();
        const isElAlreadyOrdered =
          usedElIds.has(elRow.id) ||
          usedElNos.has(String(elRow.nomorEl || '').trim().toUpperCase());

        for (const lok of locs) {
          if (st === 'APPROVED') {
            if (!approvedElMap[lok]) {
              approvedElMap[lok] = {
                id: elRow.id,
                nomorEl: elRow.nomorEl,
                approvedAt: elRow.approvedAt ? new Date(elRow.approvedAt).toISOString() : null,
              };
            }
            if (!isElAlreadyOrdered && !seenPendingApprovedLok.has(lok)) {
              const lokEntry = lokasiMap.get(lok);
              if (!lokEntry) continue;
              const matchedItem = elItems.find((it) => it.lokasi === lok);
              const itemWil = (matchedItem?.wilayah || lokEntry.wilayah || '').trim().toUpperCase();
              if (lockedWilayah && itemWil !== lockedWilayah) continue;

              const rawUsia =
                statusUsiaMap.get(lok) ??
                (matchedItem?.usia !== null && matchedItem?.usia !== undefined
                  ? Math.round(Number(matchedItem.usia))
                  : null);
              seenPendingApprovedLok.add(lok);
              pendingApprovedElSlots.push({
                lokasi: lok,
                wilayah: itemWil,
                usia: rawUsia,
                kelasBibit: matchedItem?.kelasBibit || '',
                ritCD: matchedItem?.ritCD ?? 0,
                lastOrderDate: lokEntry.lastOrderDate,
                lastOrderRit: lokEntry.lastOrderRit,
                lastDropDate: lokEntry.lastDropDate,
                dropRitTotal: lokEntry.dropRitTotal,
                orderedSpeks: lokEntry.orderedSpeks,
                droppedSpeks: lokEntry.droppedSpeks,
                approvedEl: {
                  id: elRow.id,
                  nomorEl: elRow.nomorEl,
                  lokasi: lok,
                  approvedAt: elRow.approvedAt ? new Date(elRow.approvedAt).toISOString() : null,
                },
              });
            }
          } else if (st !== 'DITOLAK') {
            if (!pendingElMap[lok]) {
              pendingElMap[lok] = {
                id: elRow.id,
                nomorEl: elRow.nomorEl,
                status: elRow.status,
              };
            }
          }
        }
      }

      return NextResponse.json({
        success: true,
        lokasiList: filteredSorted,
        spekBibitList: spekBibit,
        lockedWilayah,
        approvedElMap,
        pendingElMap,
        pendingApprovedElSlots,
      });
    }

    const cleanLokasi = lokasiParam.trim().toUpperCase();

    const [statusLokasi, listSulamRows, orders, candidateTickets, allSpek, dropRows, realRows, calcRes, matchingElRows] = await Promise.all([
      prisma.masterStatusLokasi.findFirst({
        where: { lokasi: cleanLokasi },
      }),
      prisma.listSulam.findMany({
        where: { lokasi: cleanLokasi },
        orderBy: [{ tglOrder: 'desc' }, { id: 'desc' }],
      }),
      prisma.masterDataOrderSulam.findMany({
        where: { lokasi: cleanLokasi },
        orderBy: [{ tanggalOrder: 'desc' }, { id: 'desc' }],
      }),
      prisma.formTiketOrderSulam.findMany({
        where: {
          status: { not: 'DITOLAK' },
          OR: [{ lokasi: cleanLokasi }, { lokasi: { contains: cleanLokasi } }],
        },
        orderBy: [{ id: 'desc' }],
        take: 25,
      }),
      prisma.masterSpekBibitSulam.findMany({}),
      prisma.masterDataDropBibitSulam.findMany({
        where: { lokasi: cleanLokasi, statusDrop: 'V' },
        orderBy: [{ tanggal: 'desc' }, { id: 'desc' }],
      }),
      prisma.masterDataRealSulam.findMany({
        where: { lokasi: cleanLokasi },
        orderBy: [{ tanggal: 'desc' }, { id: 'desc' }],
      }),
      computeListSulamRows(),
      prisma.formExceptionLetterSulam
        ? prisma.formExceptionLetterSulam.findMany({
            where: {
              status: { not: 'DITOLAK' },
              lokasi: { contains: cleanLokasi, mode: 'insensitive' },
            },
            orderBy: [{ id: 'desc' }],
          })
        : Promise.resolve([]),
    ]);
    const listSulam = listSulamRows[0] || null;

    const latestOrder = orders[0] || null;
    const rawWilayah = statusLokasi?.strucPlant || latestOrder?.wilayah || listSulam?.wilayah || null;
    const normalizedWil = rawWilayah ? rawWilayah.trim().toUpperCase() : null;
    if (lockedWilayah && normalizedWil && normalizedWil !== lockedWilayah) {
      return NextResponse.json(
        {
          success: false,
          message: `Akses ditolak. Akun Anda bertugas di wilayah ${lockedWilayah}, sedangkan lokasi ${cleanLokasi} berada di ${normalizedWil}.`,
        },
        { status: 403 }
      );
    }
    const wilayah = normalizedWil || lockedWilayah || null;
    const tglFMax = listSulam?.tglFMax || null;

    let usia: number | null =
      computeMonthsFromTodayWib(
        resolveMaxForcingDate(statusLokasi?.forcingStd, statusLokasi?.forcingProd2026)
      ) ??
      statusLokasi?.umurFProd ??
      listSulam?.umurForcing ??
      null;
    const usiaRounded = usia !== null && usia !== undefined ? Math.round(usia) : null;
    const usiaDetailStr = usiaRounded !== null ? String(usiaRounded) : '';

    const jenisBibit = statusLokasi?.jenis || listSulam?.jenisBibit || null;
    const spekBB = latestOrder?.spekBibit || listSulam?.spekBibit || null;
    const formattedKelasBibit = spekBB && spekBB.trim() !== '-'
      ? formatSulamClassLabel(jenisBibit, spekBB)
      : null;

    let stdRitCD = 0;
    let stdRitFuso = 0;
    if (spekBB) {
      const normalizedSpek = normalizeSpekBibitLabel(spekBB);
      const matchedSpek = allSpek.find(
        (s) =>
          s.spekBBSulamBtg.toLowerCase().trim() === spekBB.toLowerCase().trim() ||
          s.spekBBSulamBtg.toLowerCase().trim() === normalizedSpek.toLowerCase().trim()
      );
      if (matchedSpek) {
        stdRitCD = matchedSpek.cd;
        stdRitFuso = matchedSpek.fuso;
      }
    }

    const spekCdMap = new Map<string, number>();
    for (const sp of allSpek) {
      spekCdMap.set(sp.spekBBSulamBtg.trim().toLowerCase(), sp.cd || 2000);
    }
    const getCd = (spekName?: string | null) => {
      if (!spekName) return 2000;
      const norm = normalizeSpekBibitLabel(spekName).toLowerCase();
      return spekCdMap.get(spekName.trim().toLowerCase()) || spekCdMap.get(norm) || 2000;
    };

    const orderedSpeks = Array.from(
      new Set(
        orders
          .map((o) => normalizeSpekBibitLabel(o.spekBibit))
          .filter((s) => s && s !== '-')
      )
    );
    const droppedSpeks = Array.from(
      new Set(
        dropRows
          .map((d) => normalizeSpekBibitLabel(d.bibitOrdered))
          .filter((s) => s && s !== '-')
      )
    );

    // Per-order isolated drop/real rows from computeListSulamRows
    const locationCalculatedOrders = calcRes.allCalculatedRows
      .filter((r) => r.lokasi.trim().toUpperCase() === cleanLokasi && r.hasOrder)
      .map((r) => {
        const cdCap = getCd(r.spekBibit);
        const dropBtg = Math.round(r.dropReal * cdCap);
        const realBtg = Math.round(r.sulamReal * cdCap);
        return {
          orderId: r.orderId,
          spekBibit: r.spekBibit,
          tglOrder: r.tglOrder,
          permintaanRit: r.permintaanRit,
          dropReal: r.dropReal,
          sulamReal: r.sulamReal,
          dropBtgTotal: dropBtg,
          realBtgTotal: realBtg,
          saldoBibitBtg: Math.max(0, dropBtg - realBtg),
        };
      });

    // Per-spek summary for Form Drop & Form Realisasi saldo preview
    const spekSummaries: Record<
      string,
      {
        spek: string;
        latestOrderId: number | null;
        orderedRit: number;
        dropRitTotal: number;
        dropBtgTotal: number;
        realBtgTotal: number;
        saldoBibitBtg: number;
        stdRit: number;
      }
    > = {};

    for (const spName of new Set([...orderedSpeks, ...droppedSpeks])) {
      const matchingOrders = orders.filter(
        (o) => normalizeSpekBibitLabel(o.spekBibit).toLowerCase() === spName.toLowerCase()
      );
      const latestMatchOrder = matchingOrders[0] || null;
      const latestMatchCalc = latestMatchOrder
        ? locationCalculatedOrders.find((c) => c.orderId === latestMatchOrder.id)
        : null;

      const spDrops = dropRows.filter(
        (d) =>
          normalizeSpekBibitLabel(d.bibitOrdered).toLowerCase() === spName.toLowerCase() &&
          (!latestMatchOrder || !d.orderId || d.orderId === latestMatchOrder.id)
      );
      const spReals = realRows.filter(
        (r) =>
          normalizeSpekBibitLabel(r.bibitOrdered).toLowerCase() === spName.toLowerCase() &&
          (!latestMatchOrder || !r.orderId || r.orderId === latestMatchOrder.id)
      );
      const std = getCd(spName);
      const dropRitTotal = Number(spDrops.reduce((acc, d) => acc + (d.jumlahRit || 0), 0).toFixed(2));
      const dropBtgTotal = spDrops.reduce(
        (acc, d) => acc + (d.hasilBtg && d.hasilBtg > 0 ? d.hasilBtg : Math.round((d.jumlahRit || 0) * (d.stdRit || std))),
        0
      );
      const realBtgTotal = spReals.reduce(
        (acc, r) => acc + (r.hasilBtg && r.hasilBtg > 0 ? r.hasilBtg : Math.round((r.ritPlanted || 0) * (r.stdRit || std))),
        0
      );
      spekSummaries[spName] = {
        spek: spName,
        latestOrderId: latestMatchOrder?.id ?? null,
        orderedRit: latestMatchOrder?.rit ?? 0,
        dropRitTotal: latestMatchCalc ? latestMatchCalc.dropReal : dropRitTotal,
        dropBtgTotal,
        realBtgTotal,
        saldoBibitBtg: Math.max(0, dropBtgTotal - realBtgTotal),
        stdRit: std,
      };
    }

    // Use newest order's drops/reals as primary overview (instead of mixing previous orders at the same location)
    const primaryOrder = orders[0] || null;
    const primaryDrops = primaryOrder
      ? dropRows.filter(
          (d) =>
            d.orderId === primaryOrder.id ||
            (!d.orderId &&
              (!primaryOrder.tanggalOrder ||
                (d.tanggal && d.tanggal.getTime() >= primaryOrder.tanggalOrder.getTime())))
        )
      : dropRows;
    const primaryReals = primaryOrder
      ? realRows.filter(
          (r) =>
            r.orderId === primaryOrder.id ||
            (!r.orderId &&
              (!primaryOrder.tanggalOrder ||
                (r.tanggal && r.tanggal.getTime() >= primaryOrder.tanggalOrder.getTime())))
        )
      : realRows;

    const dropRitTotal = Number(primaryDrops.reduce((acc, d) => acc + (d.jumlahRit || 0), 0).toFixed(2));
    const latestDropDateRaw = primaryDrops.find((d) => Boolean(d.tanggal))?.tanggal ?? dropRows.find((d) => Boolean(d.tanggal))?.tanggal ?? null;
    const dropSpek = primaryDrops[0]?.bibitOrdered || spekBB || null;
    const dropStdRit = primaryDrops[0]?.stdRit || stdRitCD || 2000;
    const dropBtgTotal = primaryDrops.reduce(
      (acc, d) => acc + (d.hasilBtg && d.hasilBtg > 0 ? d.hasilBtg : Math.round((d.jumlahRit || 0) * (d.stdRit || dropStdRit))),
      0
    );
    const realBtgTotal = primaryReals.reduce(
      (acc, r) => acc + (r.hasilBtg && r.hasilBtg > 0 ? r.hasilBtg : Math.round((r.ritPlanted || 0) * (r.stdRit || dropStdRit))),
      0
    );
    const saldoBibitBtg = Math.max(0, dropBtgTotal - realBtgTotal);

    const matchedTicketRow = candidateTickets.find((tkt) =>
      parseSulamTicketItems(tkt).some((it) => it.lokasi === cleanLokasi)
    );
    const matchedTicketItem = matchedTicketRow
      ? parseSulamTicketItems(matchedTicketRow).find((it) => it.lokasi === cleanLokasi) || null
      : null;

    const masterOrderDate = latestOrder?.tanggalOrder ?? null;
    const ticketDate = matchedTicketRow?.createdAt ?? null;
    const useTicketAsLatest = Boolean(
      ticketDate && (!masterOrderDate || ticketDate.getTime() > masterOrderDate.getTime())
    );
    const lastOrderDate = useTicketAsLatest ? ticketDate : masterOrderDate;
    const lastOrderRit = useTicketAsLatest
      ? (matchedTicketItem?.ritCD || 0) + (matchedTicketItem?.ritFuso || 0)
      : latestOrder
      ? latestOrder.rit || 0
      : null;

    const matchingElsForLoc = matchingElRows.filter(
      (el) =>
        parseElLocations(el.lokasi).includes(cleanLokasi) ||
        parseElItemsJson(el).some((it) => it.lokasi === cleanLokasi)
    );
    const approvedEl = matchingElsForLoc.find((el) => String(el.status || '').toUpperCase() === 'APPROVED') || null;
    const pendingEl =
      matchingElsForLoc.find((el) => {
        const st = String(el.status || '').toUpperCase();
        return st !== 'APPROVED' && st !== 'DITOLAK';
      }) || null;

    return NextResponse.json({
      success: true,
      data: {
        lokasi: cleanLokasi,
        approvedEl: approvedEl ? { ...approvedEl, items: parseElItemsJson(approvedEl) } : null,
        pendingEl: pendingEl ? { id: pendingEl.id, nomorEl: pendingEl.nomorEl, status: pendingEl.status } : null,
        wilayah,
        jenisBibit,
        stsSaatIni: statusLokasi?.statusLengkap || null,
        tanggalForcingMax: tglFMax ? new Date(tglFMax).toISOString().slice(0, 10) : null,
        usia: usiaRounded,
        usiaDisplay: usiaDetailStr,
        kelasBibit: spekBB || 'No. 0+ Panjang',
        formattedKelasBibit,
        spekBB,
        keterangan: latestOrder?.keteranganMati || null,
        ritCD: latestOrder?.rit || 0,
        ritFuso: 0,
        permintaanRitaseBtg: latestOrder?.jumlah || 0,
        stdRitCD,
        stdRitFuso,
        lastOrderDate: lastOrderDate ? new Date(lastOrderDate).toISOString() : null,
        lastOrderRit,
        lastDropDate: latestDropDateRaw ? new Date(latestDropDateRaw).toISOString() : null,
        dropRitTotal,
        dropBtgTotal,
        dropSpek,
        dropStdRit,
        realBtgTotal,
        saldoBibitBtg,
        orderedSpeks,
        droppedSpeks,
        orders: locationCalculatedOrders,
        spekSummaries,
        listSulamDetailRows: calcRes.allCalculatedRows
          .filter((r) => r.lokasi.trim().toUpperCase() === cleanLokasi)
          .map((r) => {
            const dbRow = listSulamRows.find(
              (db) =>
                (r.orderId !== null && db.orderId === r.orderId) ||
                (r.orderId === null &&
                  db.orderId === null &&
                  String(db.spekBibit || '').trim().toLowerCase() === String(r.spekBibit || '').trim().toLowerCase())
            );
            return {
              orderId: dbRow?.orderId ?? r.orderId,
              wilayah: dbRow?.wilayah || r.wilayah || wilayah,
              stsSaatIni: dbRow?.stsSaatIni || r.stsSaatIni || statusLokasi?.statusLengkap || '-',
              jenisBibit: dbRow?.jenisBibit || r.jenisBibit || '-',
              kelasBibit: dbRow?.kelasBibit || r.kelasBibit || '-',
              umurForcing:
                dbRow?.umurForcing !== null && dbRow?.umurForcing !== undefined
                  ? String(dbRow.umurForcing)
                  : r.umurForcing,
              spekBibit: dbRow?.spekBibit || r.spekBibit || '-',
              permintaanRit: dbRow?.permintaanRit ?? r.permintaanRit ?? 0,
              dropReal: dbRow?.dropReal ?? r.dropReal ?? 0,
              sulamReal: dbRow?.sulamReal ?? r.sulamReal ?? 0,
              totalHasilBtg: r.totalHasilBtg ?? 0,
              tglOrder: dbRow?.tglOrder ? new Date(dbRow.tglOrder).toISOString() : r.tglOrder,
              namaPenginput: r.namaPenginput || '-',
              keteranganProses: dbRow?.keteranganProses || r.keteranganProses || '-',
              keteranganMati: dbRow?.keteranganMati || r.keteranganMati || '-',
              keteranganRitase: dbRow?.keteranganRitase || r.keteranganRitase || '-',
              dropDates: r.dropDates || [],
              realDates: r.realDates || [],
              dropDetails: r.dropDetails || [],
              realDetails: r.realDetails || [],
              transactionTimeline: r.transactionTimeline || [],
            };
          }),
      },
    });
  } catch (error: any) {
    console.error('Error in GET /api/sulam/lookup-lokasi:', error);
    return NextResponse.json(
      { success: false, message: 'Gagal mengambil referensi data sulam.' },
      { status: 500 }
    );
  }
}
