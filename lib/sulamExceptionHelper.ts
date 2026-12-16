export interface ElLocationDetail {
  lokasi: string;
  wilayah: string;
  usia: number | null;
  ritCD: number;
  kelasBibit?: string;
  verifikasiCcp?: boolean;
  ketidaksesuaianProses?: boolean;
  noSurat?: string | null;
  tanggal?: string | null;
  eksepsiKaliKe?: number;
  prosesAktivitas?: string;
  jenisKetidaksesuaian?: string;
  alasanDigunakan?: string;
  quantityText?: string;
  catatan?: string | null;
}

/**
 * Parse a comma/newline-separated string of location codes into uppercase unique codes.
 */
export function parseElLocations(lokasiText?: string | null): string[] {
  if (!lokasiText) return [];
  const tokens = String(lokasiText)
    .split(/[,;\n]+/)
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
  return Array.from(new Set(tokens));
}

/**
 * Parse `itemsJson` stored on FormExceptionLetterSulam safely.
 */
export function parseElItemsJson(record: {
  itemsJson?: string | null;
  lokasi?: string | null;
  wilayah?: string | null;
}): ElLocationDetail[] {
  if (record?.itemsJson) {
    try {
      const parsed = JSON.parse(record.itemsJson);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed
          .map((it: any) => ({
            lokasi: String(it?.lokasi || '').trim().toUpperCase(),
            wilayah: String(it?.wilayah || '').trim().toUpperCase(),
            usia:
              typeof it?.usia === 'number' && Number.isFinite(it.usia)
                ? Math.round(it.usia)
                : it?.usia !== null && it?.usia !== undefined && !isNaN(Number(it.usia))
                ? Math.round(Number(it.usia))
                : null,
            ritCD: Number(it?.ritCD) || 0,
            kelasBibit: it?.kelasBibit ? String(it.kelasBibit).trim() : '',
            ...(it?.verifikasiCcp !== undefined ? { verifikasiCcp: Boolean(it.verifikasiCcp) } : {}),
            ...(it?.ketidaksesuaianProses !== undefined
              ? { ketidaksesuaianProses: Boolean(it.ketidaksesuaianProses) }
              : {}),
            ...(it?.noSurat !== undefined
              ? { noSurat: it.noSurat ? String(it.noSurat).trim() : null }
              : {}),
            ...(it?.tanggal !== undefined
              ? { tanggal: it.tanggal ? String(it.tanggal).trim() : null }
              : {}),
            ...(it?.eksepsiKaliKe !== undefined
              ? { eksepsiKaliKe: Math.max(1, Number(it.eksepsiKaliKe) || 1) }
              : {}),
            ...(it?.prosesAktivitas !== undefined
              ? { prosesAktivitas: String(it.prosesAktivitas || 'Sulam').trim() }
              : {}),
            ...(it?.jenisKetidaksesuaian !== undefined
              ? { jenisKetidaksesuaian: String(it.jenisKetidaksesuaian || '').trim() }
              : {}),
            ...(it?.alasanDigunakan !== undefined
              ? { alasanDigunakan: String(it.alasanDigunakan || '').trim() }
              : {}),
            ...(it?.quantityText !== undefined
              ? { quantityText: String(it.quantityText || '').trim() }
              : {}),
            ...(it?.catatan !== undefined
              ? { catatan: it.catatan ? String(it.catatan).trim() : null }
              : {}),
          }))
          .filter((it) => it.lokasi !== '');
      }
    } catch {
      // ignore invalid JSON
    }
  }
  const locs = parseElLocations(record?.lokasi);
  const wils = String(record?.wilayah || '')
    .split(/[,;\n]+/)
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
  return locs.map((lok, idx) => ({
    lokasi: lok,
    wilayah: wils[idx] || wils[0] || '',
    usia: null,
    ritCD: 0,
    kelasBibit: '',
  }));
}

/**
 * Check whether a FormExceptionLetterSulam record covers a specific uppercase location code.
 */
export function doesElCoverLokasi(
  elRecord: { lokasi?: string | null; itemsJson?: string | null },
  lokasiCode: string
): boolean {
  const cleanLok = String(lokasiCode || '').trim().toUpperCase();
  if (!cleanLok) return false;
  const fromField = parseElLocations(elRecord.lokasi);
  if (fromField.includes(cleanLok)) return true;
  const fromItems = parseElItemsJson(elRecord).map((it) => it.lokasi);
  return fromItems.includes(cleanLok);
}

/**
 * Extract unique normalized wilayah list from an EL record.
 */
export function extractElWilayahList(elRecord: {
  wilayah?: string | null;
  itemsJson?: string | null;
}): string[] {
  const set = new Set<string>();
  const items = parseElItemsJson(elRecord);
  for (const it of items) {
    if (it.wilayah) set.add(it.wilayah);
  }
  if (elRecord.wilayah) {
    for (const part of String(elRecord.wilayah).split(/[,;\n]+/)) {
      const clean = part.trim().toUpperCase();
      if (clean && clean !== '-') set.add(clean);
    }
  }
  return Array.from(set);
}

