import { MessageFlags } from 'discord.js';
import { createEmbed } from '../../../core/embeds/embedFactory.js';
import { ValidationError } from '../../../core/errors/AppError.js';
import { PermissionLevel } from '../../../core/permissions/levels.js';
import { defineComponent } from '../../../core/types/Component.js';
import { caseName, REPORT_IDS, ticketButtons } from '../reportForm.js';
import {
  canHandleReports,
  claimReport,
  closeReport,
  getReportCase,
  openVideo,
} from '../reportService.js';

/**
 * Buttons inside a report channel.
 * - Claim: Safeguarding Officer or Trustees and above.
 * - BSL video chat: the reporter or staff.
 * - Resolved / Close without action: Safeguarding Officer or Trustees and above.
 */
export default defineComponent({
  prefix: REPORT_IDS.ticket,
  permission: PermissionLevel.Guest,
  async execute(interaction, args, ctx) {
    if (!interaction.isButton()) return;
    const [action, number = ''] = args;
    const caseNumber = Number.parseInt(number, 10);
    if (!Number.isInteger(caseNumber)) throw new ValidationError('This button is out of date.');

    const report = await getReportCase(caseNumber);
    const isStaff = canHandleReports(ctx, interaction.member);
    const isReporter = interaction.user.id === report.reporterId;
    const claimed = report.status !== 'open';

    if (action === 'claim') {
      if (!isStaff)
        throw new ValidationError('Only the Safeguarding Officer or a Trustee can claim a case.');
      await interaction.deferUpdate();
      await claimReport(ctx, interaction.guild, caseNumber, interaction.user.id);
      await interaction.editReply({
        components: ticketButtons(caseNumber, report.videoChannelId !== null, true),
      });
      return;
    }

    if (action === 'video') {
      if (!isStaff && !isReporter) throw new ValidationError('This button is not for you.');
      const videoId = await openVideo(ctx, interaction.guild, caseNumber);
      await interaction.update({ components: ticketButtons(caseNumber, true, claimed) });
      await interaction.followUp({
        embeds: [
          createEmbed('info', {
            title: '🎥 Video chat ready',
            description: `Join <#${videoId}> and turn on your camera. Only the people in this case can see it.`,
          }),
        ],
      });
      return;
    }

    if (!isStaff)
      throw new ValidationError('Only the Safeguarding Officer or a Trustee can close this case.');
    await interaction.reply({
      embeds: [
        createEmbed('info', {
          title: `Closing ${caseName(caseNumber)}…`,
          description: 'Saving a transcript, then this channel will be deleted.',
        }),
      ],
      flags: MessageFlags.Ephemeral,
    });
    await closeReport(
      ctx,
      interaction.guild,
      caseNumber,
      interaction.user.id,
      action === 'resolve' ? 'resolved' : 'closed',
    );
  },
});
