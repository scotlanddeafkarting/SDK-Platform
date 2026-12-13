import 'server-only';
import { connectDb } from './db';
import { getRoster } from './discord-roster';
import { monthsAgo } from './retention';

export interface DiscordLogRow { at: Date; who: string; area: 'Moderation' | 'Onboarding' | 'Reports' | 'Bot jobs'; what: string; keep: string; due: boolean }

const guardianDb = async () => (await connectDb()).connection.useDb(process.env.GUARDIAN_DB_NAME?.trim() || 'sdk-guardian', { useCache: true });
const mon = (d: Date) => new Date(d).toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'Europe/London' });

/** Read-only activity feed from SDK Guardian's own records (newest first). */
export async function discordLog(limit = 150): Promise<{ rows: DiscordLogRow[]; total: number }> {
  const db = await guardianDb();
  const roster = await getRoster();
  const name = new Map((roster?.members ?? []).map((m) => [m.discordId, m.displayName]));
  const who = (id?: string | null) => (id ? name.get(id) ?? `User ${id.slice(-4)}` : '—');
  const [mods, reports, onboard, jobs, counts] = await Promise.all([
    db.collection('modcases').find({}, { projection: { caseNumber: 1, type: 1, targetId: 1, moderatorId: 1, reason: 1, createdAt: 1, deleteAt: 1, status: 1 } }).sort({ createdAt: -1 }).limit(limit).toArray(),
    db.collection('reportcases').find({}, { projection: { caseNumber: 1, kind: 1, reporterId: 1, handlerId: 1, status: 1, createdAt: 1, closedAt: 1, deleteAt: 1 } }).sort({ createdAt: -1 }).limit(limit).toArray(),
    db.collection('memberonboardings').find({}, { projection: { userId: 1, acceptances: 1 } }).limit(500).toArray(),
    db.collection('bot_jobs').find({ status: { $in: ['done', 'failed'] } }, { projection: { type: 1, status: 1, actorName: 1, createdAt: 1 } }).sort({ createdAt: -1 }).limit(50).toArray(),
    Promise.all(['modcases', 'reportcases', 'bot_jobs'].map((c) => db.collection(c).estimatedDocumentCount().catch(() => 0))),
  ]);
  const rows: DiscordLogRow[] = [];
  for (const m of mods) rows.push({ at: m.createdAt, who: who(m.moderatorId), area: 'Moderation', what: `Case #${m.caseNumber} · ${String(m.type)}${m.targetId ? ` — ${who(m.targetId)}` : ''}${m.reason ? ` (${String(m.reason).slice(0, 80)})` : ''}${m.status === 'revoked' ? ' · revoked' : ''}`, keep: m.deleteAt ? `${mon(m.deleteAt)} (Guardian auto-delete)` : 'Kept (moderation)', due: false });
  for (const r of reports) rows.push({ at: r.createdAt, who: who(r.reporterId), area: 'Reports', what: `Report #${r.caseNumber} opened (${String(r.kind)}) · now ${String(r.status)}${r.handlerId ? ` · handled by ${who(r.handlerId)}` : ''}`, keep: r.closedAt ? `Clearable after close` : 'Kept while open', due: Boolean(r.closedAt) && new Date(r.closedAt) < monthsAgo(12) });
  for (const o of onboard) for (const a of (o.acceptances ?? []) as { version: number; acceptedAt: Date }[]) rows.push({ at: a.acceptedAt, who: who(o.userId), area: 'Onboarding', what: `Accepted rules v${a.version}`, keep: 'Kept (rules evidence)', due: false });
  for (const j of jobs) rows.push({ at: j.createdAt, who: String(j.actorName ?? 'Website'), area: 'Bot jobs', what: `${String(j.type)} · ${String(j.status)}`, keep: '7 days', due: new Date(j.createdAt) < monthsAgo(0.25) });
  rows.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
  return { rows: rows.slice(0, limit), total: counts.reduce((s, n) => s + n, 0) + rows.filter((r) => r.area === 'Onboarding').length };
}

/** What "Clear older than N months" removes on the Discord side: finished bot jobs and CLOSED report cases (with transcripts). Never moderation cases or rules acceptance. */
export function discordClearFilters(months: number) {
  const cut = monthsAgo(months);
  return { jobs: { status: { $in: ['done', 'failed', 'cancelled'] }, createdAt: { $lt: cut } }, reports: { status: { $in: ['resolved', 'closed'] }, closedAt: { $lt: cut } } };
}
export async function countDiscordClear(months: number): Promise<number> {
  const db = await guardianDb(); const f = discordClearFilters(months);
  const [a, b] = await Promise.all([db.collection('bot_jobs').countDocuments(f.jobs), db.collection('reportcases').countDocuments(f.reports)]);
  return a + b;
}
export async function runDiscordClear(months: number): Promise<number> {
  const db = await guardianDb(); const f = discordClearFilters(months);
  const [a, b] = await Promise.all([db.collection('bot_jobs').deleteMany(f.jobs), db.collection('reportcases').deleteMany(f.reports)]);
  return a.deletedCount + b.deletedCount;
}
/** Platform button: finished bot jobs older than 7 days. */
export async function clearFinishedJobs(): Promise<number> {
  const db = await guardianDb();
  const r = await db.collection('bot_jobs').deleteMany({ status: { $in: ['done', 'failed', 'cancelled'] }, createdAt: { $lt: new Date(Date.now() - 7 * 864e5) } });
  return r.deletedCount;
}
