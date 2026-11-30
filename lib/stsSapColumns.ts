export type StsSapColType = 'string' | 'number' | 'date';

export interface StsSapColumnDef {
  key: string;
  header: string;
  type: StsSapColType;
  width?: number;
}

/**
 * 88 unique columns of Sts SAP (one duplicate "Populasi Standard Next 1" removed).
 * Single source of truth for DB import, UI table, Template Excel, and Export Excel.
 */
export const STS_SAP_COLUMNS: StsSapColumnDef[] = [
  { key: 'grpLvl03', header: 'Grp.Lvl 03', type: 'string', width: 14 },
  { key: 'plantationCode', header: 'Plantation code', type: 'string', width: 16 },
  { key: 'lokasi', header: 'Lokasi', type: 'string', width: 14 },
  { key: 'statusLokasi', header: 'Status lokasi', type: 'string', width: 16 },
  { key: 'deskripsi', header: 'Deskripsi', type: 'string', width: 28 },
  { key: 'tanggalPerubahanStatus', header: 'Tanggal perubahan status', type: 'date', width: 22 },
  { key: 'kodeZona', header: 'Kode Zona', type: 'string', width: 12 },
  { key: 'costCenter', header: 'Cost Center', type: 'string', width: 14 },
  { key: 'jenisTanaman', header: 'Jenis tanaman', type: 'string', width: 14 },
  { key: 'status', header: 'Status', type: 'string', width: 12 },
  { key: 'orderR', header: 'Order (R)', type: 'string', width: 14 },
  { key: 'grpLvl00', header: 'Grp.Lvl 00', type: 'string', width: 12 },
  { key: 'descLvl00', header: 'Desc.Lvl 00', type: 'string', width: 18 },
  { key: 'grpLvl01', header: 'Grp.Lvl 01', type: 'string', width: 12 },
  { key: 'descLvl01', header: 'Desc.Lvl 01', type: 'string', width: 20 },
  { key: 'grpLvl02', header: 'Grp.Lvl 02', type: 'string', width: 12 },
  { key: 'descLvl02', header: 'Desc.Lvl 02', type: 'string', width: 18 },
  { key: 'descLvl03', header: 'Desc.Lvl 03', type: 'string', width: 18 },
  { key: 'iconName', header: 'Icon name', type: 'string', width: 14 },
  { key: 'baseUnit', header: 'Base Unit', type: 'string', width: 12 },
  { key: 'sbtNextStatus2', header: 'SBT next status 2', type: 'string', width: 18 },
  { key: 'indicator', header: 'Indicator', type: 'string', width: 12 },
  { key: 'createdOn', header: 'Created On', type: 'date', width: 14 },
  { key: 'createdBy', header: 'Created By', type: 'string', width: 14 },
  { key: 'asset', header: 'Asset', type: 'string', width: 14 },
  { key: 'subNumber', header: 'Sub-number', type: 'string', width: 14 },
  { key: 'functionalLocation', header: 'Functional Location', type: 'string', width: 20 },
  { key: 'kodePlot', header: 'Kode plot', type: 'string', width: 12 },
  { key: 'poolHasilPanen', header: 'Pool Hasil Panen', type: 'string', width: 18 },
  { key: 'objectNumberOrder', header: 'Object Number Order', type: 'string', width: 20 },
  { key: 'wbsElement', header: 'WBS Element', type: 'string', width: 16 },
  { key: 'objectNumberWbsElem', header: 'Object Number WBS Elem', type: 'string', width: 22 },
  { key: 'transactionCurrencyBudget', header: 'Transaction Currency Budget', type: 'string', width: 24 },
  { key: 'capexBudget', header: 'Capex Budget', type: 'number', width: 15 },
  { key: 'availableBudget', header: 'Available Budget', type: 'number', width: 16 },
  { key: 'populasiStandard', header: 'Populasi standard', type: 'number', width: 18 },
  { key: 'populasiAwal', header: 'Populasi awal', type: 'number', width: 15 },
  { key: 'populasiAkhir', header: 'Populasi akhir', type: 'number', width: 15 },
  { key: 'populasiStandardNext1', header: 'Populasi Standard Next 1', type: 'number', width: 22 },
  { key: 'populasiAwalNext1', header: 'Populasi Awal Next 1', type: 'number', width: 20 },
  { key: 'populasiAkhirNext1', header: 'Populasi Akhir Next 1', type: 'number', width: 20 },
  { key: 'populasiAwalNext2', header: 'Populasi Awal Next 2', type: 'number', width: 20 },
  { key: 'populasiAkhirNext2', header: 'Populasi Akhir Next 2', type: 'number', width: 20 },
  { key: 'tanggalPersiapanSc', header: 'Tanggal Persiapan SC', type: 'date', width: 20 },
  { key: 'tanggalPersiapanSr', header: 'Tanggal Persiapan SR', type: 'date', width: 20 },
  { key: 'typeLokasi', header: 'Type Lokasi', type: 'string', width: 14 },
  { key: 'grpLvl04', header: 'Grp.Lvl 04', type: 'string', width: 12 },
  { key: 'descLvl04', header: 'Desc.Lvl 04', type: 'string', width: 18 },
  { key: 'grpLvl05', header: 'Grp.Lvl 05', type: 'string', width: 12 },
  { key: 'descLvl05', header: 'Desc.Lvl 05', type: 'string', width: 18 },
  { key: 'grpLvl06', header: 'Grp.Lvl 06', type: 'string', width: 12 },
  { key: 'descLvl06', header: 'Desc.Lvl 06', type: 'string', width: 18 },
  { key: 'grpLvl07', header: 'Grp.Lvl 07', type: 'string', width: 12 },
  { key: 'descLvl07', header: 'Desc.Lvl 07', type: 'string', width: 18 },
  { key: 'tanggalMulaiTanam', header: 'Tanggal mulai tanam', type: 'date', width: 20 },
  { key: 'tanggalMulaiPerawatan', header: 'Tanggal mulai perawatan', type: 'date', width: 22 },
  { key: 'kodeBibitLokasi', header: 'Kode bibit lokasi', type: 'string', width: 18 },
  { key: 'sbtDescription', header: 'SBT Description', type: 'string', width: 28 },
  { key: 'luasAktifTanaman', header: 'Luas aktif tanaman', type: 'number', width: 18 },
  { key: 'luasBruto', header: 'Luas bruto', type: 'number', width: 14 },
  { key: 'luasNetto', header: 'Luas netto', type: 'number', width: 14 },
  { key: 'standardBudidayaTanaman', header: 'Standard budidaya tanaman', type: 'string', width: 24 },
  { key: 'tanggalForcingStandard', header: 'Tanggal forcing standard', type: 'date', width: 22 },
  { key: 'tanggalForcingRencana', header: 'Tanggal forcing rencana', type: 'date', width: 22 },
  { key: 'tanggalForcingRealisasi', header: 'Tanggal forcing realisasi', type: 'date', width: 22 },
  { key: 'tanggalPanenStandard', header: 'Tanggal panen standard', type: 'date', width: 22 },
  { key: 'tanggalPanenRencana', header: 'Tanggal panen rencana', type: 'date', width: 22 },
  { key: 'tanggalPanenRealisasi', header: 'Tanggal panen realisasi', type: 'date', width: 22 },
  { key: 'hasilPanenStandard', header: 'Hasil panen standard', type: 'number', width: 20 },
  { key: 'hasilPanenRencana', header: 'Hasil panen rencana', type: 'number', width: 20 },
  { key: 'hasilPanenRealisasi', header: 'Hasil panen realisasi', type: 'number', width: 20 },
  { key: 'statusSebelumnya', header: 'status sebelumnya', type: 'string', width: 18 },
  { key: 'nextStatus1', header: 'Next status 1', type: 'string', width: 14 },
  { key: 'tglNextStatus1', header: 'Tgl next status 1', type: 'date', width: 18 },
  { key: 'sbtNextStatus1', header: 'SBT next status 1', type: 'string', width: 18 },
  { key: 'nextStatus2', header: 'Next status 2', type: 'string', width: 14 },
  { key: 'tglNextStatus2', header: 'Tgl next status 2', type: 'date', width: 18 },
  { key: 'umurBulan', header: 'Umur (Bulan)', type: 'number', width: 14 },
  { key: 'umurHari', header: 'Umur (Hari)', type: 'number', width: 14 },
  { key: 'orderN', header: 'Order (N)', type: 'string', width: 14 },
  { key: 'orderC', header: 'Order (C)', type: 'string', width: 14 },
  { key: 'orderS', header: 'Order (S)', type: 'string', width: 14 },
  { key: 'orderT', header: 'Order (T)', type: 'string', width: 14 },
  { key: 'orderCode', header: 'Order', type: 'string', width: 14 },
  { key: 'personnelSubarea', header: 'Personnel subarea', type: 'string', width: 18 },
  { key: 'kodeWilayah', header: 'Kode Wilayah', type: 'string', width: 14 },
  { key: 'plantationGroup', header: 'Plantation Group', type: 'string', width: 18 },
  { key: 'commodityArea', header: 'Commodity Area', type: 'string', width: 16 },
];

export function normalizeSapHeader(h: unknown): string {
  return String(h ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function cleanSapStr(val: unknown): string | null {
  if (val === null || val === undefined) return null;
  const s = String(val).trim();
  if (!s || s === '-' || s === '#N/A' || s === '#VALUE!' || s === '#REF!') return null;
  return s;
}

export function cleanSapNum(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;
  const s = String(val).trim().replace(/,/g, '');
  if (!s || s === '-' || s === '#N/A' || s === '#VALUE!' || s === '#REF!') return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export function parseSapExcelDate(val: unknown): Date | null {
  if (val === null || val === undefined || val === '') return null;
  if (val instanceof Date) return isNaN(val.getTime()) ? null : val;
  if (typeof val === 'number') {
    if (val > 20000 && val < 80000) {
      const utcDays = val - 25569;
      const d = new Date(Math.round(utcDays * 86400 * 1000));
      return isNaN(d.getTime()) ? null : d;
    }
    return null;
  }
  const trimmed = String(val).trim();
  if (!trimmed || trimmed === '-' || trimmed === '0') return null;
  const dmyMatch = trimmed.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmyMatch) {
    const day = parseInt(dmyMatch[1], 10);
    const month = parseInt(dmyMatch[2], 10) - 1;
    const year = parseInt(dmyMatch[3], 10);
    const d = new Date(Date.UTC(year, month, day));
    return isNaN(d.getTime()) ? null : d;
  }
  const d = new Date(trimmed);
  return isNaN(d.getTime()) ? null : d;
}

export function formatSapDateDisplay(dt: Date | string | null | undefined): string {
  if (!dt || dt === '-') return '-';
  const d = typeof dt === 'string' ? new Date(dt) : dt;
  if (isNaN(d.getTime())) return String(dt);
  const day = String(d.getUTCDate()).padStart(2, '0');
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const year = d.getUTCFullYear();
  return `${day}-${month}-${year}`;
}

