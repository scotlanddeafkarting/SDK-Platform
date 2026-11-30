import { MessageFlags } from 'discord.js';
import { createEmbed } from '../../../core/embeds/embedFactory.js';
import { ValidationError } from '../../../core/errors/AppError.js';
import { PermissionLevel } from '../../../core/permissions/levels.js';
import { defineComponent } from '../../../core/types/Component.js';
import { caseName, REPORT_IDS } from '../reportForm.js';
import { closeReport, takeReport } from '../reportService.js';

/** Buttons on a report in #moderator-logs: "Take case" and "Close (no action)". */
export default defineComponent({
  prefix: REPORT_IDS.status,
  permission: PermissionLevel.Volunteer,
  async execute(interaction, args, ctx) {
    if (!interaction.isButton()) return;
    const [action, number = ''] = args;
    const caseNumber = Number.parseInt(number, 10);
    if (!Number.isInteger(caseNumber)) throw new ValidationError('This button is out of date.');
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    if (action === 'take') {
      const channel = await takeReport(ctx, interaction.guild, caseNumber, interaction.user.id);
      await interaction.editReply({
        embeds: [
          createEmbed('success', {
            title: `${caseName(caseNumber)} — you are handling it`,
            description: `Private channel created: ${channel.toString()}`,
          }),
        ],
      });
      return;
    }

    await closeReport(ctx, interaction.guild, caseNumber, interaction.user.id, 'closed');
    await interaction.editReply({
      embeds: [createEmbed('success', { title: `${caseName(caseNumber)} closed without action` })],
    });
  },
});
