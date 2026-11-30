import { Events } from 'discord.js';
import { isFeatureEnabled } from '../config/features.js';
import { defineEvent } from '../core/types/Event.js';
import { checkJoin } from '../modules/automod/automodService.js';

/** Someone joined → count joins to spot a raid. */
export default defineEvent({
  name: Events.GuildMemberAdd,
  async execute(ctx, member) {
    if (!isFeatureEnabled('automod')) return;
    if (member.guild.id !== ctx.guild.guildId || member.user.bot) return;
    await checkJoin(ctx);
  },
});
