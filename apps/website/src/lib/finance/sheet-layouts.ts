/**
 * Two Google Sheet layouts the sync can use (pure functions, no network).
 *  - 'sdk':       the website's own tab (ID in column A). See sheet-mapping.ts.
 *  - 'treasurer': the Treasurer's existing "Transactions" tab, columns A–J unchanged, K = SDK ID.
 *    The Treasurer's Summary formulas keep working because website records are ordinary rows in A–J.
 */
import { createHash } from 'node:crypto';
import { categoryType, type TxCategory, type TxMethod, type TxStatus, type TxType } from './constants';
import { isoDate, parsePence, penceToDecimal } from './money';
import { TX_ID_RE, normaliseTxId } from './ids';
import { LAST_COL, SHEET_HEADERS, parseRow as sdkParse, rowHash as sdkHash, txToRow as sdkRow, type SheetTx } from './sheet-mapping';

export interface ParsedValue {
  txId: string | null; date: Date; type: TxType; category: TxCategory; description: string; amountPence: number;
  status: TxStatus; method: TxMethod; counterparty: string; memberAccountId: string | null; eventRef: string | null; enteredBy?: string;
}
export type RowTx = SheetTx & { enteredBy?: string; proofNos?: string[]; appUrl?: string };
export interface SheetLayout {
  headers: readonly string[];
  lastCol: string;
  idIndex: number;
  /** Header cells that must already match (treasurer: A–J); missing trailing headers are written. */
  requiredHeaders: number;
  valueInput: 'RAW' | 'USER_ENTERED';
  appendMode: 'INSERT_ROWS' | 'OVERWRITE';
  /** Should this website record appear in the Sheet? */
  include(t: Pick<SheetTx, 'status'>): boolean;
  toRow(t: RowTx): string[];
  parse(raw: readonly string[]): { ok: true; value: ParsedValue } | { ok: false; error: string };
  hash(row: readonly string[]): string;
}

export const sdkLayout: SheetLayout = {
  headers: SHEET_HEADERS, lastCol: LAST_COL, idIndex: 0, requiredHeaders: SHEET_HEADERS.length, valueInput: 'RAW', appendMode: 'INSERT_ROWS',
  include: () => true, toRow: sdkRow, parse: sdkParse, hash: sdkHash,
};

/* ── Treasurer layout ── */
export const TREASURER_HEADERS = ['Date', 'Description', 'Category', 'Type', 'Amount (£)', 'Payment Method', 'Receipt / Ref', 'Event', 'Entered By', 'Notes', 'SDK ID'] as const;

/** Treasurer's category names ⇄ website categories. Type decides when one name is used for both (Merchandise Sales). */
const TO_SHEET: Record<TxCategory, string> = {
  membership_new: 'Membership', membership_renewal: 'Membership Renewal', event_fee: 'Event Fees', merchandise: 'Merchandise Sales', donation: 'Donations',
  fundraising: 'Fundraising', grant: 'Grants', sponsorship: 'Sponsorship', other_income: 'Other Income', venue_booking: 'Venue Booking', equipment: 'Equipment',
  stationery: 'Stationery', merchandise_stock: 'Merchandise Costs', insurance: 'Insurance', trophies_awards: 'Trophies & Awards', interpreting: 'BSL Interpreting',
  software_web: 'Software & Website', refund: 'Refunds', other_expense: 'Other Expense',
};
const norm = (s: string) => s.trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const FROM_SHEET: Record<string, { income?: TxCategory; expense?: TxCategory }> = {};
for (const [key, label] of Object.entries(TO_SHEET) as [TxCategory, string][]) {
  const t = categoryType(key)!; (FROM_SHEET[norm(label)] ??= {})[t] = key;
}
// Extra spellings the Treasurer may use
Object.assign(FROM_SHEET, {
  merchandise: FROM_SHEET['merchandise sales'],
  // Older rows used "Merchandise Sales" + Expense for stock purchases — still accepted.
  'merchandise sales': { income: 'merchandise', expense: 'merchandise_stock' }, 'merchandise cost': FROM_SHEET['merchandise costs'], postage: FROM_SHEET['stationery'], 'stationery postage': FROM_SHEET['stationery'],
  donation: FROM_SHEET['donations'], grant: FROM_SHEET['grants'], 'event fee': FROM_SHEET['event fees'], 'membership fee': FROM_SHEET['membership'],
  other: { income: 'other_income', expense: 'other_expense' },
});
/** Category name as the Treasurer writes it in the Sheet. */
export const treasurerCategory = (key: TxCategory): string => TO_SHEET[key] ?? key;
export const TREASURER_CATEGORY_NAMES = [...new Set(Object.values(TO_SHEET))].sort();

const METHOD_TO: Record<TxMethod, string> = { bank_transfer: 'Bank Transfer', cash: 'Cash', card_via_provider: 'Card', cheque: 'Cheque', other: 'Other' };
const METHOD_FROM: Record<string, TxMethod> = { 'bank transfer': 'bank_transfer', bank: 'bank_transfer', cash: 'cash', card: 'card_via_provider', cheque: 'cheque', other: 'other' };

/** Text typed on the website must never run as a formula in the Sheet (USER_ENTERED). */
const safe = (v: string) => (/^[=+\-@\t\r]/.test(v) ? `'${v}` : v);
const ukDate = (d: Date) => { const [y, m, dd] = isoDate(d).split('-'); return `${dd}/${m}/${y}`; };
function parseUk(v: string): Date | null {
  const m = v.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return null;
  const d = new Date(Date.UTC(+m[3]!, +m[2]! - 1, +m[1]!, 12));
  return d.getUTCDate() === +m[1]! && d.getUTCMonth() === +m[2]! - 1 ? d : null;
}
const VOID = '[VOID] ';
/** Receipt / Ref column: our receipt number for money in; for money out, a clickable link to the first proof. */
function refCell(t: RowTx): string {
  if (t.receiptNo) return safe(t.receiptNo);
  const p = t.proofNos?.[0];
  if (!p || !/^SDK-P-\d{4}-\d{5}$/.test(p) || !t.appUrl || !/^https?:\/\/[^"\s]+$/.test(t.appUrl)) return '';
  const more = (t.proofNos?.length ?? 0) > 1 ? ` +${t.proofNos!.length - 1}` : '';
  return `=HYPERLINK("${t.appUrl.replace(/\/$/, '')}/api/finance/proof/${p}","📎 Proof ${p}${more}")`;
}

export const treasurerLayout: SheetLayout = {
  headers: TREASURER_HEADERS, lastCol: 'K', idIndex: 10, requiredHeaders: 10, valueInput: 'USER_ENTERED', appendMode: 'OVERWRITE',
  // Outstanding money is not in the bank yet, so it stays off the Treasurer's ledger until paid.
  include: (t) => t.status !== 'outstanding',
  toRow(t) {
    const cancelled = t.status === 'void' || t.status === 'refunded';
    return [
      ukDate(t.date), safe((cancelled ? VOID : '') + t.description), TO_SHEET[t.category], t.type === 'income' ? 'Income' : 'Expense',
      cancelled ? '0' : penceToDecimal(t.amountPence), METHOD_TO[t.method], refCell(t), safe(t.eventRef ?? ''), safe(t.enteredBy ?? ''), safe(t.counterparty), t.txId,
    ];
  },
  parse(raw) {
    const r = Array.from({ length: 11 }, (_, i) => String(raw[i] ?? '').trim());
    const txId = r[10] ? normaliseTxId(r[10]) : null;
    if (txId && !TX_ID_RE.test(txId)) return { ok: false, error: `SDK ID "${txId}" is not valid — leave column K empty for new rows` };
    const date = parseUk(r[0]!);
    if (!date) return { ok: false, error: 'Date must be DD/MM/YYYY' };
    const typeWord = norm(r[3]!);
    const type: TxType | null = typeWord === 'income' ? 'income' : typeWord === 'expense' ? 'expense' : null;
    if (!type) return { ok: false, error: 'Type must be Income or Expense' };
    const cat = FROM_SHEET[norm(r[2]!)]?.[type];
    if (!cat) return { ok: false, error: `Category "${r[2]}" is not known for ${type}. Use one of: ${TREASURER_CATEGORY_NAMES.join(', ')}` };
    let description = r[1]!;
    const isVoid = description.startsWith(VOID.trim());
    if (isVoid) description = description.slice(VOID.trim().length).trim();
    if (!description || description.length > 300) return { ok: false, error: 'Description is required (max 300 characters)' };
    const amountText = r[4]!.replace(/[£,\s]/g, '');
    const amountPence = isVoid ? null : parsePence(amountText);
    if (!isVoid && amountPence === null) return { ok: false, error: `Amount "${r[4]}" is not a valid positive amount` };
    if (r[7]!.length > 120 || r[9]!.length > 120) return { ok: false, error: 'Event and Notes must be 120 characters or fewer' };
    return { ok: true, value: {
      txId, date, type, category: cat, description, amountPence: amountPence ?? 1, status: isVoid ? 'void' : 'paid',
      method: METHOD_FROM[norm(r[5]!)] ?? 'other', counterparty: r[9]!, memberAccountId: null, eventRef: r[7] || null, enteredBy: r[8]!.slice(0, 80),
    } };
  },
  hash(row) {
    const business = [0, 1, 2, 3, 4, 5, 7, 8, 9].map((i) => String(row[i] ?? '').trim().replace(/^'/, ''));
    business[4] = business[4]!.replace(/[£,\s]/g, '').replace(/\.0+$/, '').replace(/(\.\d)0$/, '$1');
    return createHash('sha256').update(JSON.stringify(business)).digest('hex').slice(0, 32);
  },
};
