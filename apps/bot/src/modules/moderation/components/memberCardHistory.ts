import { MessageFlags } from 'discord.js';
import { ValidationError } from '../../../core/errors/AppError.js';
import { PermissionLevel } from '../../../core/permissions/levels.js';
import { defineComponent } from '../../../core/types/Component.js';
import { buildHistoryEmbed } from '../services/historyEmbed.js';
import { MEMBER_CARD_IDS } from '../services/memberCard.js';

/** "View history" button on a Member card. */
export default defineComponent({
  prefix: MEMBER_CARD_IDS.history,
  permission: PermissionLevel.Volunteer,
  async execute(interaction, args, ctx) {
    if (!interaction.isButton()) return;
    const user = await ctx.client.users.fetch(args[0] ?? '').catch(() => null);
    if (user === null) throw new ValidationError('That account no longer exists.');
    await interaction.reply({
      embeds: [await buildHistoryEmbed(user)],
      flags: MessageFlags.Ephemeral,
    });
  },
});
