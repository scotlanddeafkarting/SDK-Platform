/**
 * Heartbeat → `bot_status` collection, document `sdk-guardian`, every 30 s.
 * Pattern copied from Cortana (505th): the website reads this document.
 *   Online  = online:true and lastHeartbeat within 90 s.
 *   Offline = clean shutdown (online:false) or a stale heartbeat (crash / server off).
 * Contains no personal data and no moderation records.
 */
import mongoose from 'mongoose';
import type { Client } from 'discord.js';
import type { Logger } from '../logging/logger.js';

const BEAT_MS = 30_000;
const DOC_ID = 'sdk-guardian';

interface StatusDoc {
  _id: string;
  [key: string]: unknown;
}

function collection(): mongoose.mongo.Collection<StatusDoc> | null {
  const db = mongoose.connection.db;
  return db ? db.collection<StatusDoc>('bot_status') : null;
}

async function beat(
  client: Client<true>,
  guildId: string,
  startedAt: Date,
  version: string,
): Promise<void> {
  const col = collection();
  if (!col) return;
  const guild = client.guilds.cache.get(guildId);
  await col.updateOne(
    { _id: DOC_ID },
    {
      $set: {
        online: true,
        botTag: client.user.tag,
        version,
        startedAt,
        lastHeartbeat: new Date(),
        pingMs: Math.max(0, Math.round(client.ws.ping)),
        memoryMb: Math.round(process.memoryUsage().rss / 1_048_576),
        guildName: guild?.name ?? null,
        memberCount: guild?.memberCount ?? null,
        supervised: process.env.pm_id !== undefined,
      },
      $unset: { stoppedAt: '', stopReason: '' },
    },
    { upsert: true },
  );
}

export function startHeartbeat(
  client: Client<true>,
  opts: { guildId: string; startedAt: Date; version: string; logger: Logger },
): void {
  const run = (): void => {
    beat(client, opts.guildId, opts.startedAt, opts.version).catch((error: unknown) => {
      opts.logger.warn({ err: error }, 'Heartbeat failed');
    });
  };
  run();
  setInterval(run, BEAT_MS).unref();
}

/** Clean shutdown → shows offline straight away. A crash shows as a stale heartbeat. */
export async function markOffline(reason: string): Promise<void> {
  const col = collection();
  if (!col) return;
  await col
    .updateOne(
      { _id: DOC_ID },
      { $set: { online: false, stoppedAt: new Date(), stopReason: reason } },
    )
    .catch(() => undefined);
}
