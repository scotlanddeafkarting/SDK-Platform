import { time, TimestampStyles, type EmbedBuilder, type User } from 'discord.js';
import { createEmbed } from '../../../core/embeds/embedFactory.js';
import { caseTitle } from '../notify.js';
import { countActiveWarnings, listCases } from './caseService.js';

/** A member's moderation history. Used by /history and Apps → View history. */
export async function buildHistoryEmbed(user: User): Promise<EmbedBuilder> {
  const [cases, active] = await Promise.all([listCases(user.id, 25), countActiveWarnings(user.id)]);
  const lines = cases.map(
    (c) =>
      `${caseTitle(c)} · ${time(c.createdAt, TimestampStyles.ShortDate)}\n  ${c.reason.slice(0, 90)}`,
  );
  return createEmbed('info', {
    title: `History for ${user.username}`,
    description:
      `Active warnings: **${active}**\n\n` +
      (lines.length === 0 ? 'No cases on record.' : lines.join('\n').slice(0, 3800)) +
      '\n\nUse **/case number** for full details.',
  });
}
