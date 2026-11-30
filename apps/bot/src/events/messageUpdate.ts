import { EmbedBuilder, Events } from 'discord.js';
import { COLOURS } from '../config/constants.js';
import { isFeatureEnabled } from '../config/features.js';
import { defineEvent } from '../core/types/Event.js';
import {
  excludedChannelIds,
  isReportChannel,
  quoteText,
  shouldLogChannel,
} from '../modules/logging/messageLog.js';
import { postAuditLog, styleLogEmbed } from '../modules/logging/postLog.js';

/** A message was edited → log before and after in #bot-audit-logs. */
export default defineEvent({
  name: Events.MessageUpdate,
  async execute(ctx, oldMessage, newMessage) {
    if (!isFeatureEnabled('messageLog')) return;
    if (newMessage.guildId !== ctx.guild.guildId) return;

    const after = newMessage;
    if (after.author.bot) return;

    const before = oldMessage.partial ? null : oldMessage.content;
    // Ignore updates where the text did not change (e.g. a link preview loading).
    if (before !== null && before === after.content) return;

    const channel = after.channel;
    const parentId = channel.isThread() ? channel.parentId : null;
    if (!shouldLogChannel(excludedChannelIds(ctx.guild), channel.id, parentId)) return;
    if (
      isReportChannel(channel) ||
      (channel.isThread() && channel.parent !== null && isReportChannel(channel.parent))
    )
      return;

    const description = [
      `in <#${channel.id}>`,
      '',
      quoteText(before, true),
      '',
      quoteText(after.content),
    ].join('\n');

    await postAuditLog(
      ctx,
      styleLogEmbed(
        ctx,
        new EmbedBuilder()
          .setColor(COLOURS.warning)
          .setTitle('✏️ Message edited')
          .setDescription(description),
        { user: after.author, displayName: after.member?.displayName ?? after.author.username },
      ),
      { jumpUrl: after.url },
    );
  },
});
