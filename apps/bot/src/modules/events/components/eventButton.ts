import { ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags } from 'discord.js';
import { PermissionLevel } from '../../../core/permissions/levels.js';
import { customId, defineComponent } from '../../../core/types/Component.js';
import { attend, leave, PREFIX, syncEvent, TERMS } from '../eventService.js';

/**
 * Event sign-up buttons on the #event-calendar post.
 *   sdkev:attend:<id>  → shows the terms with a Confirm button (only the person sees it)
 *   sdkev:confirm:<id> → books (or waiting list), then updates the post
 *   sdkev:leave:<id>   → removes their place (not if already paid)
 */
export default defineComponent({
  prefix: PREFIX,
  permission: PermissionLevel.Guest,
  async execute(interaction, args, ctx) {
    if (!interaction.isButton()) return;
    const [action, id = ''] = args;
    if (action === 'attend') {
      await interaction.reply({
        content: `**Before you sign up**\n${TERMS}\nJuniors (14–17): the Safeguarding Officer will check with your parent or guardian before your place is confirmed.`,
        components: [
          new ActionRowBuilder<ButtonBuilder>().addComponents(
            new ButtonBuilder()
              .setCustomId(customId(PREFIX, 'confirm', id))
              .setLabel('I understand, sign me up')
              .setStyle(ButtonStyle.Success),
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
      return;
    }
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const result =
      action === 'confirm'
        ? await attend(ctx, interaction.member, id)
        : action === 'leave'
          ? await leave(ctx, interaction.member, id)
          : null;
    if (!result) {
      await interaction.editReply('This button is no longer active.');
      return;
    }
    await interaction.editReply(result.text);
    if (result.ok)
      await syncEvent(ctx, id).catch((e: unknown) =>
        ctx.logger.warn({ err: e instanceof Error ? e.message : e }, 'Event post refresh failed'),
      );
  },
});
