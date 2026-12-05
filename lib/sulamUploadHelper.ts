import { NextRequest, NextResponse } from 'next/server';
import * as XLSX from 'xlsx';
import { canEditMenu } from '@/lib/menuAccess';
import { resolveSulamSessionActor } from '@/lib/sulamFormSync';

export type SulamUploadMode = 'full_replace' | 'partial';

export interface ExcelColumnRule<T extends string> {
  key: T;
  exactAliases: string[];
  includesAliases?: string[];
  excludes?: string[];
}

const EXCEL_EMPTY_TOKENS = new Set([
  '-',
  '--',
  '#n/a',
  '#value!',
  '#ref!',
  '#name?',
  '#div/0!',
  '#null!',
  '#num!',
  'n/a',
  'na',
  'null',
  'undefined',
]);

/**
 * Verify that the authenticated Sulam session has edit permission on `master_data`.
 */
export async function verifySulamMasterWrite(
  request: NextRequest
): Promise<{ authorized: boolean; status?: number; message?: string }> {
  const actor = await resolveSulamSessionActor(request);
  if (!actor) {
    return {
      authorized: false,
      status: 401,
      message: 'Sesi login tidak ditemukan. Silakan login kembali.',
    };
  }
  const canEditMaster = canEditMenu(
    { role: actor.role, allowedMenus: actor.allowedMenus },
    'sulam',
    'master_data'
  );
  if (!canEditMaster) {
    return {
      authorized: false,
      status: 403,
      message: 'Akses ditolak. Akun Anda tidak memiliki izin mengunggah Master Data Sulam.',
    };
  }
  return { authorized: true };
}

/**
 * Parse and validate the upload mode (`full_replace` or `partial`).
 */
export function parseUploadMode(rawMode: FormDataEntryValue | null): SulamUploadMode | null {
  if (rawMode === null || rawMode === undefined || rawMode === '') {
    return 'full_replace';
  }
  const val = String(rawMode).trim().toLowerCase();
  if (val === 'full_replace' || val === 'partial') {
    return val;
  }
  return null;
}

/**
 * Normalize an Excel header label by trimming, lowercasing, and collapsing whitespace.
 */
export function normalizeUploadHeader(val: unknown): string {
  return String(val ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/**
 * Clean a string cell from Excel, turning blanks and spreadsheet error tokens into `null`.
 */
export function cleanExcelText(val: unknown): string | null {
  if (val === null || val === undefined) return null;
  const s = String(val).replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!s || EXCEL_EMPTY_TOKENS.has(s.toLowerCase())) return null;
  return s;
}

/**
 * Parse a numeric Excel cell supporting both Indonesian (`1.250,5`) and standard (`1,250.5`) formats.
 */
export function parseExcelNumber(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : null;
  }
  const raw = cleanExcelText(val);
  if (!raw) return null;

  let cleaned = raw.replace(/\s+/g, '');
  const hasComma = cleaned.includes(',');
  const hasDot = cleaned.includes('.');

  if (hasComma && hasDot) {
    // Whichever separator appears last acts as the decimal point
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      cleaned = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      cleaned = cleaned.replace(/,/g, '');
    }
  } else if (hasComma) {
    // Treat `,` as thousands only when formatted cleanly in 3-digit groups (e.g. 2,000)
    if (/^-?\d{1,3}(,\d{3})+$/.test(cleaned)) {
      cleaned = cleaned.replace(/,/g, '');
    } else {
      cleaned = cleaned.replace(',', '.');
    }
  }

  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Parse an Excel date cell (serial number, Date object, `DD/MM/YYYY`, `DD-MM-YYYY`, or `YYYY-MM-DD`)
 * into a UTC midnight `Date`, returning `null` when empty or invalid.
 */
export function parseExcelDateUTC(val: unknown): Date | null {
  if (val === null || val === undefined || val === '') return null;
  if (val instanceof Date) {
    if (isNaN(val.getTime())) return null;
    return new Date(Date.UTC(val.getFullYear(), val.getMonth(), val.getDate()));
  }

  if (typeof val === 'number') {
    if (!Number.isFinite(val) || val <= 20000 || val >= 80000) return null;
    const utcDays = val - 25569;
    const rawDate = new Date(Math.round(utcDays * 86400 * 1000));
    if (isNaN(rawDate.getTime())) return null;
    return new Date(Date.UTC(rawDate.getUTCFullYear(), rawDate.getUTCMonth(), rawDate.getUTCDate()));
  }

  const trimmed = cleanExcelText(val);
  if (!trimmed || trimmed === '0') return null;

  const numericSerial = Number(trimmed);
  if (!isNaN(numericSerial) && /^\d+(\.\d+)?$/.test(trimmed)) {
    if (numericSerial > 20000 && numericSerial < 80000) {
      const utcDays = numericSerial - 25569;
      const rawDate = new Date(Math.round(utcDays * 86400 * 1000));
      return isNaN(rawDate.getTime())
        ? null
        : new Date(Date.UTC(rawDate.getUTCFullYear(), rawDate.getUTCMonth(), rawDate.getUTCDate()));
    }
    return null;
  }

  // DD/MM/YYYY or DD-MM-YYYY (with optional time suffix)
  const dmyMatch = trimmed.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})(?:\s+.*)?$/);
  if (dmyMatch) {
    const day = parseInt(dmyMatch[1], 10);
    const month = parseInt(dmyMatch[2], 10) - 1;
    const year = parseInt(dmyMatch[3], 10);
    const candidate = new Date(Date.UTC(year, month, day));
    if (
      candidate.getUTCFullYear() === year &&
      candidate.getUTCMonth() === month &&
      candidate.getUTCDate() === day
    ) {
      return candidate;
    }
    return null;
  }

  // YYYY-MM-DD or YYYY/MM/DD (with optional time suffix)
  const ymdMatch = trimmed.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})(?:[T\s].*)?$/);
  if (ymdMatch) {
    const year = parseInt(ymdMatch[1], 10);
    const month = parseInt(ymdMatch[2], 10) - 1;
    const day = parseInt(ymdMatch[3], 10);
    const candidate = new Date(Date.UTC(year, month, day));
    if (
      candidate.getUTCFullYear() === year &&
      candidate.getUTCMonth() === month &&
      candidate.getUTCDate() === day
    ) {
      return candidate;
    }
    return null;
  }

  const parsed = new Date(trimmed);
  if (isNaN(parsed.getTime())) return null;
  return new Date(Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate()));
}

/**
 * Compare two UTC dates by calendar day (`-1`, `0`, or `1`).
 */
export function compareUtcCalendarDates(a: Date, b: Date): number {
  const ta = Date.UTC(a.getUTCFullYear(), a.getUTCMonth(), a.getUTCDate());
  const tb = Date.UTC(b.getUTCFullYear(), b.getUTCMonth(), b.getUTCDate());
  return Math.sign(ta - tb);
}

/**
 * Read an uploaded Excel workbook and extract rows from the best-matching worksheet.
 */
export async function readExcelSheetRows(
  file: File | null,
  preferredSheetMatch: (sheetNameLower: string) => boolean
): Promise<{ rows?: any[][]; errorResponse?: NextResponse }> {
  if (!file) {
    return {
      errorResponse: NextResponse.json(
        { success: false, message: 'Berkas Excel wajib diunggah!' },
        { status: 400 }
      ),
    };
  }

  let wb: XLSX.WorkBook;
  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    wb = XLSX.read(buffer, { type: 'buffer' });
  } catch {
    return {
      errorResponse: NextResponse.json(
        { success: false, message: 'File tidak dapat dibaca sebagai workbook Excel (.xlsx/.xls).' },
        { status: 400 }
      ),
    };
  }

  if (!wb.SheetNames || wb.SheetNames.length === 0) {
    return {
      errorResponse: NextResponse.json(
        { success: false, message: 'Berkas Excel tidak memiliki lembar kerja!' },
        { status: 400 }
      ),
    };
  }

  const sheetName =
    wb.SheetNames.find((name) => preferredSheetMatch(name.toLowerCase())) || wb.SheetNames[0];
  const ws = wb.Sheets[sheetName];
  if (!ws || !ws['!ref']) {
    return {
      errorResponse: NextResponse.json(
        { success: false, message: 'Lembar kerja Excel kosong!' },
        { status: 400 }
      ),
    };
  }

  const rows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true }) as any[][];
  if (!Array.isArray(rows) || rows.length < 2) {
    return {
      errorResponse: NextResponse.json(
        { success: false, message: 'Format data Excel tidak valid atau tidak memiliki baris data.' },
        { status: 400 }
      ),
    };
  }

  return { rows };
}

/**
 * Detect whether a row is an Excel column-numbering row (e.g. `1, 2, 3...` under headers).
 */
function isColumnIndexNumberRow(row: unknown[]): boolean {
  if (!Array.isArray(row)) return false;
  let intCount = 0;
  for (const cell of row) {
    if (cell === null || cell === undefined || cell === '') continue;
    if (typeof cell === 'number' && Number.isInteger(cell) && cell >= 0 && cell <= 60) {
      intCount++;
      continue;
    }
    const text = cleanExcelText(cell);
    if (!text) continue;
    if (/^\d{1,2}$/.test(text) && Number(text) <= 60) {
      intCount++;
      continue;
    }
    return false;
  }
  return intCount >= 4;
}

/**
 * Check whether `nextRow` looks like a stacked sub-header row rather than a data row.
 */
function isStackedSubHeaderRow(nextRow: unknown[] | undefined, reqColIdx: number): boolean {
  if (!Array.isArray(nextRow)) return false;
  if (cleanExcelText(nextRow[reqColIdx]) !== null) return false;
  let hasTextLabel = false;
  for (const cell of nextRow) {
    if (cell === null || cell === undefined || cell === '') continue;
    if (cell instanceof Date) return false;
    if (typeof cell === 'number') {
      if (cell > 100 || !Number.isInteger(cell)) return false;
      continue;
    }
    const text = cleanExcelText(cell);
    if (!text) continue;
    if (/^\d{1,2}[/-]\d{1,2}[/-]\d{2,4}$/.test(text) || /^\d{4}[/-]\d{1,2}[/-]\d{1,2}/.test(text)) {
      return false;
    }
    if (/[a-zA-Z]/.test(text)) {
      hasTextLabel = true;
    }
  }
  return hasTextLabel && !isColumnIndexNumberRow(nextRow);
}

/**
 * Try matching a list of header candidates against column rules (exact matches first, then safe includes).
 * Iterates candidate depth level-by-level so combined headers ("tanggal order") always take priority
 * over split sub-headers ("tanggal" from "tanggal std forcing").
 */
function matchColumnRules<T extends string>(
  headerCandidatesPerCol: string[][],
  rules: ExcelColumnRule<T>[],
  colMap: Partial<Record<T, number>>,
  usedIndices: Set<number>
) {
  const maxDepth = headerCandidatesPerCol.reduce((m, c) => (c && c.length > m ? c.length : m), 0);

  // Pass 1: exact normalized header matches (depth 0 primary/combined before split sub-candidates)
  for (let depth = 0; depth < maxDepth; depth++) {
    for (let c = 0; c < headerCandidatesPerCol.length; c++) {
      if (usedIndices.has(c)) continue;
      const candidate = headerCandidatesPerCol[c]?.[depth];
      if (!candidate) continue;
      for (const rule of rules) {
        if (colMap[rule.key] !== undefined) continue;
        if (rule.excludes?.some((ex) => candidate.includes(ex))) continue;
        if (rule.exactAliases.includes(candidate)) {
          colMap[rule.key] = c;
          usedIndices.add(c);
          break;
        }
      }
    }
  }

  // Pass 2: substring matches on remaining unmatched columns (depth-ordered as well)
  for (let depth = 0; depth < maxDepth; depth++) {
    for (let c = 0; c < headerCandidatesPerCol.length; c++) {
      if (usedIndices.has(c)) continue;
      const candidate = headerCandidatesPerCol[c]?.[depth];
      if (!candidate) continue;
      for (const rule of rules) {
        if (colMap[rule.key] !== undefined || !rule.includesAliases?.length) continue;
        if (rule.excludes?.some((ex) => candidate.includes(ex))) continue;
        if (rule.includesAliases.some((alias) => candidate.includes(alias))) {
          colMap[rule.key] = c;
          usedIndices.add(c);
          break;
        }
      }
    }
  }
}

/**
 * Detect the header row and map column indices using two passes (exact matches first, then safe includes).
 * Supports both single-row templates/exports and stacked 2-row headers (e.g. `Hasil` -> `Ha` / `Btg`)
 * plus optional Excel column-index rows underneath headers.
 */
export function detectExcelColumns<T extends string>(
  rows: any[][],
  rules: ExcelColumnRule<T>[],
  requiredKey: T,
  maxScanRows = 15
): { headerRowIdx: number; colMap: Partial<Record<T, number>> } | null {
  for (let r = 0; r < Math.min(rows.length, maxScanRows); r++) {
    const row = rows[r];
    if (!Array.isArray(row)) continue;

    const colMap: Partial<Record<T, number>> = {};
    const usedIndices = new Set<number>();

    // sheet_to_json({ header: 1 }) emits sparse arrays; index explicitly instead of .map()
    const primaryHeaders: string[][] = [];
    for (let c = 0; c < row.length; c++) {
      const norm = normalizeUploadHeader(row[c]);
      primaryHeaders.push(norm ? [norm] : []);
    }
    matchColumnRules(primaryHeaders, rules, colMap, usedIndices);

    const reqColIdx = colMap[requiredKey];
    if (reqColIdx !== undefined) {
      let lastHeaderRowIdx = r;
      const nextRow = rows[r + 1];
      const hasSubHeaderRow = isStackedSubHeaderRow(nextRow, reqColIdx);

      if (hasSubHeaderRow) {
        // Re-evaluate columns together with sub-headers (combined "parent child" takes precedence)
        const stackedColMap: Partial<Record<T, number>> = {};
        const stackedUsed = new Set<number>();
        const maxCols = Math.max(row.length, nextRow.length);
        const stackedCandidates: string[][] = [];
        for (let c = 0; c < maxCols; c++) {
          const top = normalizeUploadHeader(row[c]);
          const sub = normalizeUploadHeader(nextRow[c]);
          const list: string[] = [];
          if (top && sub) list.push(`${top} ${sub}`);
          if (top) list.push(top);
          if (sub && sub !== top) list.push(sub);
          stackedCandidates.push(list);
        }
        matchColumnRules(stackedCandidates, rules, stackedColMap, stackedUsed);
        if (stackedColMap[requiredKey] !== undefined) {
          Object.keys(colMap).forEach((k) => delete colMap[k as T]);
          Object.assign(colMap, stackedColMap);
          lastHeaderRowIdx = r + 1;
        }
      }

      if (Array.isArray(rows[lastHeaderRowIdx + 1]) && isColumnIndexNumberRow(rows[lastHeaderRowIdx + 1])) {
        lastHeaderRowIdx += 1;
      }

      return { headerRowIdx: lastHeaderRowIdx, colMap };
    }
  }

  return null;
}

/**
 * Check whether an Excel row's key identifier represents a summary or repeated header row to skip.
 */
export function isSkippableExcelKey(normalizedUpper: string): boolean {
  if (!normalizedUpper) return true;
  if (
    normalizedUpper === 'LOKASI' ||
    normalizedUpper === 'PETAK' ||
    normalizedUpper === 'TOTAL' ||
    normalizedUpper === 'GRAND TOTAL' ||
    normalizedUpper === 'SUBTOTAL' ||
    normalizedUpper.startsWith('TOTAL ')
  ) {
    return true;
  }
  return false;
}

