import { Events } from 'discord.js';
import { isFeatureEnabled } from '../config/features.js';
import { defineEvent } from '../core/types/Event.js';
import { checkMessage } from '../modules/automod/automodService.js';
import { appendTranscriptLine, canHandleReports } from '../modules/reports/reportService.js';

/** New message → copy report-channel messages for the website, then auto-moderation checks. */
export default defineEvent({
  name: Events.MessageCreate,
  async execute(ctx, message) {
    if (!message.inGuild() || message.guildId !== ctx.guild.guildId) return;

    // Live copy of report channels (includes Guardian's own messages, so the website shows the whole case).
    if (isFeatureEnabled('reports') && !message.system) {
      const embedText = message.embeds
        .map((e) =>
          [e.title, e.description, ...e.fields.map((f) => `${f.name}: ${f.value}`)]
            .filter(Boolean)
            .join('\n'),
        )
        .join('\n');
      const copied = await appendTranscriptLine(message.channelId, {
        authorId: message.author.id,
        authorName: (message.member?.displayName ?? message.author.username).slice(0, 100),
        staff:
          message.author.bot || (message.member !== null && canHandleReports(ctx, message.member)),
        text: [message.content, embedText]
          .filter((t) => t !== '')
          .join('\n')
          .slice(0, 4000),
        attachments: [...message.attachments.values()].map((a) => a.name),
        at: message.createdAt,
      }).catch((error: unknown) => {
        ctx.logger.warn({ err: error }, 'Could not copy report message');
        return false;
      });
      if (copied) return; // report channels are private — no automod needed
    }

    if (!isFeatureEnabled('automod')) return;
    if (message.author.bot || message.system || message.webhookId !== null) return;
    await checkMessage(ctx, message);
  },
});
