import 'server-only';
import { connectDb } from './db';
import { Account } from './models';

/**
 * READ-ONLY access to SDK Guardian's database (same Atlas cluster, database GUARDIAN_DB_NAME).
 * The website never writes to Guardian's collections — all moderation actions happen in Discord.
 */
export const CASE_TYPES = ['warn', 'timeout', 'untimeout', 'kick', 'ban', 'unban', 'purge'] as const;
export type CaseType = (typeof CASE_TYPES)[number];
export const CASE_LABEL: Record<CaseType, string> = { warn: '⚠️ Warn', timeout: '⏱️ Timeout', untimeout: '↩️ Timeout removed', kick: '👢 Kick', ban: '⛔ Ban', unban: '↩️ Unban', purge: '🧹 Purge' };
export const REPORT_LABEL = { open: 'Open', taken: 'Taken', resolved: 'Resolved', closed: 'Closed' } as const;

export interface ModCaseRow {
  caseNumber: number; type: CaseType; targetId: string | null; moderatorId: string; reason: string;
  durationMinutes: number | null; messageCount: number | null; status: 'active' | 'revoked'; createdAt: Date;
}
export interface ReportRow {
  caseNumber: number; reporterId: string; reportedId: string | null; status: keyof typeof REPORT_LABEL;
  handlerId: string | null; createdAt: Date; closedAt: Date | null;
}
export interface GuardianStatus { online: boolean; detail: string; startedAt: Date | null }

async function gdb() {
  const m = await connectDb();
  return m.connection.useDb(process.env.GUARDIAN_DB_NAME?.trim() || 'sdk-guardian', { useCache: true });
}

export async function guardianStatus(): Promise<GuardianStatus> {
  try {
    const doc = await (await gdb()).collection('bot_status').findOne({ _id: 'sdk-guardian' as never });
    if (!doc) return { online: false, detail: 'No heartbeat yet — update and restart SDK Guardian', startedAt: null };
    const last = doc.lastHeartbeat instanceof Date ? doc.lastHeartbeat : null;
    const age = last ? Math.round((Date.now() - last.getTime()) / 1000) : Infinity;
    const startedAt = doc.startedAt instanceof Date ? doc.startedAt : null;
    if (doc.online === true && age <= 90) return { online: true, detail: `Last seen ${age}s ago · ping ${Number(doc.pingMs) || 0} ms`, startedAt };
    const when = (doc.stoppedAt instanceof Date ? doc.stoppedAt : last)?.toLocaleString('en-GB', { timeZone: 'Europe/London', dateStyle: 'short', timeStyle: 'short' });
    return { online: false, detail: `${doc.online === false ? 'Stopped' : 'No heartbeat'}${when ? ` · last seen ${when}` : ''}`, startedAt: null };
  } catch {
    return { online: false, detail: 'Could not read Guardian status', startedAt: null };
  }
}

export async function listModCases(opts: { type?: CaseType; targetIds?: string[] }): Promise<ModCaseRow[]> {
  const filter: Record<string, unknown> = {};
  if (opts.type) filter.type = opts.type;
  if (opts.targetIds) filter.targetId = { $in: opts.targetIds };
  return (await gdb()).collection('modcases')
    .find(filter, { projection: { caseNumber: 1, type: 1, targetId: 1, moderatorId: 1, reason: 1, durationMinutes: 1, messageCount: 1, status: 1, createdAt: 1 } })
    .sort({ createdAt: -1 }).limit(200).toArray() as unknown as Promise<ModCaseRow[]>;
}

export async function listReports(): Promise<ReportRow[]> {
  return (await gdb()).collection('reportcases')
    .find({}, { projection: { caseNumber: 1, reporterId: 1, reportedId: 1, status: 1, handlerId: 1, createdAt: 1, closedAt: 1 } })
    .sort({ createdAt: -1 }).limit(200).toArray() as unknown as Promise<ReportRow[]>;
}

/** Counts for this calendar month (UK). */
export async function monthSummary(): Promise<{ byType: Partial<Record<CaseType, number>>; openReports: number }> {
  const now = new Date();
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const db = await gdb();
  const agg = await db.collection('modcases').aggregate<{ _id: CaseType; n: number }>([{ $match: { createdAt: { $gte: start } } }, { $group: { _id: '$type', n: { $sum: 1 } } }]).toArray();
  const openReports = await db.collection('reportcases').countDocuments({ status: { $in: ['open', 'taken'] } });
  return { byType: Object.fromEntries(agg.map((a) => [a._id, a.n])), openReports };
}

/** Discord ID → display name, for members with an SDK account. Others show their ID. */
export async function namesFor(ids: (string | null)[]): Promise<Map<string, string>> {
  const unique = [...new Set(ids.filter((x): x is string => !!x && /^\d{15,25}$/.test(x)))];
  if (!unique.length) return new Map();
  await connectDb();
  const accounts = await Account.find({ discordId: { $in: unique } }, { discordId: 1, discordUsername: 1, discordDisplayName: 1 }).lean();
  return new Map(accounts.map((a) => [a.discordId, a.discordDisplayName || a.discordUsername]));
}

/** Member search by SDK account name or raw Discord ID → Discord IDs. */
export async function searchMemberIds(q: string): Promise<string[]> {
  const term = q.trim();
  if (/^\d{15,25}$/.test(term)) return [term];
  await connectDb();
  const rx = new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  const accounts = await Account.find({ $or: [{ discordUsername: rx }, { discordDisplayName: rx }] }, { discordId: 1 }).limit(50).lean();
  return accounts.map((a) => a.discordId);
}
