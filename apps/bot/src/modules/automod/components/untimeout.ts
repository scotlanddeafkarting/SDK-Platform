import { MessageFlags } from 'discord.js';
import { createEmbed } from '../../../core/embeds/embedFactory.js';
import { ValidationError } from '../../../core/errors/AppError.js';
import { PermissionLevel } from '../../../core/permissions/levels.js';
import { defineComponent } from '../../../core/types/Component.js';
import { postModLog } from '../../moderation/notify.js';
import { createCase } from '../../moderation/services/caseService.js';
import { AUTOMOD_IDS } from '../automodService.js';

/** "Cancel timeout" button on an automatic spam alert. */
export default defineComponent({
  prefix: AUTOMOD_IDS.untimeout,
  permission: PermissionLevel.Volunteer,
  async execute(interaction, args, ctx) {
    if (!interaction.isButton()) return;
    const userId = args[0] ?? '';
    const member = await interaction.guild.members.fetch(userId).catch(() => null);
    if (member === null) throw new ValidationError('This member is no longer in the server.');
    if (!member.isCommunicationDisabled())
      throw new ValidationError('This member is not timed out any more.');

    const reason = 'Automatic timeout cancelled by a Volunteer';
    await member.timeout(null, `${interaction.user.tag}: ${reason}`);
    const doc = await createCase({
      type: 'untimeout',
      targetId: member.id,
      moderatorId: interaction.user.id,
      reason,
    });
    await postModLog(ctx, doc);
    await interaction.reply({
      embeds: [
        createEmbed('success', {
          title: `Case #${doc.caseNumber} — timeout cancelled`,
          description: `${member.toString()} can post again.`,
        }),
      ],
      flags: MessageFlags.Ephemeral,
    });
  },
});
