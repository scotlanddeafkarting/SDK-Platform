import 'server-only';
import type { Connection } from 'mongoose';
import { connectDb } from './db';

export const ATLAS_FREE_MB = 512;
export interface CollStat { db: string; name: string; count: number; mb: number | null }

const LABELS: Record<string, string> = {
  audit_logs: 'Audit log (website)', accounts: 'Accounts & photos', sessions: 'Sign-in sessions', enquiries: 'Tickets', management_profiles: 'Public profiles & photos',
  finance_transactions: 'Finance', safeguarding_reports: 'Safeguarding reports', documents: 'Documents', announcements: 'Announcements',
  bot_jobs: 'Bot jobs (Guardian)', reportcases: 'Discord reports & transcripts', modcases: 'Moderation cases', memberonboardings: 'Rules acceptance', bot_status: 'Guardian status & roster',
};
export const collLabel = (name: string) => LABELS[name] ?? name;

async function statsFor(conn: Connection, dbLabel: string): Promise<CollStat[]> {
  const db = conn.db;
  if (!db) return [];
  const names = (await db.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name).filter((n) => !n.startsWith('system.'));
  return Promise.all(names.map(async (name) => {
    const col = db.collection(name);
    try {
      const [s] = await col.aggregate<{ storageStats: { count: number; size: number; totalIndexSize: number; storageSize?: number } }>([{ $collStats: { storageStats: {} } }]).toArray();
      const bytes = (s?.storageStats.storageSize ?? s?.storageStats.size ?? 0) + (s?.storageStats.totalIndexSize ?? 0);
      return { db: dbLabel, name, count: s?.storageStats.count ?? 0, mb: bytes / 1_048_576 };
    } catch {
      return { db: dbLabel, name, count: await col.estimatedDocumentCount().catch(() => 0), mb: null };
    }
  }));
}

/** Size of the website database and the SDK Guardian database (same Atlas cluster, same 512 MB limit). */
export async function storageReport(): Promise<{ cols: CollStat[]; totalMb: number; complete: boolean }> {
  const m = await connectDb();
  const guardian = m.connection.useDb(process.env.GUARDIAN_DB_NAME?.trim() || 'sdk-guardian', { useCache: true });
  const cols = [...(await statsFor(m.connection, 'Website')), ...(await statsFor(guardian, 'Guardian'))].sort((a, b) => (b.mb ?? 0) - (a.mb ?? 0));
  return { cols, totalMb: cols.reduce((s, c) => s + (c.mb ?? 0), 0), complete: cols.every((c) => c.mb !== null) };
}
