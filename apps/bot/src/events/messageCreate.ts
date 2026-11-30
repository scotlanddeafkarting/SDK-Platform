import { Events } from 'discord.js';
import { isFeatureEnabled } from '../config/features.js';
import { defineEvent } from '../core/types/Event.js';
import { checkMessage } from '../modules/automod/automodService.js';

/** New message → auto-moderation checks (spam, suspicious links). */
export default defineEvent({
  name: Events.MessageCreate,
  async execute(ctx, message) {
    if (!isFeatureEnabled('automod')) return;
    if (!message.inGuild() || message.guildId !== ctx.guild.guildId) return;
    if (message.author.bot || message.system || message.webhookId !== null) return;
    await checkMessage(ctx, message);
  },
});
