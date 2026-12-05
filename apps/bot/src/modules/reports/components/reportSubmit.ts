import { EmbedBuilder, MessageFlags } from 'discord.js';
import { BOT_NAME, COLOURS } from '../../../config/constants.js';
import { createEmbed } from '../../../core/embeds/embedFactory.js';
import { AppError, ValidationError } from '../../../core/errors/AppError.js';
import { PermissionLevel } from '../../../core/permissions/levels.js';
import { defineComponent } from '../../../core/types/Component.js';
import { getSendableChannel } from '../../../core/utils/channels.js';
import { quoteText } from '../../logging/messageLog.js';
import {
  caseName,
  logButtons,
  parseReportFormArgs,
  reportWebUrl,
  REPORT_IDS,
  statusText,
} from '../reportForm.js';
import { ReportCase } from '../models/ReportCase.js';
import {
  canHandleReports,
  nextReportNumber,
  openReportChannel,
  reportLogChannelId,
  saveReportCase,
} from '../reportService.js';

const MAX_OPEN_PER_MEMBER = 2;
const MAX_NEW_PER_HOUR = 3;

/** A member sent the report form → log it in #moderator-logs and open a private channel straight away. */
export default defineComponent({
  prefix: REPORT_IDS.form,
  permission: PermissionLevel.Guest,
  async execute(interaction, args, ctx) {
    if (!interaction.isModalSubmit()) return;
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const target = parseReportFormArgs(args);
    if (target === null) throw new ValidationError('This form is out of date. Please try again.');
    const details = interaction.fields.getTextInputValue(REPORT_IDS.details).trim();
    if (details.length < 5) throw new ValidationError('Please say what is wrong.');
    const subject =
      target.kind === 'general'
        ? interaction.fields.getTextInputValue(REPORT_IDS.subject).trim().slice(0, 200) || null
        : null;

    // Spam limits (staff are not limited).
    if (!canHandleReports(ctx, interaction.member)) {
      const [openCount, lastHour] = await Promise.all([
        ReportCase.countDocuments({
          reporterId: interaction.user.id,
          status: { $in: ['open', 'taken'] },
        }),
        ReportCase.countDocuments({
          reporterId: interaction.user.id,
          createdAt: { $gt: new Date(Date.now() - 3_600_000) },
        }),
      ]);
      if (openCount >= MAX_OPEN_PER_MEMBER)
        throw new ValidationError(
          'You already have open reports. Please use your existing report channel.',
        );
      if (lastHour >= MAX_NEW_PER_HOUR)
        throw new ValidationError(
          'You have sent several reports in the last hour. Please wait, or contact a Trustee directly.',
        );
    }

    const logChannel = await getSendableChannel(
      ctx.client,
      reportLogChannelId(ctx),
      ctx.logger,
      'reports',
    );
    if (logChannel === null)
      throw new AppError('Reports are not set up yet. Please contact a Volunteer directly.');

    const caseNumber = await nextReportNumber();
    const embed = new EmbedBuilder()
      .setColor(COLOURS.warning)
      .setFooter({ text: `${BOT_NAME} • Member report` })
      .setTimestamp();
    let reportedId: string | null;
    let messageUrl: string | null = null;

    if (target.kind === 'message') {
      const channel = await interaction.guild.channels.fetch(target.channelId).catch(() => null);
      const message =
        channel?.isTextBased() === true
          ? await channel.messages.fetch(target.messageId).catch(() => null)
          : null;
      reportedId = message?.author.id ?? null;
      messageUrl = message?.url ?? null;
      embed.setTitle(`📣 ${caseName(caseNumber)} — message reported`).addFields(
        {
          name: 'Reported member',
          value: message ? `${message.author.toString()} (${message.author.id})` : 'Unknown',
          inline: true,
        },
        { name: 'Channel', value: `<#${target.channelId}>`, inline: true },
        {
          name: 'Message',
          value: message
            ? quoteText(message.content).slice(0, 1000)
            : '*Already deleted before the report arrived.*',
        },
      );
    } else if (target.kind === 'general') {
      reportedId = null;
      embed.setTitle(`📣 ${caseName(caseNumber)} — issue reported`).addFields({
        name: 'About',
        value: subject ?? '*Not given*',
        inline: true,
      });
    } else {
      reportedId = target.userId;
      embed.setTitle(`📣 ${caseName(caseNumber)} — member reported`).addFields({
        name: 'Reported member',
        value: `<@${target.userId}> (${target.userId})`,
        inline: true,
      });
    }

    embed.addFields(
      {
        name: 'Reported by',
        value: `${interaction.user.toString()} (${interaction.user.id})`,
        inline: true,
      },
      { name: 'Status', value: statusText('open'), inline: true },
      { name: 'What is wrong', value: details.slice(0, 1024) },
    );

    const logMessage = await logChannel.send({
      embeds: [embed],
      components: logButtons(
        'open',
        caseNumber,
        messageUrl,
        reportWebUrl(ctx.env.WEBSITE_URL, caseNumber),
      ),
      allowedMentions: { parse: [] },
    });
    await saveReportCase({
      caseNumber,
      kind: target.kind,
      subject,
      details,
      reporterId: interaction.user.id,
      reportedId,
      logChannelId: logMessage.channelId,
      logMessageId: logMessage.id,
    });
    ctx.logger.info({ caseNumber, kind: target.kind }, 'Report received');

    let channelText = 'A member of SDK staff will open a **private channel** with you.';
    try {
      const channel = await openReportChannel(ctx, interaction.guild, caseNumber);
      channelText = `Your private channel is open: ${channel.toString()}`;
    } catch (error) {
      ctx.logger.error({ err: error, caseNumber }, 'Could not open report channel');
    }

    await interaction.editReply({
      embeds: [
        createEmbed('success', {
          title: `${caseName(caseNumber)} sent — thank you`,
          description:
            'Your report was sent privately to SDK staff.\n' +
            'The person will **not** be told who reported them.\n\n' +
            `${channelText}\n` +
            'Write there in English, or press **BSL video chat** to sign face to face.\n\n' +
            '**In danger or worried about someone’s safety?** Contact the Safeguarding Officer or a Trustee directly. ' +
            'In an emergency, call **999** (or text **999** if you have registered for emergencySMS).',
        }),
      ],
    });
  },
});
