import 'server-only';
import { after } from 'next/server';
import { connectDb } from '../db';
import { financeConfig } from './config';
import { FinanceSyncState } from './models';
import { PROVIDERS } from './providers';

const PULL_EVERY_MS = 2 * 60_000;

/** Run a Google Sheets sync after the response is sent (the page never waits). Errors are recorded on the Integrations page. */
export function syncSoon(actor: { accountId: string; discordId: string }): void {
  if (!financeConfig().googleConfigured) return;
  after(async () => {
    try { await PROVIDERS.google_sheets.sync(actor); } catch { /* lastError is saved by the provider */ }
  });
}

/** Pick up changes typed in the Sheet: at most once every 2 minutes, when someone opens Finance. */
export async function pullIfDue(actor: { accountId: string; discordId: string }): Promise<void> {
  if (!financeConfig().googleConfigured) return;
  try {
    await connectDb();
    const s = await FinanceSyncState.findById('google_sheets', { lastAttemptAt: 1, running: 1 }).lean();
    if (s?.running) return;
    if (s?.lastAttemptAt && Date.now() - new Date(s.lastAttemptAt).getTime() < PULL_EVERY_MS) return;
    syncSoon(actor);
  } catch { /* optional */ }
}
