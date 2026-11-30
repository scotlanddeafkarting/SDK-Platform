import { AttachmentBuilder, AuditLogEvent, EmbedBuilder, Events } from 'discord.js';
import { COLOURS } from '../config/constants.js';
import { isFeatureEnabled } from '../config/features.js';
import { defineEvent } from '../core/types/Event.js';
import {
  buildTranscript,
  excludedChannelIds,
  isReportChannel,
  shouldLogChannel,
  takePurge,
} from '../modules/logging/messageLog.js';
import { postAuditLog, styleLogEmbed } from '../modules/logging/postLog.js';

/**
 * Many messages deleted at once (e.g. /purge) → one entry in #bot-audit-logs
 * with a .txt file recording EVERY deleted message (author, time, text).
 */
export default defineEvent({
  name: Events.MessageBulkDelete,
  async execute(ctx, messages, channel) {
    if (!isFeatureEnabled('messageLog')) return;
    if (channel.guildId !== ctx.guild.guildId) return;
    const parentId = channel.isThread() ? channel.parentId : null;
    if (!shouldLogChannel(excludedChannelIds(ctx.guild), channel.id, parentId)) return;
    if (
      isReportChannel(channel) ||
      (channel.isThread() && channel.parent !== null && isReportChannel(channel.parent))
    )
      return;

    // /purge: the bot did the delete, so name the person who ran the command.
    let deletedById = takePurge(channel.id);
    if (deletedById === null) {
      try {
        const logs = await channel.guild.fetchAuditLogs({
          type: AuditLogEvent.MessageBulkDelete,
          limit: 3,
        });
        const entry = [...logs.entries.values()].find(
          (e) => e.targetId === channel.id && Date.now() - e.createdTimestamp <= 15_000,
        );
        deletedById = entry?.executorId ?? null;
      } catch (error) {
        ctx.logger.warn({ err: error }, 'Could not read audit log (View Audit Log permission?)');
      }
    }

    const records = [...messages.values()]
      .filter((m) => m.author?.bot !== true)
      .map((m) => ({
        createdAt: m.createdAt,
        authorId: m.author?.id ?? null,
        authorName: m.member?.displayName ?? m.author?.username ?? null,
        content: m.partial ? null : m.content,
        attachments: [...m.attachments.values()].map((file) => file.name),
      }));
    const authors = new Set(records.map((r) => r.authorId).filter((id) => id !== null));

    const now = new Date();
    const deletedByMember =
      deletedById === null
        ? null
        : await channel.guild.members.fetch(deletedById).catch(() => null);
    const transcript = buildTranscript(records, {
      channelName: channel.name,
      deletedBy:
        deletedById === null
          ? 'Unknown'
          : `${deletedByMember?.displayName ?? 'Unknown'} (${deletedById})`,
      at: now,
    });
    const day = now.toISOString().slice(0, 16).replace(/[:T]/g, '-');
    const file = new AttachmentBuilder(Buffer.from(transcript, 'utf8'), {
      name: `deleted-messages-${channel.name}-${day}.txt`,
    });

    await postAuditLog(
      ctx,
      styleLogEmbed(
        ctx,
        new EmbedBuilder()
          .setColor(COLOURS.error)
          .setTitle(`🧹 ${messages.size} messages deleted`)
          .setDescription(
            `in <#${channel.id}>\n\n` +
              `Deleted by ${deletedById === null ? 'Unknown' : `<@${deletedById}>`} · ` +
              `${authors.size} author${authors.size === 1 ? '' : 's'}\n\n` +
              'Every deleted message is in the attached file.',
          ),
        null,
      ),
      { files: [file] },
    );
  },
});
