import 'server-only';
import { connectDb } from './db';

export interface RosterMember { discordId: string; username: string; displayName: string; roles: string[]; joinedAt: Date | null }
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
