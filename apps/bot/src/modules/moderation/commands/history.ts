import { MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { PermissionLevel } from '../../../core/permissions/levels.js';
import { defineCommand } from '../../../core/types/Command.js';
import { buildHistoryEmbed } from '../services/historyEmbed.js';

export default defineCommand({
  data: new SlashCommandBuilder()
    .setName('history')
    .setDescription("A member's moderation history (Volunteers and above).")
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption((opt) => opt.setName('user').setDescription('Member').setRequired(true)),
  permission: PermissionLevel.Volunteer,
  cooldownSeconds: 3,
  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const user = interaction.options.getUser('user', true);
    await interaction.editReply({ embeds: [await buildHistoryEmbed(user)] });
  },
});
