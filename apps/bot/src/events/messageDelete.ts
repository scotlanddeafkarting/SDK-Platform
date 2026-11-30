import { AuditLogEvent, EmbedBuilder, Events, time, TimestampStyles } from 'discord.js';
import { COLOURS } from '../config/constants.js';
import { isFeatureEnabled } from '../config/features.js';
import { defineEvent } from '../core/types/Event.js';
import {
  describeDeleter,
  excludedChannelIds,
  pickDeleter,
  quoteText,
  isReportChannel,
  shouldLogChannel,
  type DeleteAuditEntry,
} from '../modules/logging/messageLog.js';
import { postAuditLog, styleLogEmbed } from '../modules/logging/postLog.js';

/** A message was deleted → log it in #bot-audit-logs. */
export default defineEvent({
  name: Events.MessageDelete,
  async execute(ctx, message) {
    if (!isFeatureEnabled('messageLog')) return;
    if (message.guildId !== ctx.guild.guildId || message.guild === null) return;
    if (message.author?.bot === true) return;

    const channel = message.channel;
    const parentId = channel.isThread() ? channel.parentId : null;
    if (!shouldLogChannel(excludedChannelIds(ctx.guild), channel.id, parentId)) return;
    if (
      isReportChannel(channel) ||
      (channel.isThread() && channel.parent !== null && isReportChannel(channel.parent))
    )
      return;

    // Who deleted it? (best guess — see pickDeleter)
    const authorId = message.author?.id ?? null;
    let entries: DeleteAuditEntry[] = [];
    try {
      const logs = await message.guild.fetchAuditLogs({
        type: AuditLogEvent.MessageDelete,
        limit: 6,
      });
      entries = [...logs.entries.values()].map((entry) => ({
        executorId: entry.executorId,
        targetId: entry.targetId,
        channelId: entry.extra.channel.id,
        createdTimestamp: entry.createdTimestamp,
      }));
    } catch (error) {
      ctx.logger.warn({ err: error }, 'Could not read audit log (View Audit Log permission?)');
    }
    const deleter = pickDeleter(entries, authorId, channel.id, Date.now());

    const sent = time(message.createdAt, TimestampStyles.LongDateShortTime);
    const lines = [`in <#${channel.id}>`, '', quoteText(message.partial ? null : message.content)];
    if (message.attachments.size > 0) {
      const names = [...message.attachments.values()].map((file) => file.name).join(', ');
      lines.push('', `📎 ${names.slice(0, 500)}`);
    }
    lines.push('', `Deleted by ${describeDeleter(deleter)} · Sent ${sent}`);

    const author =
      message.author === null
        ? null
        : {
            user: message.author,
            displayName: message.member?.displayName ?? message.author.username,
          };

    await postAuditLog(
      ctx,
      styleLogEmbed(
        ctx,
        new EmbedBuilder()
          .setColor(COLOURS.error)
          .setTitle('🗑️ Message deleted')
          .setDescription(lines.join('\n')),
        author,
      ),
    );
  },
});
