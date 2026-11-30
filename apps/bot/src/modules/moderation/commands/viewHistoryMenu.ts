import {
  ApplicationCommandType,
  ContextMenuCommandBuilder,
  MessageFlags,
  PermissionFlagsBits,
} from 'discord.js';
import { PermissionLevel } from '../../../core/permissions/levels.js';
import { defineUserMenu } from '../../../core/types/Command.js';
import { buildHistoryEmbed } from '../services/historyEmbed.js';

/** Right-click a person → Apps → View history (Volunteers and above). */
export default defineUserMenu({
  data: new ContextMenuCommandBuilder()
    .setName('View history')
    .setType(ApplicationCommandType.User)
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers),
  permission: PermissionLevel.Volunteer,
  cooldownSeconds: 3,
  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    await interaction.editReply({ embeds: [await buildHistoryEmbed(interaction.targetUser)] });
  },
});
