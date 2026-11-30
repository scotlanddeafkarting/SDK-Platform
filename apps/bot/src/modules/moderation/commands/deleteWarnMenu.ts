import {
  ApplicationCommandType,
  ContextMenuCommandBuilder,
  LabelBuilder,
  ModalBuilder,
  PermissionFlagsBits,
  TextInputBuilder,
  TextInputStyle,
} from 'discord.js';
import { ValidationError } from '../../../core/errors/AppError.js';
import { PermissionLevel } from '../../../core/permissions/levels.js';
import { defineMessageMenu } from '../../../core/types/Command.js';
import { customId } from '../../../core/types/Component.js';
import { assertMemberCanModerate } from '../targets.js';

export const DELETE_WARN_IDS = { form: 'mod.deleteWarn', reason: 'reason' } as const;

/** Right-click a message → Apps → Delete & warn (Volunteers and above). Opens a reason form. */
export default defineMessageMenu({
  data: new ContextMenuCommandBuilder()
    .setName('Delete & warn')
    .setType(ApplicationCommandType.Message)
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers),
  permission: PermissionLevel.Volunteer,
  cooldownSeconds: 3,
  async execute(interaction) {
    const message = interaction.targetMessage;
    const target = message.member;
    if (target === null) throw new ValidationError('The author is no longer in the server.');
    assertMemberCanModerate(interaction.member, target);

    await interaction.showModal(
      new ModalBuilder()
        .setCustomId(customId(DELETE_WARN_IDS.form, message.channelId, message.id))
        .setTitle('Delete message and warn')
        .addLabelComponents(
          new LabelBuilder()
            .setLabel('Reason')
            .setDescription('Shown to the member and saved in the case record.')
            .setTextInputComponent(
              new TextInputBuilder()
                .setCustomId(DELETE_WARN_IDS.reason)
                .setStyle(TextInputStyle.Paragraph)
                .setMinLength(3)
                .setMaxLength(500)
                .setRequired(true),
            ),
        ),
    );
  },
});
