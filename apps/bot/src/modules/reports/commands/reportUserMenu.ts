import { ApplicationCommandType, ContextMenuCommandBuilder } from 'discord.js';
import { ValidationError } from '../../../core/errors/AppError.js';
import { PermissionLevel } from '../../../core/permissions/levels.js';
import { defineUserMenu } from '../../../core/types/Command.js';
import { buildReportModal } from '../reportForm.js';

/** Right-click a person → Apps → Report user. */
export default defineUserMenu({
  data: new ContextMenuCommandBuilder().setName('Report user').setType(ApplicationCommandType.User),
  permission: PermissionLevel.Guest,
  cooldownSeconds: 30,
  async execute(interaction) {
    const user = interaction.targetUser;
    if (user.id === interaction.user.id) throw new ValidationError('You cannot report yourself.');
    if (user.bot) throw new ValidationError('You cannot report a bot.');
    await interaction.showModal(buildReportModal({ kind: 'user', userId: user.id }));
  },
});
