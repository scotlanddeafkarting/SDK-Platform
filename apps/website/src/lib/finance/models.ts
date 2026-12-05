import 'server-only';
import mongoose, { Schema, type Model, type Types } from 'mongoose';
import { CATEGORY_KEYS, INVOICE_STATUSES, TX_METHODS, TX_STATUSES, TX_TYPES, type InvoiceStatus, type TxCategory, type TxMethod, type TxStatus, type TxType } from './constants';

/* ── Transaction: one income or expense record. Never hard-deleted (void instead). ── */
export interface TransactionDoc {
  _id: Types.ObjectId;
  txId: string;               // permanent ID, e.g. FIN-2026-00012 — also column A of the Google Sheet
  type: TxType;
  category: TxCategory;
  amountPence: number;
  date: Date;
  financialYear: string;
  description: string;
  counterparty: string;       // payer (income) or payee (expense)
  memberAccountId: string | null; // links to an SDK account → shown in that member's portal
  eventRef: string | null;
  method: TxMethod;
  status: TxStatus;
  receiptNo: string | null;
  invoiceNo: string | null;
  version: number;
  source: 'website' | 'google_sheets';
  createdBy: string;
  updatedBy: string;
  sheetHash: string | null;   // fingerprint of the row as last written/read from the Sheet
  importKey: string | null;   // fingerprint of a row first typed in the Sheet — stops it being imported twice
  sheetSyncedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const txSchema = new Schema<TransactionDoc>(
  {
    txId: { type: String, required: true, unique: true, match: /^FIN-\d{4}-\d{5}$/ },
    type: { type: String, enum: TX_TYPES, required: true },
    category: { type: String, enum: CATEGORY_KEYS, required: true },
    amountPence: { type: Number, required: true, min: 1, max: 100_000_000, validate: Number.isInteger },
    date: { type: Date, required: true },
    financialYear: { type: String, required: true, index: true },
    description: { type: String, required: true, maxlength: 300 },
    counterparty: { type: String, default: '', maxlength: 120 },
    memberAccountId: { type: String, default: null, index: true },
    eventRef: { type: String, default: null, maxlength: 120, index: true },
    method: { type: String, enum: TX_METHODS, required: true },
    status: { type: String, enum: TX_STATUSES, required: true },
    receiptNo: { type: String, default: null },
    invoiceNo: { type: String, default: null, index: true },
    version: { type: Number, default: 1 },
    source: { type: String, enum: ['website', 'google_sheets'], default: 'website' },
    createdBy: { type: String, required: true },
    updatedBy: { type: String, required: true },
    sheetHash: { type: String, default: null },
    importKey: { type: String, default: null },
    sheetSyncedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'finance_transactions' },
);
txSchema.index({ date: -1 });
txSchema.index({ importKey: 1 }, { unique: true, partialFilterExpression: { importKey: { $type: 'string' } } });
txSchema.index({ receiptNo: 1 }, { unique: true, partialFilterExpression: { receiptNo: { $type: 'string' } } });

/* ── Invoice ── */
export interface InvoiceLine { description: string; quantity: number; unitPence: number }
export interface InvoiceDoc {
  _id: Types.ObjectId;
  invoiceNo: string;          // INV-2026-0001
  billTo: string;
  memberAccountId: string | null;
  lines: InvoiceLine[];
  totalPence: number;
  issueDate: Date;
  dueDate: Date;
  status: InvoiceStatus;
  category: TxCategory;
  eventRef: string | null;
  paidTxId: string | null;
  notes: string;
  createdBy: string;
  updatedBy: string;
  createdAt: Date;
  updatedAt: Date;
}
const invoiceSchema = new Schema<InvoiceDoc>(
  {
    invoiceNo: { type: String, required: true, unique: true, match: /^INV-\d{4}-\d{4}$/ },
    billTo: { type: String, required: true, maxlength: 120 },
    memberAccountId: { type: String, default: null, index: true },
    lines: {
      type: [{ description: { type: String, required: true, maxlength: 200 }, quantity: { type: Number, required: true, min: 1, max: 999 }, unitPence: { type: Number, required: true, min: 1, max: 100_000_000 } }],
      validate: (v: unknown[]) => v.length >= 1 && v.length <= 20,
    },
    totalPence: { type: Number, required: true, min: 1 },
    issueDate: { type: Date, required: true },
    dueDate: { type: Date, required: true },
    status: { type: String, enum: INVOICE_STATUSES, default: 'draft' },
    category: { type: String, enum: CATEGORY_KEYS, required: true },
    eventRef: { type: String, default: null, maxlength: 120 },
    paidTxId: { type: String, default: null },
    notes: { type: String, default: '', maxlength: 500 },
    createdBy: { type: String, required: true },
    updatedBy: { type: String, required: true },
  },
  { timestamps: true, collection: 'finance_invoices' },
);

/* ── Budget: planned amount per financial year + category ── */
export interface BudgetDoc { _id: Types.ObjectId; financialYear: string; category: TxCategory; amountPence: number; updatedBy: string; updatedAt: Date }
const budgetSchema = new Schema<BudgetDoc>(
  {
    financialYear: { type: String, required: true },
    category: { type: String, enum: CATEGORY_KEYS, required: true },
    amountPence: { type: Number, required: true, min: 0, max: 100_000_000 },
    updatedBy: { type: String, required: true },
  },
  { timestamps: true, collection: 'finance_budgets' },
);
budgetSchema.index({ financialYear: 1, category: 1 }, { unique: true });

/* ── Integration state: last sync, errors, verified connection ── */
export interface SyncStateDoc {
  _id: string;                // provider id: 'google_sheets' | 'xero'
  verifiedAt: Date | null;    // last time a real connection succeeded
  lastAttemptAt: Date | null;
  lastSuccessAt: Date | null;
  lastError: string | null;
  lastResult: { pushed: number; pulled: number; created: number; conflicts: number; skipped: number } | null;
  sheetTitle: string | null;
  running: boolean;
  runningSince: Date | null;
}
const syncSchema = new Schema<SyncStateDoc>(
  {
    _id: String,
    verifiedAt: { type: Date, default: null },
    lastAttemptAt: { type: Date, default: null },
    lastSuccessAt: { type: Date, default: null },
    lastError: { type: String, default: null },
    lastResult: { type: Schema.Types.Mixed, default: null },
    sheetTitle: { type: String, default: null },
    running: { type: Boolean, default: false },
    runningSince: { type: Date, default: null },
  },
  { collection: 'finance_sync_state' },
);

/* ── Conflict: changed on BOTH the website and the Sheet since the last sync ── */
export interface ConflictDoc {
  _id: Types.ObjectId;
  provider: string;
  txId: string | null;
  rowNumber: number | null;
  reason: string;
  sheetValues: string[];
  rowHash: string | null;
  resolved: boolean;
  resolvedBy: string | null;
  resolution: 'keep_website' | 'keep_sheet' | 'dismissed' | null;
  createdAt: Date;
}
const conflictSchema = new Schema<ConflictDoc>(
  {
    provider: { type: String, required: true },
    txId: { type: String, default: null, index: true },
    rowNumber: { type: Number, default: null },
    reason: { type: String, required: true, maxlength: 500 },
    sheetValues: { type: [String], default: [] },
    rowHash: { type: String, default: null },
    resolved: { type: Boolean, default: false, index: true },
    resolvedBy: { type: String, default: null },
    resolution: { type: String, enum: ['keep_website', 'keep_sheet', 'dismissed', null], default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: 'finance_conflicts' },
);

/* ── Number sequences (FIN-, R-, INV-) ── */
const seqSchema = new Schema<{ _id: string; seq: number }>({ _id: String, seq: { type: Number, default: 0 } }, { collection: 'finance_sequences' });

function model<T>(name: string, schema: Schema<T>): Model<T> {
  return (mongoose.models[name] as Model<T> | undefined) ?? mongoose.model<T>(name, schema);
}
export const FinanceTransaction = model<TransactionDoc>('FinanceTransaction', txSchema);
export const FinanceInvoice = model<InvoiceDoc>('FinanceInvoice', invoiceSchema);
export const FinanceBudget = model<BudgetDoc>('FinanceBudget', budgetSchema);
export const FinanceSyncState = model<SyncStateDoc>('FinanceSyncState', syncSchema);
export const FinanceConflict = model<ConflictDoc>('FinanceConflict', conflictSchema);
const FinanceSequence = model<{ _id: string; seq: number }>('FinanceSequence', seqSchema);

/** Next number in a sequence, e.g. nextNumber('FIN', 2026, 5) → "FIN-2026-00001". Atomic. */
export async function nextNumber(prefix: 'FIN' | 'R' | 'INV', year: number, width: number): Promise<string> {
  const doc = await FinanceSequence.findOneAndUpdate({ _id: `${prefix}-${year}` }, { $inc: { seq: 1 } }, { upsert: true, returnDocument: 'after' }).lean();
  return `${prefix}-${year}-${String(doc?.seq ?? 1).padStart(width, '0')}`;
}
