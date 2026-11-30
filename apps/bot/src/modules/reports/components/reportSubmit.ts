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
  REPORT_IDS,
  statusText,
} from '../reportForm.js';
import { nextReportNumber, reportLogChannelId, saveReportCase } from '../reportService.js';

/** A member sent the report form → post it privately to #moderator-logs. */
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
      components: logButtons('open', caseNumber, messageUrl),
      allowedMentions: { parse: [] },
    });
    await saveReportCase({
      caseNumber,
      reporterId: interaction.user.id,
      reportedId,
      logChannelId: logMessage.channelId,
      logMessageId: logMessage.id,
    });
    ctx.logger.info({ caseNumber, kind: target.kind }, 'Report received');

    await interaction.editReply({
      embeds: [
        createEmbed('success', {
          title: `${caseName(caseNumber)} sent — thank you`,
          description:
            'Your report was sent privately to the SDK Volunteers.\n' +
            'The person will **not** be told who reported them.\n' +
            'A Volunteer will open a **private channel** with you to talk about it ' +
            '(in writing, or by video in BSL if you prefer).\n\n' +
            '**In danger or worried about someone’s safety?** Contact the Safeguarding Officer or a Trustee directly. ' +
            'In an emergency, call **999** (or text **999** if you have registered for emergencySMS).',
        }),
      ],
    });
  },
});
