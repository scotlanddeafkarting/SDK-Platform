import { MessageFlags } from 'discord.js';
import { createEmbed } from '../../../core/embeds/embedFactory.js';
import { ValidationError } from '../../../core/errors/AppError.js';
import { PermissionLevel } from '../../../core/permissions/levels.js';
import { defineComponent } from '../../../core/types/Component.js';
import { caseName, REPORT_IDS } from '../reportForm.js';
import {
  canHandleReports,
  claimReport,
  closeReport,
  getReportCase,
  refreshTicketButtons,
} from '../reportService.js';

/** Buttons on a report in #moderator-logs: "Claim" and "Close (no action)". Safeguarding Officer and Trustees. */
export default defineComponent({
  prefix: REPORT_IDS.status,
  permission: PermissionLevel.Volunteer,
  async execute(interaction, args, ctx) {
    if (!interaction.isButton()) return;
    const [action, number = ''] = args;
    const caseNumber = Number.parseInt(number, 10);
    if (!Number.isInteger(caseNumber)) throw new ValidationError('This button is out of date.');
    if (!canHandleReports(ctx, interaction.member))
      throw new ValidationError('Only the Safeguarding Officer or a Trustee can handle reports.');
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    if (action === 'take') {
      const channel = await claimReport(ctx, interaction.guild, caseNumber, interaction.user.id);
      await refreshTicketButtons(channel, await getReportCase(caseNumber));
      await interaction.editReply({
        embeds: [
          createEmbed('success', {
            title: `${caseName(caseNumber)} — you have claimed it`,
            description: `Go to ${channel.toString()}`,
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
