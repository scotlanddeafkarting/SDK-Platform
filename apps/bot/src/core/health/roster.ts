/**
 * Discord roster snapshot → `bot_status` collection, document `sdk-guardian-roster`, every 5 min.
 * Used by the SDK website staff overview (member counts, who has which role).
 * Contains only Discord IDs, usernames, display names, role names and join dates — no messages,
 * no moderation records. Bots are excluded.
 */
import mongoose from 'mongoose';
import type { Client } from 'discord.js';
import type { Logger } from '../logging/logger.js';

const EVERY_MS = 5 * 60_000;
const DOC_ID = 'sdk-guardian-roster';

async function snapshot(client: Client<true>, guildId: string): Promise<void> {
  const db = mongoose.connection.db;
  const guild = client.guilds.cache.get(guildId);
  if (!db || !guild) return;
  const all = await guild.members.fetch();
  const members = [...all.values()]
    .filter((m) => !m.user.bot)
    .map((m) => ({
      discordId: m.id,
      username: m.user.username,
      displayName: m.displayName,
      avatarUrl: m.displayAvatarURL({ size: 128, extension: 'png' }),
      roles: m.roles.cache
        .filter((r) => r.id !== guild.id)
        .sort((a, b) => b.position - a.position)
        .map((r) => r.name),
      joinedAt: m.joinedAt ?? null,
    }))
    .sort((a, b) => a.displayName.localeCompare(b.displayName));
  await db
    .collection<{ _id: string }>('bot_status')
    .updateOne(
      { _id: DOC_ID },
      { $set: { updatedAt: new Date(), guildName: guild.name, total: members.length, members } },
      { upsert: true },
    );
}

export function startRosterSnapshot(
  client: Client<true>,
  opts: { guildId: string; logger: Logger },
): void {
  const run = (): void => {
    snapshot(client, opts.guildId).catch((error: unknown) => {
      opts.logger.warn({ err: error }, 'Roster snapshot failed');
    });
  };
  run();
  setInterval(run, EVERY_MS).unref();
}
