import 'server-only';
import { connectDb } from '../db';
import { migrateFinanceIds } from './migrate-ids';
import { Account } from '../models';
import { financeConfig } from './config';
import { CATEGORY_KEYS, TX_STATUSES, TX_TYPES, type TxCategory, type TxStatus, type TxType } from './constants';
import { FinanceBudget, FinanceConflict, FinanceInvoice, FinanceSyncState, FinanceTransaction } from './models';
import { financialYearOf } from './money';

export function currentFinancialYear(): string {
  return financialYearOf(new Date(), financeConfig().FINANCE_FY_START_MONTH);
}

/** Financial years that have records, plus the current one, newest first. */
export async function financialYears(): Promise<string[]> {
  await connectDb();
  const used = (await FinanceTransaction.distinct('financialYear')) as string[];
  return [...new Set([currentFinancialYear(), ...used])].sort().reverse();
}

export function cleanFy(value: string | undefined, years: string[]): string {
  return value && years.includes(value) ? value : (years[0] ?? currentFinancialYear());
}

export interface TxFilter { fy: string; type?: string; status?: string; category?: string; q?: string; noProof?: boolean }

export async function listTransactions(f: TxFilter, limit = 500) {
  await connectDb();
  const query: Record<string, unknown> = { financialYear: f.fy };
  if (f.type && (TX_TYPES as readonly string[]).includes(f.type)) query.type = f.type as TxType;
  if (f.status && (TX_STATUSES as readonly string[]).includes(f.status)) query.status = f.status as TxStatus;
  if (f.category && (CATEGORY_KEYS as readonly string[]).includes(f.category)) query.category = f.category as TxCategory;
  if (f.noProof) { query.type = 'expense'; query.status = { $nin: ['void', 'refunded'] }; query['proofNos.0'] = { $exists: false }; }
  if (f.q?.trim()) {
    const safe = f.q.trim().slice(0, 60).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); // literal text search, no regex injection
    query.$or = [{ description: { $regex: safe, $options: 'i' } }, { counterparty: { $regex: safe, $options: 'i' } }, { txId: { $regex: safe, $options: 'i' } }, { eventRef: { $regex: safe, $options: 'i' } }];
  }
  return FinanceTransaction.find(query).sort({ date: -1, createdAt: -1 }).limit(limit).lean();
}

export async function summary(fy: string) {
  await connectDb();
  const rows = await FinanceTransaction.aggregate<{ _id: { type: TxType; status: TxStatus; category: TxCategory }; total: number; count: number }>([
    { $match: { financialYear: fy } },
    { $group: { _id: { type: '$type', status: '$status', category: '$category' }, total: { $sum: '$amountPence' }, count: { $sum: 1 } } },
  ]);
  const s = { incomePaid: 0, expensePaid: 0, outstandingIncome: 0, outstandingCount: 0, outstandingExpense: 0, records: 0, byCategory: new Map<string, number>() };
  for (const r of rows) {
    s.records += r.count;
    if (r._id.status === 'void') continue;
    if (r._id.status === 'paid') {
      if (r._id.type === 'income') s.incomePaid += r.total; else s.expensePaid += r.total;
      s.byCategory.set(r._id.category, (s.byCategory.get(r._id.category) ?? 0) + r.total);
    }
    if (r._id.status === 'outstanding') {
      if (r._id.type === 'income') { s.outstandingIncome += r.total; s.outstandingCount += r.count; } else s.outstandingExpense += r.total;
    }
  }
  const budgets = await FinanceBudget.find({ financialYear: fy }).lean();
  return { ...s, net: s.incomePaid - s.expensePaid, budgets };
}

export async function listInvoices(fy?: string) {
  await connectDb();
  const docs = await FinanceInvoice.find({}).sort({ issueDate: -1 }).limit(300).lean();
  if (!fy) return docs;
  const start = financeConfig().FINANCE_FY_START_MONTH;
  return docs.filter((d) => financialYearOf(d.issueDate, start) === fy);
}

export async function syncState(provider: string) {
  await connectDb();
  const [state, openConflicts] = await Promise.all([
    FinanceSyncState.findById(provider).lean(),
    FinanceConflict.find({ provider, resolved: false }).sort({ createdAt: -1 }).limit(100).lean(),
  ]);
  return { state, openConflicts };
}

/** Accounts that can be linked to a payment (name + member number only). */
export async function memberOptions() {
  await connectDb();
  const docs = await Account.find({}, { sdkAccountId: 1, sdkMemberId: 1, discordDisplayName: 1, discordUsername: 1 }).sort({ sdkMemberId: 1 }).limit(1000).lean();
  return docs.map((a) => ({ id: a.sdkAccountId, label: `${a.discordDisplayName ?? a.discordUsername} (${a.sdkMemberId})` }));
}

/** Fixture & Event Officer view: who has paid for which event. No amounts, no other finance data. */
export async function eventPaymentStatus(fy: string) {
  await connectDb();
  return FinanceTransaction.find({ financialYear: fy, category: 'event_fee', status: { $ne: 'void' } }, { txId: 1, date: 1, eventRef: 1, counterparty: 1, status: 1, memberAccountId: 1 })
    .sort({ eventRef: 1, counterparty: 1 }).limit(1000).lean();
}

/** A member's own payments and invoices — filtered by their own account ID on the server. */
export async function memberPayments(accountId: string) {
  await connectDb();
  await migrateFinanceIds();
  const [txs, invoices] = await Promise.all([
    FinanceTransaction.find({ memberAccountId: accountId, status: { $ne: 'void' } }).sort({ date: -1 }).limit(200).lean(),
    FinanceInvoice.find({ memberAccountId: accountId, status: { $in: ['issued', 'paid'] } }).sort({ issueDate: -1 }).limit(100).lean(),
  ]);
  return { txs, invoices };
}
