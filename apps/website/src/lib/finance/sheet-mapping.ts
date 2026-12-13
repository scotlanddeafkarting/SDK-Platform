/**
 * Google Sheet ⇄ transaction mapping and sync decisions. Pure functions (unit-tested).
 *
 * Sheet layout (tab "SDK Transactions"), row 1 = headers, one transaction per row.
 * Column A (ID) links a row to the website record and prevents duplicates.
 */
import { createHash } from 'node:crypto';
import { CATEGORY_KEYS, TX_METHODS, TX_STATUSES, categoryType, type TxCategory, type TxMethod, type TxStatus, type TxType } from './constants';
import { isoDate, parseIsoDate, parsePence, penceToDecimal } from './money';
import { TX_ID_RE, normaliseTxId } from './ids';

export const SHEET_HEADERS = [
  'ID', 'Date', 'Financial Year', 'Type', 'Category', 'Description', 'Amount (GBP)', 'Status',
  'Method', 'Payer / Payee', 'Member Account ID', 'Event', 'Receipt No', 'Invoice No', 'Version', 'Last Updated (UTC)',
] as const;
export const SHEET_COLS = SHEET_HEADERS.length; // A..P
export const LAST_COL = String.fromCharCode(64 + SHEET_COLS); // 'P'

/** The fields that the Sheet and the website both hold. */
export interface SheetTx {
  txId: string;
  date: Date;
  financialYear: string;
  type: TxType;
  category: TxCategory;
  description: string;
  amountPence: number;
  status: TxStatus;
  method: TxMethod;
  counterparty: string;
  memberAccountId: string | null;
  eventRef: string | null;
  receiptNo: string | null;
  invoiceNo: string | null;
  version: number;
  updatedAt: Date;
}

export function txToRow(t: SheetTx): string[] {
  return [
    t.txId, isoDate(t.date), t.financialYear, t.type, t.category, t.description, penceToDecimal(t.amountPence), t.status,
    t.method, t.counterparty, t.memberAccountId ?? '', t.eventRef ?? '', t.receiptNo ?? '', t.invoiceNo ?? '',
    String(t.version), t.updatedAt.toISOString(),
  ];
}

/** Fingerprint of the business fields only (not version/timestamp), to detect edits in the Sheet. */
export function rowHash(row: readonly string[]): string {
  const business = [0, 1, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => (row[i] ?? '').trim());
  return createHash('sha256').update(JSON.stringify(business)).digest('hex').slice(0, 32);
}

export type ParsedRow =
  | { ok: true; value: Omit<SheetTx, 'txId' | 'financialYear' | 'receiptNo' | 'invoiceNo' | 'version' | 'updatedAt'> & { txId: string | null } }
  | { ok: false; error: string };

const pick = <T extends string>(v: string, allowed: readonly T[]): T | null => (allowed as readonly string[]).includes(v) ? (v as T) : null;

/** Validates a row typed or edited in the Sheet. Never trusts the Sheet blindly. */
export function parseRow(raw: readonly string[]): ParsedRow {
  const r = Array.from({ length: SHEET_COLS }, (_, i) => String(raw[i] ?? '').trim());
  const txId = r[0] ? normaliseTxId(r[0]) : null;
  if (txId && !TX_ID_RE.test(txId)) return { ok: false, error: `ID "${txId}" is not a valid SDK-FIN- number` };
  const date = parseIsoDate(r[1]!);
  if (!date) return { ok: false, error: 'Date must be YYYY-MM-DD' };
  const category = pick(r[4]!, CATEGORY_KEYS);
  if (!category) return { ok: false, error: `Unknown category "${r[4]}"` };
  const type = pick(r[3]!, ['income', 'expense'] as const) ?? categoryType(category);
  if (!type || categoryType(category) !== type) return { ok: false, error: `Category "${category}" does not match type "${r[3]}"` };
  if (!r[5] || r[5].length > 300) return { ok: false, error: 'Description is required (max 300 characters)' };
  const amountPence = parsePence(r[6]!);
  if (amountPence === null) return { ok: false, error: `Amount "${r[6]}" is not a valid positive amount` };
  const status = pick(r[7]!, TX_STATUSES) ?? 'paid';
  const method = pick(r[8]!, TX_METHODS) ?? 'other';
  if (r[9]!.length > 120 || r[11]!.length > 120) return { ok: false, error: 'Payer/Payee and Event must be 120 characters or fewer' };
  const memberAccountId = r[10] || null;
  if (memberAccountId && !/^[0-9a-f-]{36}$/i.test(memberAccountId)) return { ok: false, error: 'Member Account ID is not valid' };
  return {
    ok: true,
    value: { txId, date, type, category, description: r[5]!, amountPence, status, method, counterparty: r[9]!, memberAccountId, eventRef: r[11] || null },
  };
}

/**
 * Decides what to do with a Sheet row that already has an ID.
 * - sheetChanged: the row differs from what the website last wrote/read.
 * - siteChanged:  the website record changed since the last sync.
 */
export type SyncDecision = 'in_sync' | 'push_site' | 'pull_sheet' | 'conflict';
export function decide(args: { lastHash: string | null; currentRowHash: string; siteChangedSinceSync: boolean }): SyncDecision {
  const sheetChanged = args.lastHash !== null && args.lastHash !== args.currentRowHash;
  if (sheetChanged && args.siteChangedSinceSync) return 'conflict';
  if (sheetChanged) return 'pull_sheet';
  if (args.siteChangedSinceSync || args.lastHash === null) return 'push_site';
  return 'in_sync';
}
