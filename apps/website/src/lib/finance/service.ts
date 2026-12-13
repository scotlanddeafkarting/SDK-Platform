import 'server-only';
import { audit } from '../audit';
import { connectDb } from '../db';
import { financeConfig } from './config';
import { categoryType, type TxCategory, type TxMethod, type TxStatus } from './constants';
import { FinanceTransaction, nextNumber, type TransactionDoc } from './models';
import { financialYearOf } from './money';

export interface TxInput {
  category: TxCategory;
  amountPence: number;
  date: Date;
  description: string;
  counterparty: string;
  memberAccountId: string | null;
  eventRef: string | null;
  method: TxMethod;
  status: TxStatus;
  invoiceNo?: string | null;
  /** Name shown in the Treasurer sheet's "Entered By" column. Defaults to the person saving. */
  enteredBy?: string;
}

export interface Actor { accountId: string; discordId: string | null; label: string }

/** Fields shown in audit logs (no personal contact or bank details are ever stored). */
export function auditView(t: Pick<TransactionDoc, 'type' | 'category' | 'amountPence' | 'date' | 'description' | 'counterparty' | 'memberAccountId' | 'eventRef' | 'method' | 'status' | 'receiptNo' | 'invoiceNo'>) {
  return {
    type: t.type, category: t.category, amountPence: t.amountPence, date: t.date.toISOString().slice(0, 10), description: t.description,
    counterparty: t.counterparty, memberAccountId: t.memberAccountId, eventRef: t.eventRef, method: t.method, status: t.status,
    receiptNo: t.receiptNo, invoiceNo: t.invoiceNo,
  };
}

async function receiptFor(type: string, status: string, existing: string | null, date: Date): Promise<string | null> {
  if (existing) return existing;
  if (type === 'income' && status === 'paid') return nextNumber('R', date.getUTCFullYear(), 5);
  return null;
}

export async function createTransaction(input: TxInput, actor: Actor, opts: { source?: 'website' | 'google_sheets'; importKey?: string | null } = {}) {
  await connectDb();
  const type = categoryType(input.category);
  if (!type) throw new Error('Unknown category');
  const fy = financialYearOf(input.date, financeConfig().FINANCE_FY_START_MONTH);
  const txId = await nextNumber('FIN', input.date.getUTCFullYear(), 5);
  const doc = await FinanceTransaction.create({
    ...input,
    enteredBy: (input.enteredBy ?? actor.label).slice(0, 80),
    invoiceNo: input.invoiceNo ?? null,
    txId,
    type,
    financialYear: fy,
    receiptNo: await receiptFor(type, input.status, null, input.date),
    source: opts.source ?? 'website',
    importKey: opts.importKey ?? null,
    createdBy: actor.accountId,
    updatedBy: actor.accountId,
  });
  await audit({ actorAccountId: actor.accountId, actorDiscordId: actor.discordId, action: 'finance.transaction_created', targetId: txId, after: auditView(doc), reason: opts.source === 'google_sheets' ? 'Imported from Google Sheets' : null });
  return doc;
}

/** Updates a record with optimistic locking: fails if someone else changed it first. */
export async function updateTransaction(txId: string, expectedVersion: number | null, input: TxInput, actor: Actor, source: 'website' | 'google_sheets' = 'website') {
  await connectDb();
  const doc = await FinanceTransaction.findOne({ txId });
  if (!doc) throw new Error('Record not found');
  if (expectedVersion !== null && doc.version !== expectedVersion) throw new Error('This record was changed by someone else. Reload the page and try again.');
  const type = categoryType(input.category);
  if (!type) throw new Error('Unknown category');
  const before = auditView(doc);
  Object.assign(doc, input, { enteredBy: (input.enteredBy ?? doc.enteredBy ?? '').slice(0, 80), invoiceNo: input.invoiceNo ?? doc.invoiceNo, type, financialYear: financialYearOf(input.date, financeConfig().FINANCE_FY_START_MONTH) });
  doc.receiptNo = await receiptFor(type, input.status, doc.receiptNo, input.date);
  doc.version += 1;
  doc.source = source;
  doc.updatedBy = actor.accountId;
  await doc.save();
  await audit({ actorAccountId: actor.accountId, actorDiscordId: actor.discordId, action: 'finance.transaction_updated', targetId: txId, before, after: auditView(doc), reason: source === 'google_sheets' ? 'Edited in Google Sheets' : null });
  return doc;
}
