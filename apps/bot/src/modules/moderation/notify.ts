/**
 * Telling members about actions (DM) and posting to #moderator-logs.
 */
import { EmbedBuilder, time, TimestampStyles, type User } from 'discord.js';
import { BOT_NAME, CLUB_NAME, COLOURS } from '../../config/constants.js';
import type { BotContext } from '../../core/types/BotContext.js';
import { getSendableChannel } from '../../core/utils/channels.js';
import { formatDuration } from '../../core/utils/duration.js';
import type { CaseType, ModCaseDoc } from './models/ModCase.js';
import { findChannel } from '../../config/guild.js';

const TYPE_STYLE: Record<CaseType, { label: string; emoji: string; colour: number }> = {
  warn: { label: 'Warning', emoji: '⚠️', colour: COLOURS.warning },
  timeout: { label: 'Timeout', emoji: '🔇', colour: COLOURS.warning },
  untimeout: { label: 'Timeout removed', emoji: '🔊', colour: COLOURS.success },
  kick: { label: 'Kick', emoji: '👢', colour: COLOURS.error },
  ban: { label: 'Ban', emoji: '⛔', colour: COLOURS.error },
  unban: { label: 'Unban', emoji: '✅', colour: COLOURS.success },
  purge: { label: 'Messages deleted', emoji: '🧹', colour: COLOURS.brand },
};

export function caseTitle(doc: ModCaseDoc): string {
  const style = TYPE_STYLE[doc.type];
  const revoked = doc.status === 'revoked' ? ' (cancelled)' : '';
  return `${style.emoji} Case #${doc.caseNumber} — ${style.label}${revoked}`;
}

/** Full case embed, used for logs and /case view. */
export function buildCaseEmbed(
  doc: ModCaseDoc,
  extra: { name: string; value: string }[] = [],
): EmbedBuilder {
  const style = TYPE_STYLE[doc.type];
  const embed = new EmbedBuilder()
    .setColor(doc.status === 'revoked' ? COLOURS.neutral : style.colour)
    .setTitle(caseTitle(doc))
    .setTimestamp(doc.createdAt);

  const fields: { name: string; value: string; inline?: boolean }[] = [];
  if (doc.targetId !== null)
    fields.push({ name: 'Member', value: `<@${doc.targetId}> (${doc.targetId})`, inline: true });
  fields.push({ name: 'By', value: `<@${doc.moderatorId}>`, inline: true });
  if (doc.durationMinutes !== null) {
    fields.push({ name: 'Duration', value: formatDuration(doc.durationMinutes), inline: true });
  }
  if (doc.messageCount !== null)
    fields.push({ name: 'Messages', value: String(doc.messageCount), inline: true });
  if (doc.channelId !== null)
    fields.push({ name: 'Channel', value: `<#${doc.channelId}>`, inline: true });
  fields.push({ name: 'Reason', value: doc.reason });
  if (doc.dmDelivered === false)
    fields.push({ name: 'Member notified', value: 'No — their DMs are closed', inline: true });
  if (doc.status === 'revoked') {
    fields.push({
      name: 'Cancelled',
      value: `By <@${doc.revokedBy ?? ''}> ${doc.revokedAt ? time(doc.revokedAt, TimestampStyles.RelativeTime) : ''}\nReason: ${doc.revokeReason ?? '—'}`,
    });
  }
  embed.addFields(...fields, ...extra);
  return embed;
}

export async function postModLog(
  ctx: BotContext,
  doc: ModCaseDoc,
  extra: { name: string; value: string }[] = [],
): Promise<void> {
  const channel = await getSendableChannel(
    ctx.client,
    findChannel(ctx.guild, 'moderatorLogs'),
    ctx.logger,
    'moderator log',
  );
  await channel?.send({ embeds: [buildCaseEmbed(doc, extra)], allowedMentions: { parse: [] } });
}

/**
 * Tell the member privately what happened. Returns false if their DMs are closed.
 */
export async function notifyMember(
  ctx: BotContext,
  user: User,
  message: { action: string; reason: string; duration?: string },
): Promise<boolean> {
  const embed = new EmbedBuilder()
    .setColor(COLOURS.warning)
    .setTitle(`${CLUB_NAME} — ${message.action}`)
    .addFields({ name: 'Reason', value: message.reason })
    .setFooter({ text: BOT_NAME })
    .setTimestamp();
  if (message.duration !== undefined)
    embed.addFields({ name: 'Duration', value: message.duration });
  embed.addFields({
    name: 'Think this is a mistake?',
    value: 'Please contact a Trustee of Scotland Deaf Karting.',
  });

  try {
    await user.send({ embeds: [embed] });
    return true;
  } catch {
    ctx.logger.info({ userId: user.id }, 'Could not DM member (DMs closed)');
    return false;
  }
}
