import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { formatSulamClassLabel, normalizeSpekBibitLabel } from '@/lib/sulamClassOptions';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const lokasiParam = searchParams.get('lokasi');

    // Jika dipanggil untuk mengambil seluruh daftar lokasi untuk dropdown
    if (!lokasiParam) {
      const [statusLokasi, listSulam, spekBibit, allOrders, allDrops, allReals, allTikets] = await Promise.all([
        prisma.masterStatusLokasi.findMany({
          select: { lokasi: true, strucPlant: true, status: true },
          orderBy: { lokasi: 'asc' },
        }),
        prisma.listSulam.findMany({
          select: { lokasi: true, wilayah: true, spekBibit: true, tglFMax: true },
        }),
        prisma.masterSpekBibitSulam.findMany({
          orderBy: { spekBBSulamBtg: 'asc' },
        }),
        prisma.masterDataOrderSulam.findMany({
          select: { lokasi: true, tanggalOrder: true, rit: true, spekBibit: true },
          orderBy: [{ tanggalOrder: 'desc' }, { id: 'desc' }],
        }),
        prisma.masterDataDropBibitSulam.findMany({
          where: { statusDrop: 'V' },
          select: { lokasi: true, jumlahRit: true, hasilBtg: true, stdRit: true, bibitOrdered: true },
          orderBy: [{ tanggal: 'desc' }, { id: 'desc' }],
        }),
        prisma.masterDataRealSulam.findMany({
          select: { lokasi: true, hasilBtg: true, ritPlanted: true, stdRit: true },
        }),
        prisma.formTiketOrderSulam.findMany({
          select: { lokasi: true, ritCD: true, ritFuso: true, createdAt: true },
          orderBy: [{ id: 'desc' }],
        }),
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
      for (const ord of allOrders) {
        const k = ord.lokasi.trim().toUpperCase();
        if (!orderSummaryMap.has(k)) {
          orderSummaryMap.set(k, {
            date: ord.tanggalOrder ?? null,
            rit: ord.rit || 0,
            spek: ord.spekBibit || null,
          });
        }
      }
      for (const tkt of allTikets) {
        const k = tkt.lokasi.trim().toUpperCase();
        const tktDate = tkt.createdAt ?? null;
        const prev = orderSummaryMap.get(k);
        if (!prev || (tktDate && (!prev.date || tktDate.getTime() > prev.date.getTime()))) {
          orderSummaryMap.set(k, {
            date: tktDate,
            rit: (tkt.ritCD || 0) + (tkt.ritFuso || 0),
            spek: prev?.spek || null,
          });
        }
      }

      const dropSummaryMap = new Map<
        string,
        { ritTotal: number; btgTotal: number; spek: string | null; stdRit: number }
      >();
      for (const drp of allDrops) {
        const k = drp.lokasi.trim().toUpperCase();
        const prev = dropSummaryMap.get(k) || {
          ritTotal: 0,
          btgTotal: 0,
          spek: drp.bibitOrdered || null,
          stdRit: drp.stdRit || getCd(drp.bibitOrdered),
        };
        const rit = drp.jumlahRit || 0;
        const std = drp.stdRit || prev.stdRit || 2000;
        const btg = drp.hasilBtg && drp.hasilBtg > 0 ? drp.hasilBtg : rit * std;
        prev.ritTotal += rit;
        prev.btgTotal += btg;
        if (!prev.spek && drp.bibitOrdered) prev.spek = drp.bibitOrdered;
        dropSummaryMap.set(k, prev);
      }

      const realSummaryMap = new Map<string, number>();
      for (const rel of allReals) {
        const k = rel.lokasi.trim().toUpperCase();
        const btg = rel.hasilBtg && rel.hasilBtg > 0 ? rel.hasilBtg : (rel.ritPlanted || 0) * (rel.stdRit || 2000);
        realSummaryMap.set(k, (realSummaryMap.get(k) || 0) + btg);
      }

      const lokasiMap = new Map<
        string,
        {
          lokasi: string;
          wilayah: string | null;
          lastOrderDate: string | null;
          lastOrderRit: number | null;
          dropRitTotal: number;
          dropBtgTotal: number;
          dropSpek: string | null;
          dropStdRit: number;
          realBtgTotal: number;
          saldoBibitBtg: number;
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
          dropRitTotal: drpInfo?.ritTotal || 0,
          dropBtgTotal,
          dropSpek: drpInfo?.spek || ordInfo?.spek || null,
          dropStdRit: drpInfo?.stdRit || getCd(ordInfo?.spek),
          realBtgTotal,
          saldoBibitBtg: Math.max(0, dropBtgTotal - realBtgTotal),
        };
      };

      for (const s of statusLokasi) {
        const lok = s.lokasi.trim().toUpperCase();
        lokasiMap.set(lok, buildEntry(lok, s.strucPlant ? s.strucPlant.trim().toUpperCase() : null));
      }
      for (const l of listSulam) {
        const k = l.lokasi.trim().toUpperCase();
        if (!lokasiMap.has(k)) {
          lokasiMap.set(k, buildEntry(k, l.wilayah ? l.wilayah.trim().toUpperCase() : null));
        }
      }

      return NextResponse.json({
        success: true,
        lokasiList: Array.from(lokasiMap.values()).sort((a, b) => a.lokasi.localeCompare(b.lokasi)),
        spekBibitList: spekBibit,
      });
    }

    const cleanLokasi = lokasiParam.trim().toUpperCase();

    // Ambil data dari MasterStatusLokasi, ListSulam, MasterDataOrderSulam, Drop, Real, Tiket, dan Spek
    const [statusLokasi, listSulam, latestOrder, latestTicket, allSpek, dropRows, realRows] = await Promise.all([
      prisma.masterStatusLokasi.findFirst({
        where: { lokasi: cleanLokasi },
      }),
      prisma.listSulam.findFirst({
        where: { lokasi: cleanLokasi },
      }),
      prisma.masterDataOrderSulam.findFirst({
        where: { lokasi: cleanLokasi },
        orderBy: [{ tanggalOrder: 'desc' }, { id: 'desc' }],
      }),
      prisma.formTiketOrderSulam.findFirst({
        where: { lokasi: cleanLokasi },
        orderBy: [{ id: 'desc' }],
      }),
      prisma.masterSpekBibitSulam.findMany({}),
      prisma.masterDataDropBibitSulam.findMany({
        where: { lokasi: cleanLokasi, statusDrop: 'V' },
        orderBy: [{ tanggal: 'desc' }, { id: 'desc' }],
      }),
      prisma.masterDataRealSulam.findMany({
        where: { lokasi: cleanLokasi },
      }),
    ]);

    const wilayah = statusLokasi?.strucPlant || listSulam?.wilayah || null;
    const tglFMax = listSulam?.tglFMax || null;

    let usia: number | null = statusLokasi?.umurFProd ?? listSulam?.umurForcing ?? null;
    if (usia === null) {
      const tglFProdDate = statusLokasi?.forcingGabungan || statusLokasi?.forcing2027 || statusLokasi?.forcingProd2026 || listSulam?.tglFMax;
      if (tglFProdDate) {
        const today = new Date();
        const diffMs = today.getTime() - new Date(tglFProdDate).getTime();
        const diffDays = diffMs / (1000 * 60 * 60 * 24);
        usia = Math.round(diffDays / 30.4);
      }
    }
    const usiaDetailStr = usia !== null && usia !== undefined ? `${usia} Bulan` : '-';

    const jenisBibit = statusLokasi?.jenis || listSulam?.jenisBibit || null;
    const spekBB = listSulam?.spekBibit || latestOrder?.spekBibit || null;
    const formattedKelasBibit = spekBB && spekBB.trim() !== '-'
      ? formatSulamClassLabel(jenisBibit, spekBB)
      : null;
    const spekLower = (spekBB || '').toLowerCase();
    const keterangan = spekLower.includes('pangkas 60')
      ? 'Pangkas 60'
      : spekLower.includes('panjang')
      ? 'Tanpa Pangkas (Panjang)'
      : 'Pangkas Produksi';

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

    const dropRitTotal = dropRows.reduce((acc, d) => acc + (d.jumlahRit || 0), 0);
    const dropSpek = dropRows[0]?.bibitOrdered || spekBB || null;
    const dropStdRit = dropRows[0]?.stdRit || stdRitCD || 2000;
    const dropBtgTotal = dropRows.reduce(
      (acc, d) => acc + (d.hasilBtg && d.hasilBtg > 0 ? d.hasilBtg : (d.jumlahRit || 0) * (d.stdRit || dropStdRit)),
      0
    );
    const realBtgTotal = realRows.reduce(
      (acc, r) => acc + (r.hasilBtg && r.hasilBtg > 0 ? r.hasilBtg : (r.ritPlanted || 0) * (r.stdRit || dropStdRit)),
      0
    );
    const saldoBibitBtg = Math.max(0, dropBtgTotal - realBtgTotal);

    const masterOrderDate = latestOrder?.tanggalOrder ?? null;
    const ticketDate = latestTicket?.createdAt ?? null;
    const useTicketAsLatest = Boolean(
      ticketDate && (!masterOrderDate || ticketDate.getTime() > masterOrderDate.getTime())
    );
    const lastOrderDate = useTicketAsLatest ? ticketDate : masterOrderDate;
    const lastOrderRit = useTicketAsLatest
      ? (latestTicket?.ritCD || 0) + (latestTicket?.ritFuso || 0)
      : latestOrder
      ? latestOrder.rit || 0
      : null;

    return NextResponse.json({
      success: true,
      data: {
        lokasi: cleanLokasi,
        wilayah,
        jenisBibit,
        tanggalForcingMax: tglFMax ? new Date(tglFMax).toISOString().slice(0, 10) : null,
        usia,
        usiaDisplay: usiaDetailStr,
        kelasBibit: spekBB || 'No. 0+ Panjang',
        formattedKelasBibit,
        spekBB,
        keterangan,
        ritCD: listSulam?.permintaanRit || latestOrder?.rit || 0,
        ritFuso: 0,
        permintaanRitaseBtg: listSulam?.permintaanJumlah || latestOrder?.jumlah || 0,
        stdRitCD,
        stdRitFuso,
        lastOrderDate: lastOrderDate ? new Date(lastOrderDate).toISOString() : null,
        lastOrderRit,
        dropRitTotal,
        dropBtgTotal,
        dropSpek,
        dropStdRit,
        realBtgTotal,
        saldoBibitBtg,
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
