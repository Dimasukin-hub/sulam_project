import { normalizeOrderDateYmd, parseOrderDateYmdToUtc, toWibDateYmd } from '@/lib/sulamClassOptions';

export interface SulamTicketItem {
  lokasi: string;
  wilayah: string | null;
  tanggalOrder: string | null;
  usia: number | null;
  kelasBibit: string;
  ritCD: number;
  ritFuso: number;
  keterangan: string | null;
}

export const MAX_SULAM_TICKET_ITEMS = 10;

export function normalizeSulamTicketItem(raw: any): SulamTicketItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const lokasi = String(raw.lokasi || '').trim().toUpperCase();
  if (!lokasi) return null;
  const wil = raw.wilayah ? String(raw.wilayah).trim().toUpperCase() : null;
  const tanggalOrder = normalizeOrderDateYmd(raw.tanggalOrder);
  const usiaRaw = raw.usia;
  const usia =
    usiaRaw !== null && usiaRaw !== undefined && usiaRaw !== '' && Number.isFinite(Number(usiaRaw))
      ? Math.round(Number(usiaRaw))
      : null;
  const kelasBibit = String(raw.kelasBibit || '').trim();
  const ritCD = Math.max(0, Number(raw.ritCD) || 0);
  const ritFuso = Math.max(0, Number(raw.ritFuso) || 0);
  const keterangan = raw.keterangan ? String(raw.keterangan).trim() : null;

  return {
    lokasi,
    wilayah: wil || null,
    tanggalOrder: tanggalOrder || null,
    usia,
    kelasBibit,
    ritCD,
    ritFuso,
    keterangan: keterangan || null,
  };
}

/**
 * Resolve effective `YYYY-MM-DD` Tanggal Order for an item, falling back to ticket.tanggalOrder or ticket.createdAt (WIB).
 */
export function resolveTicketItemTanggalOrder(item: Partial<SulamTicketItem> | null | undefined, ticket: any): string {
  return (
    normalizeOrderDateYmd(item?.tanggalOrder) ||
    normalizeOrderDateYmd(ticket?.tanggalOrder) ||
    toWibDateYmd(ticket?.createdAt) ||
    ''
  );
}

/**
 * Parse item list from a FormTiketOrderSulam row. Falls back cleanly to legacy single-item columns
 * when `itemsJson` is absent.
 */
export function parseSulamTicketItems(ticket: any): SulamTicketItem[] {
  if (!ticket) return [];

  if (Array.isArray(ticket.items) && ticket.items.length > 0) {
    const normalized = ticket.items
      .map(normalizeSulamTicketItem)
      .filter((x: SulamTicketItem | null): x is SulamTicketItem => Boolean(x));
    if (normalized.length > 0) return normalized;
  }

  if (typeof ticket.itemsJson === 'string' && ticket.itemsJson.trim()) {
    try {
      const parsed = JSON.parse(ticket.itemsJson);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const normalized = parsed
          .map(normalizeSulamTicketItem)
          .filter((x: SulamTicketItem | null): x is SulamTicketItem => Boolean(x));
        if (normalized.length > 0) return normalized;
      }
    } catch {
      // Ignore malformed JSON and fall back to legacy columns
    }
  }

  const single = normalizeSulamTicketItem({
    lokasi: ticket.lokasi,
    wilayah: ticket.wilayah,
    tanggalOrder: ticket.tanggalOrder,
    usia: ticket.usia,
    kelasBibit: ticket.kelasBibit,
    ritCD: ticket.ritCD,
    ritFuso: ticket.ritFuso,
    keterangan: ticket.keterangan,
  });
  return single ? [single] : [];
}

/**
 * Return unique uppercase wilayah codes present across all items in a ticket.
 */
export function extractTicketWilayahList(ticket: any): string[] {
  const set = new Set<string>();
  const items = parseSulamTicketItems(ticket);
  for (const it of items) {
    if (it.wilayah) {
      for (const part of it.wilayah.split(',')) {
        const clean = part.trim().toUpperCase();
        if (clean) set.add(clean);
      }
    }
  }
  if (set.size === 0 && ticket?.wilayah) {
    for (const part of String(ticket.wilayah).split(',')) {
      const clean = part.trim().toUpperCase();
      if (clean) set.add(clean);
    }
  }
  return Array.from(set);
}

/**
 * Summarize an array of items into top-level FormTiketOrderSulam columns so search,
 * wilayah filtering, and legacy single-column consumers continue to work uniformly.
 */
export function summarizeSulamTicketItems(items: SulamTicketItem[]) {
  const lokasiSummary = items.map((i) => i.lokasi).join(', ');
  const wilayahSet = Array.from(
    new Set(items.map((i) => i.wilayah).filter((w): w is string => Boolean(w)))
  );
  const kelasSet = Array.from(
    new Set(items.map((i) => i.kelasBibit).filter((k): k is string => Boolean(k)))
  );
  const ketSet = Array.from(
    new Set(items.map((i) => i.keterangan).filter((k): k is string => Boolean(k)))
  );

  return {
    lokasi: lokasiSummary,
    wilayah: wilayahSet.length > 0 ? wilayahSet.join(', ') : null,
    tanggalOrder: items[0]?.tanggalOrder ? parseOrderDateYmdToUtc(items[0].tanggalOrder) : null,
    usia: items[0]?.usia ?? null,
    kelasBibit: kelasSet.length > 0 ? kelasSet.join(', ') : '',
    ritCD: items.reduce((acc, i) => acc + (i.ritCD || 0), 0),
    ritFuso: items.reduce((acc, i) => acc + (i.ritFuso || 0), 0),
    keterangan: ketSet.length > 0 ? ketSet.join(', ') : null,
  };
}

export function parseMasterOrderIdList(raw?: string | null): number[] {
  if (!raw || typeof raw !== 'string') return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((id) => Number(id)).filter((n) => Number.isInteger(n) && n > 0);
  } catch {
    return [];
  }
}

/**
 * Determine whether a non-admin actor is the active revision owner allowed to edit a REVISI ticket.
 */
export function isSulamTicketRevisionOwner(
  ticket: any,
  userRole?: string | null,
  userWilayah?: string | null
): boolean {
  if (!ticket || String(ticket.status || '').toUpperCase() !== 'REVISI') return false;
  const cleanRole = String(userRole || '').trim().toLowerCase();
  if (!cleanRole) return false;
  if (cleanRole === 'super_admin' || cleanRole === 'admin') return true;
  const targetRole = String(ticket.revisionTargetRole || '').trim().toLowerCase();
  if (!targetRole || targetRole !== cleanRole) return false;
  if (cleanRole === 'kepala_wilayah' && userWilayah) {
    const cleanWil = String(userWilayah).trim().toUpperCase();
    const ticketWilList = extractTicketWilayahList(ticket);
    if (ticketWilList.length > 0 && !ticketWilList.includes(cleanWil)) {
      return false;
    }
  }
  return true;
}

