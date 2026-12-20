import { Events } from 'discord.js';
import { isFeatureEnabled } from '../config/features.js';
import { settings } from '../config/settings.js';
import { defineEvent } from '../core/types/Event.js';
import { getSendableChannel } from '../core/utils/channels.js';
import { buildWelcomeMessage } from '../modules/welcome/messages.js';
import { findChannel } from '../config/guild.js';
import { runWaitingRoleJobs } from '../modules/membership/memberRoleJobs.js';

/** Someone joined the server → post the welcome message. */
export default defineEvent({
  name: Events.GuildMemberAdd,
  async execute(ctx, member) {
    if (member.guild.id !== ctx.guild.guildId || member.user.bot) return;
    // A paid member who joins later gets their membership role now.
    await runWaitingRoleJobs(member.id).catch(() => undefined);
    if (!isFeatureEnabled('welcome') || !settings.welcome.postWelcomeMessage) return;

    const channel = await getSendableChannel(
      ctx.client,
      findChannel(ctx.guild, 'welcome'),
      ctx.logger,
      'welcome',
    );
    if (channel === null) return;

    await channel.send(buildWelcomeMessage(member, ctx.guild));
    ctx.logger.info({ userId: member.id }, 'Welcome message posted');
  },
});
