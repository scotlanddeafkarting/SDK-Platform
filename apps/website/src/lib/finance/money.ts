/**
 * Money and financial-year helpers. Pure functions (no database), so they are unit-tested.
 * All amounts are stored as whole pence (integers) to avoid rounding errors.
 */

const MAX_PENCE = 100_000_000; // £1,000,000 — sanity limit for a single record

/** "12", "12.5", "12.50", "£1,234.56" → pence. Returns null if not a valid positive amount. */
export function parsePence(input: string): number | null {
  const cleaned = input.trim().replace(/^£/, '').replace(/,/g, '');
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(cleaned)) return null;
  const [pounds, pennies = ''] = cleaned.split('.');
  const pence = Number(pounds) * 100 + Number(pennies.padEnd(2, '0'));
  if (!Number.isSafeInteger(pence) || pence <= 0 || pence > MAX_PENCE) return null;
  return pence;
}

export function formatGBP(pence: number): string {
  return new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' }).format(pence / 100);
}

/** Plain number for spreadsheets/CSV, e.g. 1250 → "12.50". */
export function penceToDecimal(pence: number): string {
  const sign = pence < 0 ? '-' : '';
  const abs = Math.abs(pence);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}

/**
 * Financial year label for a date. startMonth is 1–12 (4 = April, the usual UK charity year).
 * e.g. startMonth 4: 2026-03-31 → "2025-26", 2026-04-01 → "2026-27". startMonth 1 → "2026".
 */
export function financialYearOf(date: Date, startMonth: number): string {
  const y = date.getUTCFullYear();
  const m = date.getUTCMonth() + 1;
  if (startMonth === 1) return String(y);
  const start = m >= startMonth ? y : y - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
}

/** Start (inclusive) and end (exclusive) dates for a financial-year label. */
export function financialYearRange(label: string, startMonth: number): { from: Date; to: Date } | null {
  const m = /^(\d{4})(?:-(\d{2}))?$/.exec(label);
  if (!m) return null;
  const start = Number(m[1]);
  if (startMonth === 1) {
    if (m[2]) return null;
    return { from: new Date(Date.UTC(start, 0, 1)), to: new Date(Date.UTC(start + 1, 0, 1)) };
  }
  if (!m[2] || Number(m[2]) !== (start + 1) % 100) return null;
  return { from: new Date(Date.UTC(start, startMonth - 1, 1)), to: new Date(Date.UTC(start + 1, startMonth - 1, 1)) };
}

/** "YYYY-MM-DD" → Date at 12:00 UTC (avoids timezone day-shifts). */
export function parseIsoDate(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const d = new Date(`${value}T12:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value) return null;
  const year = d.getUTCFullYear();
  if (year < 1990 || year > 2100) return null;
  return d;
}

export function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/**
 * CSV cell: quotes when needed and blocks spreadsheet formula injection
 * (cells starting with = + - @ tab or CR are prefixed with an apostrophe).
 */
export function csvCell(value: string | number | null | undefined): string {
  let s = value == null ? '' : String(value);
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(headers: string[], rows: (string | number | null | undefined)[][]): string {
  return [headers, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
