import 'server-only';
import { connectDb } from './db';

export interface RosterMember { discordId: string; username: string; displayName: string; avatarUrl?: string; roles: string[]; joinedAt: Date | null }
export interface Roster { updatedAt: Date; guildName: string; total: number; members: RosterMember[] }

/** Discord member snapshot written by SDK Guardian every 5 min (bot_status/sdk-guardian-roster). */
export async function getRoster(): Promise<Roster | null> {
  try {
    const m = await connectDb();
    const dbName = process.env.GUARDIAN_DB_NAME?.trim() || 'sdk-guardian';
    const doc = await m.connection.useDb(dbName, { useCache: true }).collection('bot_status').findOne({ _id: 'sdk-guardian-roster' as never });
    if (!doc || !(doc.updatedAt instanceof Date)) return null;
    return { updatedAt: doc.updatedAt, guildName: String(doc.guildName ?? ''), total: Number(doc.total) || 0, members: Array.isArray(doc.members) ? (doc.members as RosterMember[]) : [] };
  } catch {
    return null;
  }
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '');
export const hasRole = (m: RosterMember, name: string) => m.roles.some((r) => norm(r) === norm(name));

export interface RulesState { currentVersion: number | null; accepted: Map<string, { version: number; acceptedAt: Date }> }

/** Latest rules acceptance per Discord user, from SDK Guardian's onboarding records. */
export async function getRulesState(discordIds: string[]): Promise<RulesState> {
  const state: RulesState = { currentVersion: null, accepted: new Map() };
  if (discordIds.length === 0) return state;
  try {
    const m = await connectDb();
    const db = m.connection.useDb(process.env.GUARDIAN_DB_NAME?.trim() || 'sdk-guardian', { useCache: true });
    const latest = await db.collection('rulesversions').find({}, { projection: { version: 1 } }).sort({ version: -1 }).limit(1).next();
    state.currentVersion = latest ? Number(latest.version) : null;
    const docs = await db.collection('memberonboardings').find({ userId: { $in: discordIds } }, { projection: { userId: 1, acceptances: 1 } }).toArray();
    for (const d of docs) {
      const list = (Array.isArray(d.acceptances) ? d.acceptances : []) as { version: number; acceptedAt: Date }[];
      const best = list.filter((a) => a.acceptedAt instanceof Date).sort((a, b) => b.version - a.version)[0];
      if (best) state.accepted.set(String(d.userId), best);
    }
  } catch {
    /* Guardian DB unavailable: show as unknown */
  }
  return state;
}
