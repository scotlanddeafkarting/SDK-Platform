import { SlashCommandBuilder } from 'discord.js';
import { ValidationError } from '../../../core/errors/AppError.js';
import { PermissionLevel } from '../../../core/permissions/levels.js';
import { defineCommand } from '../../../core/types/Command.js';
import { buildReportModal } from '../reportForm.js';

/** /report user — the same as Apps → Report user (easier on mobile). */
export default defineCommand({
  data: new SlashCommandBuilder()
    .setName('report')
    .setDescription('Privately report a person to the SDK Volunteers.')
    .addUserOption((opt) =>
      opt.setName('user').setDescription('Who are you reporting?').setRequired(true),
    ),
  permission: PermissionLevel.Guest,
  cooldownSeconds: 30,
  async execute(interaction) {
    const user = interaction.options.getUser('user', true);
    if (user.id === interaction.user.id) throw new ValidationError('You cannot report yourself.');
    if (user.bot) throw new ValidationError('You cannot report a bot.');
    await interaction.showModal(buildReportModal({ kind: 'user', userId: user.id }));
  },
});
