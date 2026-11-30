import { ButtonBuilder, ButtonStyle, EmbedBuilder, MessageFlags } from 'discord.js';
import { BOT_NAME, COLOURS } from '../../../config/constants.js';
import { findChannel } from '../../../config/guild.js';
import { createEmbed } from '../../../core/embeds/embedFactory.js';
import { PermissionError } from '../../../core/errors/AppError.js';
import { PermissionLevel } from '../../../core/permissions/levels.js';
import { defineComponent } from '../../../core/types/Component.js';
import { getSendableChannel } from '../../../core/utils/channels.js';
import { ActionRowBuilder } from 'discord.js';
import { AUTOMOD_IDS } from '../automodService.js';

/** "Appeal" button under a public scam-link warning. Only the person it is about can press it. */
export default defineComponent({
  prefix: AUTOMOD_IDS.appeal,
  permission: PermissionLevel.Everyone,
  async execute(interaction, args, ctx) {
    if (!interaction.isButton()) return;
    const [userId = '', host = 'unknown'] = args;
    if (interaction.user.id !== userId) {
      throw new PermissionError('Only the person whose message was removed can appeal.');
    }

    const channel = await getSendableChannel(
      ctx.client,
      findChannel(ctx.guild, 'moderatorLogs'),
      ctx.logger,
      'moderator log (appeal)',
    );
    await channel?.send({
      embeds: [
        new EmbedBuilder()
          .setColor(COLOURS.brand)
          .setTitle('✋ Appeal — "this was not a scam"')
          .setDescription(
            `${interaction.user.toString()} (${userId}) says the link they posted was safe.\n` +
              'Please check the website. If it is safe, tell them they may post it again.',
          )
          .addFields(
            { name: 'Website', value: host, inline: true },
            { name: 'Channel', value: `<#${interaction.channelId}>`, inline: true },
          )
          .setFooter({ text: `${BOT_NAME} • Auto-moderation` })
          .setTimestamp(),
      ],
      components: [
        new ActionRowBuilder<ButtonBuilder>().addComponents(
          new ButtonBuilder()
            .setURL(interaction.message.url)
            .setLabel('Go to warning')
            .setStyle(ButtonStyle.Link),
        ),
      ],
      allowedMentions: { parse: [] },
    });

    // One appeal per warning: disable the button.
    await interaction.update({
      components: [
        new ActionRowBuilder<ButtonBuilder>().addComponents(
          new ButtonBuilder()
            .setCustomId(`local:appealed:${userId}`)
            .setLabel('Appeal sent')
            .setEmoji('✋')
            .setStyle(ButtonStyle.Secondary)
            .setDisabled(true),
        ),
      ],
    });
    await interaction.followUp({
      embeds: [
        createEmbed('success', {
          title: 'Appeal sent',
          description: 'A Volunteer will check the link and contact you.',
        }),
      ],
      flags: MessageFlags.Ephemeral,
    });
  },
});
