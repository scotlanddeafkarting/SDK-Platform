import { EmbedBuilder, MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { COLOURS } from '../../../config/constants.js';
import { createEmbed } from '../../../core/embeds/embedFactory.js';
import { PermissionLevel } from '../../../core/permissions/levels.js';
import { defineCommand } from '../../../core/types/Command.js';
import { getSendableChannel } from '../../../core/utils/channels.js';
import {
  countAccepted,
  getCurrentRulesVersion,
  publishRulesVersion,
} from '../services/onboardingService.js';
import { ensureRulesMessage } from '../services/rulesMessage.js';
import { findChannel } from '../../../config/guild.js';

export default defineCommand({
  data: new SlashCommandBuilder()
    .setName('rules')
    .setDescription('Rules version tools (Admins only).')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand((sub) =>
      sub
        .setName('new-version')
        .setDescription('Publish a new rules version. Everyone will be asked to agree again.')
        .addStringOption((opt) =>
          opt
            .setName('summary')
            .setDescription('What changed (shown to members).')
            .setRequired(true)
            .setMaxLength(500),
        ),
    )
    .addSubcommand((sub) =>
      sub.setName('status').setDescription('Show the current rules version.'),
    ),
  permission: PermissionLevel.Admin,
  cooldownSeconds: 10,
  async execute(interaction, ctx) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    if (interaction.options.getSubcommand() === 'status') {
      const version = await getCurrentRulesVersion();
      const accepted = await countAccepted(version);
      await interaction.editReply({
        embeds: [
          createEmbed('info', {
            title: `Rules version ${version}`,
            description: `**${accepted}** people have agreed to this version.`,
          }),
        ],
      });
      return;
    }

    const summary = interaction.options.getString('summary', true);
    const version = await publishRulesVersion(interaction.user.id, summary);
    const notice = new EmbedBuilder()
      .setColor(COLOURS.warning)
      .setTitle(`📜 The rules have been updated (version ${version})`)
      .setDescription(
        `**What changed:** ${summary}\n\nPlease read the rules again and press **I have read and agree**.`,
      );

    await ensureRulesMessage(ctx);

    const sdkRules = findChannel(ctx.guild, 'sdkRules');
    const rulesChannel = await getSendableChannel(ctx.client, sdkRules, ctx.logger, 'rules notice');
    await rulesChannel?.send({ embeds: [notice] });

    const logChannel = await getSendableChannel(
      ctx.client,
      findChannel(ctx.guild, 'sdkRulesLog'),
      ctx.logger,
      'rules log',
    );
    await logChannel?.send({
      embeds: [
        new EmbedBuilder(notice.toJSON()).addFields({
          name: 'Published by',
          value: interaction.user.toString(),
        }),
      ],
      allowedMentions: { parse: [] },
    });

    await interaction.editReply({
      embeds: [
        createEmbed('success', {
          title: `Rules version ${version} published`,
          description:
            'A notice was posted in the rules channel and the rules message now shows the new version.',
        }),
      ],
    });
  },
});
