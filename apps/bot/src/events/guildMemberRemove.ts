import { EmbedBuilder, Events, time, TimestampStyles } from 'discord.js';
import { COLOURS } from '../config/constants.js';
import { isFeatureEnabled } from '../config/features.js';
import { defineEvent } from '../core/types/Event.js';
import { getSendableChannel } from '../core/utils/channels.js';
import { deleteOnboarding } from '../modules/welcome/services/onboardingService.js';
import { findChannel } from '../config/guild.js';

/**
 * Someone left the server (or was kicked or banned).
 *
 * Their name/agreement record is deleted (data minimisation). If they come
 * back, they set their name and agree to the rules again.
 * Moderation cases are NOT deleted — they follow their own retention period.
 */
export default defineEvent({
  name: Events.GuildMemberRemove,
  async execute(ctx, member) {
    if (member.guild.id !== ctx.guild.guildId) return;
    if (!isFeatureEnabled('welcome')) return;

    const deleted = await deleteOnboarding(member.id);
    if (!deleted) return;
    ctx.logger.info({ userId: member.id }, 'Member left - onboarding record deleted');

    const logChannel = await getSendableChannel(
      ctx.client,
      findChannel(ctx.guild, 'sdkRulesLog'),
      ctx.logger,
      'rules log',
    );
    await logChannel?.send({
      embeds: [
        new EmbedBuilder()
          .setColor(COLOURS.neutral)
          .setTitle('👋 Member left — record deleted')
          .setDescription(
            'Their name and rules agreement record was deleted. ' +
              'If they come back, they must set their name and agree again.',
          )
          .addFields(
            { name: 'Member', value: `<@${member.id}>`, inline: true },
            { name: 'Discord ID', value: member.id, inline: true },
            {
              name: 'Left at',
              value: time(new Date(), TimestampStyles.LongDateShortTime),
              inline: true,
            },
          ),
      ],
      allowedMentions: { parse: [] },
    });
  },
});
