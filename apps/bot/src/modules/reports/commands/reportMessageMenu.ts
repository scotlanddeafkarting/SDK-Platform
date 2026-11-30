import { ApplicationCommandType, ContextMenuCommandBuilder } from 'discord.js';
import { ValidationError } from '../../../core/errors/AppError.js';
import { PermissionLevel } from '../../../core/permissions/levels.js';
import { defineMessageMenu } from '../../../core/types/Command.js';
import { buildReportModal } from '../reportForm.js';

/** Right-click a message → Apps → Report message. */
export default defineMessageMenu({
  data: new ContextMenuCommandBuilder()
    .setName('Report message')
    .setType(ApplicationCommandType.Message),
  permission: PermissionLevel.Guest,
  cooldownSeconds: 30,
  async execute(interaction) {
    const message = interaction.targetMessage;
    if (message.author.id === interaction.user.id)
      throw new ValidationError('You cannot report your own message.');
    if (message.author.bot) throw new ValidationError('You cannot report a bot message.');
    await interaction.showModal(
      buildReportModal({ kind: 'message', channelId: message.channelId, messageId: message.id }),
    );
  },
});
