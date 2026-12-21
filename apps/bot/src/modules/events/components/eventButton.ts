import { MessageFlags } from 'discord.js';
import { PermissionLevel } from '../../../core/permissions/levels.js';
import { defineComponent } from '../../../core/types/Component.js';
import { cancelPlace, claimPaid, myBooking, PREFIX, register, syncEvent } from '../eventService.js';

/**
 * Buttons on the #event-calendar post (two only) and in the private "my booking" reply.
 *   sdkev:register:<id> → registers (or waiting list for a full practice), then updates the post
 *   sdkev:mine:<id>     → private reply: how to pay, I have paid, Cancel my place
 *   sdkev:paid:<id>     → "I have paid" (SDK bank transfer)
 *   sdkev:cancel:<id>   → gives the place back (not once paid)
 */
export default defineComponent({
  prefix: PREFIX,
  permission: PermissionLevel.Guest,
  async execute(interaction, args, ctx) {
    if (!interaction.isButton()) return;
    const [action, id = ''] = args;
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    if (action === 'mine') {
      const r = await myBooking(ctx, interaction.member, id);
      await interaction.editReply({ content: r.text, components: r.components });
      return;
    }
    const result =
      action === 'register'
        ? await register(ctx, interaction.member, id)
        : action === 'cancel'
          ? await cancelPlace(ctx, interaction.member, id)
          : action === 'paid'
            ? await claimPaid(ctx, interaction.member, id)
            : null;
    if (!result) {
      await interaction.editReply('This button is no longer active.');
      return;
    }
    await interaction.editReply(result.text);
    if (result.ok)
      await syncEvent(ctx, id).catch((e: unknown) => {
        ctx.logger.warn({ err: e instanceof Error ? e.message : e }, 'Event post refresh failed');
      });
  },
});
