import 'server-only';
import { audit } from '../../audit';
import { connectDb } from '../../db';
import { financeConfig } from '../config';
import { FinanceConflict, FinanceSyncState, FinanceTransaction, normaliseTxId, type TransactionDoc } from '../models';
import { migrateFinanceIds } from '../migrate-ids';
import { decide } from '../sheet-mapping';
import { sdkLayout, treasurerLayout, type SheetLayout } from '../sheet-layouts';
import { createTransaction, updateTransaction, type Actor } from '../service';
import { SheetsClient } from './google-client';
import type { FinanceProvider, ProviderStatus, SyncResult } from './types';

const ID = 'google_sheets';
const LOCK_MINUTES = 10;

function client() {
  const c = financeConfig();
  if (!c.googleConfigured) throw new Error(c.configProblem ?? 'Google Sheets is not enabled');
  const L: SheetLayout = c.GOOGLE_SHEETS_LAYOUT === 'treasurer' ? treasurerLayout : sdkLayout;
  return { api: new SheetsClient(c.GOOGLE_SERVICE_ACCOUNT_EMAIL!, c.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY!, c.GOOGLE_SHEETS_SPREADSHEET_ID!), tab: c.GOOGLE_SHEETS_TAB, L };
}

const q = (tab: string) => `'${tab.replace(/'/g, "''")}'`;

async function ensureTab(api: SheetsClient, tab: string, L: SheetLayout): Promise<string> {
  const meta = await api.metadata();
  if (!meta.tabs.includes(tab)) {
    if (L.requiredHeaders < L.headers.length) throw new Error(`The tab "${tab}" was not found in the spreadsheet. Check GOOGLE_SHEETS_TAB.`);
    await api.addTab(tab);
  }
  const header = (await api.read(`${q(tab)}!A1:${L.lastCol}1`))[0] ?? [];
  const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  if (header.length === 0 && L.requiredHeaders === L.headers.length) {
    await api.writeMany([{ range: `${q(tab)}!A1:${L.lastCol}1`, values: [[...L.headers]] }]);
  } else if (L.headers.slice(0, L.requiredHeaders).some((h, i) => !same(header[i] ?? '', h))) {
    throw new Error(`The "${tab}" tab has different column headings. Row 1 must start: ${L.headers.slice(0, L.requiredHeaders).join(' | ')}`);
  } else if (L.headers.slice(L.requiredHeaders).some((h, i) => !same(header[L.requiredHeaders + i] ?? '', h))) {
    // Treasurer layout: add the "SDK ID" heading in column K (columns A–J are never changed).
    const col = String.fromCharCode(65 + L.requiredHeaders);
    if ((header[L.requiredHeaders] ?? '').trim()) throw new Error(`Column ${col} of "${tab}" is already used. It must be empty for the SDK ID.`);
    await api.writeMany([{ range: `${q(tab)}!${col}1:${L.lastCol}1`, values: [[...L.headers.slice(L.requiredHeaders)]] }]);
  }
  return meta.title;
}

/** Saves sync bookkeeping without changing updatedAt (so it does not count as a website edit). */
async function markSynced(L: SheetLayout, txId: string, row: string[]) {
  await FinanceTransaction.updateOne({ txId }, { $set: { sheetHash: L.hash(row), sheetSyncedAt: new Date() } }, { timestamps: false });
}

async function recordConflict(L: SheetLayout, c: { txId: string | null; rowNumber: number | null; reason: string; row: string[] }) {
  const exists = await FinanceConflict.exists({ provider: ID, resolved: false, txId: c.txId, rowNumber: c.txId ? null : c.rowNumber, reason: c.reason });
  if (exists) return false;
  await FinanceConflict.create({ provider: ID, txId: c.txId, rowNumber: c.txId ? null : c.rowNumber, reason: c.reason, sheetValues: c.row.slice(0, 16), rowHash: L.hash(c.row) });
  return true;
}

const appUrl = () => process.env.APP_URL ?? '';
const siteChanged = (t: Pick<TransactionDoc, 'sheetSyncedAt' | 'updatedAt'>) => !t.sheetSyncedAt || t.updatedAt.getTime() > t.sheetSyncedAt.getTime() + 1000;

export const googleSheetsProvider: FinanceProvider = {
  status(): ProviderStatus {
    const c = financeConfig();
    return { id: ID, label: 'Google Sheets', enabled: c.GOOGLE_SHEETS_ENABLED === 'true', configured: c.googleConfigured, problem: c.configProblem };
  },

  async verify() {
    const { api, tab, L } = client();
    const title = await ensureTab(api, tab, L);
    await connectDb();
    await FinanceSyncState.updateOne({ _id: ID }, { $set: { verifiedAt: new Date(), sheetTitle: title, lastError: null } }, { upsert: true });
    return { title };
  },

  async sync(actorIds): Promise<SyncResult> {
    await connectDb();
    await migrateFinanceIds();
    const now = new Date();
    // Lock: only one sync at a time (stale locks expire after 10 minutes).
    const lock = await FinanceSyncState.findOneAndUpdate(
      { _id: ID, $or: [{ running: { $ne: true } }, { runningSince: { $lt: new Date(now.getTime() - LOCK_MINUTES * 60_000) } }] },
      { $set: { running: true, runningSince: now, lastAttemptAt: now } },
      { upsert: true, returnDocument: 'after' },
    ).catch((e: { code?: number }) => { if (e.code === 11000) return null; throw e; });
    if (!lock) throw new Error('A sync is already running. Try again in a moment.');

    const actor: Actor = { accountId: actorIds.accountId, discordId: actorIds.discordId, label: 'Google Sheets sync' };
    const result: SyncResult = { pushed: 0, pulled: 0, created: 0, conflicts: 0, skipped: 0, messages: [] };
    try {
      const { api, tab, L } = client();
      const title = await ensureTab(api, tab, L);
      const rows = await api.read(`${q(tab)}!A2:${L.lastCol}`);
      const rng = (n: number) => `${q(tab)}!A${n}:${L.lastCol}${n}`;

      // Index Sheet rows by ID (row 2 = index 0). Duplicate IDs become conflicts.
      const byId = new Map<string, { rowNumber: number; row: string[] }>();
      const newRows: { rowNumber: number; row: string[] }[] = [];
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i]!;
        const rowNumber = i + 2;
        if (row.every((c) => !String(c ?? '').trim())) continue; // blank row
        const id = normaliseTxId(String(row[L.idIndex] ?? '').trim()); // old FIN- numbers in the Sheet are rewritten on the next push
        if (!id) { newRows.push({ rowNumber, row }); continue; }
        if (byId.has(id)) {
          result.messages.push(`Duplicate ID ${id} on row ${rowNumber}`);
          if (await recordConflict(L, { txId: id, rowNumber, reason: `Duplicate ID in the Sheet (row ${rowNumber}) — this row was ignored`, row })) result.conflicts++;
          continue;
        }
        byId.set(id, { rowNumber, row });
      }

      const updates: { range: string; values: string[][] }[] = [];
      const afterWrite: { txId: string; row: string[] }[] = [];
      const appends: string[][] = [];
      const appendIds: string[] = [];

      const txs = await FinanceTransaction.find({}).sort({ createdAt: 1 }).lean();
      const known = new Set<string>();
      for (const t of txs) {
        known.add(t.txId);
        const inSheet = byId.get(t.txId);
        if (!inSheet) {
          if (!L.include(t)) continue;
          // Safety: a record that was already in the Sheet is never added again automatically
          // (its row may have been deleted, or its ID changed). The Treasurer decides instead.
          if (t.sheetHash) {
            if (await recordConflict(L, { txId: t.txId, rowNumber: null, reason: 'This record is no longer in the Sheet (row deleted or SDK ID changed). Choose "Keep website" to add it back.', row: L.toRow({ ...t, appUrl: appUrl() }) })) result.conflicts++;
            continue;
          }
          const row = L.toRow({ ...t, appUrl: appUrl() }); appends.push(row); appendIds.push(t.txId); continue;
        }
        const decision = decide({ lastHash: t.sheetHash, currentRowHash: L.hash(inSheet.row), siteChangedSinceSync: siteChanged(t) });
        if (decision === 'in_sync') continue;
        if (decision === 'push_site') {
          const row = L.toRow({ ...t, appUrl: appUrl() });
          updates.push({ range: rng(inSheet.rowNumber), values: [row] });
          afterWrite.push({ txId: t.txId, row });
          result.pushed++;
          continue;
        }
        if (decision === 'conflict') {
          if (await recordConflict(L, { txId: t.txId, rowNumber: inSheet.rowNumber, reason: 'Changed on both the website and the Sheet since the last sync', row: inSheet.row })) result.conflicts++;
          else result.skipped++;
          continue;
        }
        // pull_sheet: apply a valid edit made in the Sheet
        const parsed = L.parse(inSheet.row);
        if (!parsed.ok) { if (await recordConflict(L, { txId: t.txId, rowNumber: inSheet.rowNumber, reason: `Invalid edit in the Sheet: ${parsed.error}`, row: inSheet.row })) result.conflicts++; else result.skipped++; continue; }
        const v = parsed.value;
        const saved = await updateTransaction(t.txId, t.version, { enteredBy: v.enteredBy, category: v.category, amountPence: v.status === 'void' ? t.amountPence : v.amountPence, date: v.date, description: v.description, counterparty: v.counterparty, memberAccountId: v.memberAccountId, eventRef: v.eventRef, method: v.method, status: v.status }, actor, 'google_sheets');
        const row = L.toRow({ ...saved.toObject(), appUrl: appUrl() });
        updates.push({ range: rng(inSheet.rowNumber), values: [row] });
        afterWrite.push({ txId: t.txId, row });
        result.pulled++;
      }

      // IDs in the Sheet that the website does not know
      for (const [id, r] of byId) {
        if (!known.has(id)) { if (await recordConflict(L, { txId: id, rowNumber: r.rowNumber, reason: 'This ID is not on the website (typed by hand, or copied from another sheet)', row: r.row })) result.conflicts++; }
      }

      // New rows typed in the Sheet (no ID yet): validate, import once, write the ID back.
      for (const r of newRows) {
        const parsed = L.parse(r.row);
        if (!parsed.ok) { if (await recordConflict(L, { txId: null, rowNumber: r.rowNumber, reason: `New row could not be imported: ${parsed.error}`, row: r.row })) result.conflicts++; else result.skipped++; continue; }
        const importKey = `${L.hash(r.row)}:${r.rowNumber}`;
        const existing = await FinanceTransaction.findOne({ importKey }).lean();
        const v = parsed.value;
        const t = existing ?? (await createTransaction({ enteredBy: v.enteredBy || 'Google Sheet', category: v.category, amountPence: v.amountPence, date: v.date, description: v.description, counterparty: v.counterparty, memberAccountId: v.memberAccountId, eventRef: v.eventRef, method: v.method, status: v.status }, actor, { source: 'google_sheets', importKey }));
        if (!existing) result.created++;
        const row = L.toRow({ ...t, appUrl: appUrl() });
        updates.push({ range: rng(r.rowNumber), values: [row] });
        afterWrite.push({ txId: t.txId, row });
      }

      // Write to the Sheet, then record what was written.
      await api.writeMany(updates, L.valueInput);
      for (const w of afterWrite) await markSynced(L, w.txId, w.row);
      await api.append(`${q(tab)}!A:${L.lastCol}`, appends, L.valueInput, L.appendMode);
      for (let i = 0; i < appends.length; i++) await markSynced(L, appendIds[i]!, appends[i]!);
      result.pushed += appends.length;

      await FinanceSyncState.updateOne({ _id: ID }, {
        $set: { running: false, runningSince: null, lastSuccessAt: new Date(), verifiedAt: new Date(), lastError: null, sheetTitle: title,
          lastResult: { pushed: result.pushed, pulled: result.pulled, created: result.created, conflicts: result.conflicts, skipped: result.skipped } },
      });
      await audit({ actorAccountId: actorIds.accountId, actorDiscordId: actorIds.discordId, action: 'finance.sync_completed', targetId: ID, after: { ...result, messages: undefined } });
      return result;
    } catch (err) {
      const message = err instanceof Error ? err.message.slice(0, 500) : 'Unknown error';
      await FinanceSyncState.updateOne({ _id: ID }, { $set: { running: false, runningSince: null, lastError: message } });
      await audit({ actorAccountId: actorIds.accountId, actorDiscordId: actorIds.discordId, action: 'finance.sync_failed', targetId: ID, reason: message });
      throw new Error(message);
    }
  },
};
