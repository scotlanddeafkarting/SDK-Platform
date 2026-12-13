'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { audit } from '@/lib/audit';
import { connectDb } from '@/lib/db';
import { requireFinance } from '@/lib/finance/access';
import { CATEGORY_KEYS, TX_METHODS, TX_STATUSES, categoryType, type TxCategory } from '@/lib/finance/constants';
import { FinanceBudget, FinanceConflict, FinanceInvoice, FinanceTransaction, INVOICE_RE, PROOF_RE, TX_ID_RE, nextNumber } from '@/lib/finance/models';
import { financialYearRange, parseIsoDate, parsePence } from '@/lib/finance/money';
import { PROVIDERS } from '@/lib/finance/providers';
import { createTransaction, updateTransaction } from '@/lib/finance/service';
import { syncSoon } from '@/lib/finance/auto-sync';
import { addProof, removeProof } from '@/lib/finance/proofs';
import { financeConfig } from '@/lib/finance/config';
import { Account } from '@/lib/models';

/** Server Actions for finance. Every action re-checks permission on the server and is audited. */

const back = (path: string, msg: string, kind: 'ok' | 'error' = 'ok'): never =>
  redirect(`${path}${path.includes('?') ? '&' : '?'}${kind}=${encodeURIComponent(msg.slice(0, 200))}`);

function str(fd: FormData, k: string) { const v = fd.get(k); return typeof v === 'string' ? v.trim() : ''; }

const money = z.string().transform((v, ctx) => { const p = parsePence(v); if (p === null) { ctx.addIssue({ code: 'custom', message: 'Enter an amount like 25 or 25.50' }); return z.NEVER; } return p; });
const date = z.string().transform((v, ctx) => { const d = parseIsoDate(v); if (!d) { ctx.addIssue({ code: 'custom', message: 'Enter a valid date' }); return z.NEVER; } return d; });

const txSchema = z.object({
  category: z.enum(CATEGORY_KEYS),
  amount: money,
  date,
  description: z.string().min(2, 'Description is required').max(300),
  counterparty: z.string().max(120),
  memberAccountId: z.string().max(40),
  eventRef: z.string().max(120),
  method: z.enum(TX_METHODS),
  status: z.enum(TX_STATUSES),
});

async function checkMember(id: string) {
  if (!id) return null;
  if (!/^[0-9a-f-]{36}$/i.test(id) || !(await Account.exists({ sdkAccountId: id }))) throw new Error('Linked member not found');
  return id;
}

export async function saveTransaction(fd: FormData): Promise<void> {
  const { user } = await requireFinance('manage');
  const txId = str(fd, 'txId');
  const returnTo = txId ? `/staff/finance/transactions/${txId}` : '/staff/finance/transactions';
  const parsed = txSchema.safeParse(Object.fromEntries(['category', 'amount', 'date', 'description', 'counterparty', 'memberAccountId', 'eventRef', 'method', 'status'].map((k) => [k, str(fd, k)])));
  if (!parsed.success) back(returnTo, parsed.error.issues[0]?.message ?? 'Check the form', 'error');
  const v = parsed.data!;
  const actor = { accountId: user.accountId, discordId: user.discordId, label: user.displayName };
  try {
    await connectDb();
    const input = { category: v.category, amountPence: v.amount, date: v.date, description: v.description, counterparty: v.counterparty, memberAccountId: await checkMember(v.memberAccountId), eventRef: v.eventRef || null, method: v.method, status: v.status };
    if (txId) {
      if (!TX_ID_RE.test(txId)) throw new Error('Invalid record');
      await updateTransaction(txId, Number(str(fd, 'version')) || null, input, actor);
      syncSoon({ accountId: user.accountId, discordId: user.discordId });
    } else {
      const doc = await createTransaction(input, actor);
      syncSoon({ accountId: user.accountId, discordId: user.discordId });
      revalidatePath('/staff/finance', 'layout');
      back(`/staff/finance/transactions/${doc.txId}`, 'Record saved');
    }
  } catch (err) {
    if (err && typeof err === 'object' && 'digest' in err) throw err; // let redirects through
    back(returnTo, err instanceof Error ? err.message : 'Could not save', 'error');
  }
  revalidatePath('/staff/finance', 'layout');
  back(returnTo, 'Record saved');
}

/* ── Invoices ── */
const lineSchema = z.object({ description: z.string().min(1).max(200), quantity: z.coerce.number().int().min(1).max(999), unit: money });

export async function createInvoice(fd: FormData): Promise<void> {
  const { user } = await requireFinance('manage');
  const base = z.object({ billTo: z.string().min(2, 'Bill to is required').max(120), memberAccountId: z.string().max(40), issueDate: date, dueDate: date, category: z.enum(CATEGORY_KEYS), eventRef: z.string().max(120), notes: z.string().max(500) })
    .safeParse(Object.fromEntries(['billTo', 'memberAccountId', 'issueDate', 'dueDate', 'category', 'eventRef', 'notes'].map((k) => [k, str(fd, k)])));
  if (!base.success) back('/staff/finance/invoices', base.error.issues[0]?.message ?? 'Check the form', 'error');
  const b = base.data!;
  if (categoryType(b.category) !== 'income') back('/staff/finance/invoices', 'Invoices must use an income category', 'error');
  const lines = [];
  for (let i = 0; i < 5; i++) {
    const d = str(fd, `line${i}_description`);
    if (!d) continue;
    const l = lineSchema.safeParse({ description: d, quantity: str(fd, `line${i}_quantity`) || '1', unit: str(fd, `line${i}_unit`) });
    if (!l.success) back('/staff/finance/invoices', `Line ${i + 1}: ${l.error.issues[0]?.message}`, 'error');
    lines.push({ description: l.data!.description, quantity: l.data!.quantity, unitPence: l.data!.unit });
  }
  if (lines.length === 0) back('/staff/finance/invoices', 'Add at least one line', 'error');
  if (b.dueDate < b.issueDate) back('/staff/finance/invoices', 'Due date must be on or after the issue date', 'error');
  await connectDb();
  let memberAccountId: string | null = null;
  try { memberAccountId = await checkMember(b.memberAccountId); } catch (e) { back('/staff/finance/invoices', (e as Error).message, 'error'); }
  const invoiceNo = await nextNumber('INV', b.issueDate.getUTCFullYear(), 4);
  const totalPence = lines.reduce((s, l) => s + l.quantity * l.unitPence, 0);
  await FinanceInvoice.create({ invoiceNo, billTo: b.billTo, memberAccountId, lines, totalPence, issueDate: b.issueDate, dueDate: b.dueDate, category: b.category, eventRef: b.eventRef || null, notes: b.notes, status: 'draft', createdBy: user.accountId, updatedBy: user.accountId });
  await audit({ actorAccountId: user.accountId, actorDiscordId: user.discordId, action: 'finance.invoice_created', targetId: invoiceNo, after: { billTo: b.billTo, totalPence, status: 'draft' } });
  revalidatePath('/staff/finance', 'layout');
  back(`/staff/finance/invoices?doc=${invoiceNo}`, 'Invoice saved as a draft');
}

export async function changeInvoiceStatus(fd: FormData): Promise<void> {
  const { user } = await requireFinance('manage');
  const invoiceNo = str(fd, 'invoiceNo');
  const to = z.enum(['issued', 'paid', 'void']).safeParse(str(fd, 'to'));
  if (!INVOICE_RE.test(invoiceNo) || !to.success) back('/staff/finance/invoices', 'Invalid request', 'error');
  await connectDb();
  const inv = await FinanceInvoice.findOne({ invoiceNo });
  if (!inv) back('/staff/finance/invoices', 'Invoice not found', 'error');
  const allowed: Record<string, string[]> = { draft: ['issued', 'void'], issued: ['paid', 'void'], paid: [], void: [] };
  if (!allowed[inv!.status]!.includes(to.data!)) back(`/staff/finance/invoices?doc=${invoiceNo}`, `An invoice that is ${inv!.status} cannot be marked ${to.data}`, 'error');
  const before = inv!.status;
  if (to.data === 'paid' && !inv!.paidTxId) {
    const method = z.enum(TX_METHODS).safeParse(str(fd, 'method'));
    const paidOn = parseIsoDate(str(fd, 'paidOn'));
    if (!method.success || !paidOn) back(`/staff/finance/invoices?doc=${invoiceNo}`, 'Choose the payment method and date', 'error');
    // Creates exactly one income record for this invoice (duplicate-safe).
    const existing = await FinanceTransaction.findOne({ invoiceNo }).lean();
    const tx = existing ?? (await createTransaction({ category: inv!.category as TxCategory, amountPence: inv!.totalPence, date: paidOn!, description: `Invoice ${invoiceNo}`, counterparty: inv!.billTo, memberAccountId: inv!.memberAccountId, eventRef: inv!.eventRef, method: method.data!, status: 'paid', invoiceNo }, { accountId: user.accountId, discordId: user.discordId, label: user.displayName }));
    inv!.paidTxId = tx.txId;
  }
  inv!.status = to.data!;
  inv!.updatedBy = user.accountId;
  await inv!.save();
  await audit({ actorAccountId: user.accountId, actorDiscordId: user.discordId, action: 'finance.invoice_status_changed', targetId: invoiceNo, before, after: { status: inv!.status, paidTxId: inv!.paidTxId } });
  revalidatePath('/staff/finance', 'layout');
  back(`/staff/finance/invoices?doc=${invoiceNo}`, `Invoice marked ${to.data}`);
}

/* ── Budgets ── */
export async function saveBudgets(fd: FormData): Promise<void> {
  const { user } = await requireFinance('manage');
  const fy = str(fd, 'fy');
  if (!financialYearRange(fy, financeConfig().FINANCE_FY_START_MONTH)) back('/staff/finance/budgets', 'Invalid financial year', 'error');
  await connectDb();
  const changes: Record<string, { before: number | null; after: number | null }> = {};
  for (const cat of CATEGORY_KEYS) {
    const raw = str(fd, `budget_${cat}`);
    const existing = await FinanceBudget.findOne({ financialYear: fy, category: cat }).lean();
    if (!raw) {
      if (existing) { await FinanceBudget.deleteOne({ _id: existing._id }); changes[cat] = { before: existing.amountPence, after: null }; }
      continue;
    }
    const pence = raw === '0' ? 0 : parsePence(raw);
    if (pence === null) back(`/staff/finance/budgets?fy=${fy}`, `Budget for ${cat} is not a valid amount`, 'error');
    if (existing?.amountPence === pence) continue;
    await FinanceBudget.updateOne({ financialYear: fy, category: cat }, { $set: { amountPence: pence, updatedBy: user.accountId } }, { upsert: true });
    changes[cat] = { before: existing?.amountPence ?? null, after: pence };
  }
  if (Object.keys(changes).length) await audit({ actorAccountId: user.accountId, actorDiscordId: user.discordId, action: 'finance.budget_updated', targetId: fy, before: Object.fromEntries(Object.entries(changes).map(([k, v]) => [k, v.before])), after: Object.fromEntries(Object.entries(changes).map(([k, v]) => [k, v.after])) });
  revalidatePath('/staff/finance', 'layout');
  back(`/staff/finance/budgets?fy=${fy}`, Object.keys(changes).length ? 'Budgets saved' : 'No changes');
}

/* ── Integrations ── */
export async function verifyGoogleSheets(): Promise<void> {
  const { user } = await requireFinance('manage');
  try {
    const r = await PROVIDERS.google_sheets.verify();
    await audit({ actorAccountId: user.accountId, actorDiscordId: user.discordId, action: 'finance.integration_verified', targetId: 'google_sheets', after: { spreadsheet: r.title } });
    revalidatePath('/staff/finance', 'layout');
    back('/staff/finance/integrations', `Connected to "${r.title}"`);
  } catch (err) {
    if (err && typeof err === 'object' && 'digest' in err) throw err;
    back('/staff/finance/integrations', err instanceof Error ? err.message : 'Connection failed', 'error');
  }
}

export async function syncGoogleSheets(fd?: FormData): Promise<void> {
  const { user } = await requireFinance('manage');
  const raw = fd ? str(fd, 'returnTo') : '';
  const returnTo = /^\/staff\/finance(\/[a-z-]+)?$/.test(raw) ? raw : '/staff/finance/integrations';
  try {
    const r = await PROVIDERS.google_sheets.sync({ accountId: user.accountId, discordId: user.discordId });
    revalidatePath('/staff/finance', 'layout');
    back(returnTo, `Sync complete: ${r.pushed} sent to the Sheet, ${r.pulled} updated from the Sheet, ${r.created} new from the Sheet, ${r.conflicts} need checking`);
  } catch (err) {
    if (err && typeof err === 'object' && 'digest' in err) throw err;
    back(returnTo, err instanceof Error ? err.message : 'Sync failed', 'error');
  }
}

export async function resolveConflict(fd: FormData): Promise<void> {
  const { user } = await requireFinance('manage');
  const id = str(fd, 'id');
  const choice = z.enum(['keep_website', 'keep_sheet', 'dismissed']).safeParse(str(fd, 'choice'));
  if (!isValidObjectId(id) || !choice.success) back('/staff/finance/integrations', 'Invalid request', 'error');
  await connectDb();
  const c = await FinanceConflict.findOne({ _id: id, resolved: false });
  if (!c) back('/staff/finance/integrations', 'Already resolved', 'error');
  if (c!.txId && choice.data !== 'dismissed') {
    // keep_website: next sync overwrites the Sheet row. keep_sheet: next sync copies the Sheet row in.
    // "No longer in the Sheet" + keep_website: clear sheetHash so the next sync adds the row back once.
    const missing = c!.reason.startsWith('This record is no longer in the Sheet');
    const set = choice.data === 'keep_website' ? { sheetHash: missing ? null : c!.rowHash, sheetSyncedAt: null } : { sheetSyncedAt: new Date(Date.now() + 2000) };
    await FinanceTransaction.updateOne({ txId: c!.txId }, { $set: set }, { timestamps: false });
  }
  c!.resolved = true; c!.resolution = choice.data!; c!.resolvedBy = user.accountId;
  await c!.save();
  await audit({ actorAccountId: user.accountId, actorDiscordId: user.discordId, action: 'finance.conflict_resolved', targetId: c!.txId ?? `row-${c!.rowNumber}`, after: { resolution: choice.data } });
  revalidatePath('/staff/finance', 'layout');
  back('/staff/finance/integrations', 'Saved. Run "Sync now" to apply it.');
}


/** Dismiss every open item in "Needs review" at once (after fixing the Sheet). Audited. */
export async function dismissAllConflicts(): Promise<void> {
  const { user } = await requireFinance('manage');
  await connectDb();
  const r = await FinanceConflict.updateMany({ resolved: false }, { $set: { resolved: true, resolution: 'dismissed', resolvedBy: user.accountId } });
  await audit({ actorAccountId: user.accountId, actorDiscordId: user.discordId, action: 'finance.conflict_resolved', targetId: 'all', after: { resolution: 'dismissed', count: r.modifiedCount } });
  revalidatePath('/staff/finance', 'layout');
  back('/staff/finance/integrations', `Dismissed ${r.modifiedCount} items. Run "Sync now" to check again.`);
}

/** Attach a proof photo/PDF to a record. finance.manage only. */
export async function uploadProof(fd: FormData): Promise<void> {
  const { user } = await requireFinance('manage');
  const txId = str(fd, 'txId');
  if (!TX_ID_RE.test(txId)) back('/staff/finance/transactions', 'Unknown record', 'error');
  const path = `/staff/finance/transactions/${txId}`;
  const file = fd.get('proof');
  if (!(file instanceof File) || file.size === 0) back(path, 'Choose a photo or PDF first.', 'error');
  let proofNo = '';
  try {
    proofNo = await addProof(txId, file as File, { accountId: user.accountId, discordId: user.discordId, label: user.displayName });
  } catch (e) { back(path, e instanceof Error ? e.message : 'Upload failed', 'error'); }
  syncSoon({ accountId: user.accountId, discordId: user.discordId });
  revalidatePath(path);
  back(path, `Proof ${proofNo} attached. It will show in the Sheet's Receipt / Ref column after the next sync.`);
}

export async function deleteProof(fd: FormData): Promise<void> {
  const { user } = await requireFinance('manage');
  const txId = str(fd, 'txId'); const proofNo = str(fd, 'proofNo');
  if (!TX_ID_RE.test(txId) || !PROOF_RE.test(proofNo)) back('/staff/finance/transactions', 'Unknown proof', 'error');
  const actor = { accountId: user.accountId, discordId: user.discordId, label: user.displayName };
  await removeProof(proofNo, actor);
  syncSoon(actor);
  revalidatePath(`/staff/finance/transactions/${txId}`);
  back(`/staff/finance/transactions/${txId}`, `Proof ${proofNo} removed.`);
}
