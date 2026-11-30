import { MessageFlags } from 'discord.js';
import { createEmbed } from '../../../core/embeds/embedFactory.js';
import { AppError, ValidationError } from '../../../core/errors/AppError.js';
import { PermissionLevel } from '../../../core/permissions/levels.js';
import { defineComponent } from '../../../core/types/Component.js';
import { quoteText } from '../../logging/messageLog.js';
import { DELETE_WARN_IDS } from '../commands/deleteWarnMenu.js';
import { notifyMember, postModLog } from '../notify.js';
import { countActiveWarnings, createCase, setDmDelivered } from '../services/caseService.js';
import { assertMemberCanModerate } from '../targets.js';

/** Reason form from Apps → Delete & warn. */
export default defineComponent({
  prefix: DELETE_WARN_IDS.form,
  permission: PermissionLevel.Volunteer,
  async execute(interaction, args, ctx) {
    if (!interaction.isModalSubmit()) return;
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const [channelId = '', messageId = ''] = args;
    const reason = interaction.fields.getTextInputValue(DELETE_WARN_IDS.reason).trim();
    if (reason.length < 3) throw new ValidationError('Please write a reason.');

    const channel = await interaction.guild.channels.fetch(channelId).catch(() => null);
    if (channel === null || !channel.isTextBased())
      throw new ValidationError('That channel no longer exists.');
    const message = await channel.messages.fetch(messageId).catch(() => null);
    if (message === null) throw new ValidationError('That message has already been deleted.');
    const target = message.member;
    if (target === null) throw new ValidationError('The author is no longer in the server.');
    assertMemberCanModerate(interaction.member, target);

    const text = message.content;
    try {
      await message.delete();
    } catch (error) {
      ctx.logger.error({ err: error }, 'Delete & warn: could not delete message');
      throw new AppError('I could not delete that message. Check my Manage Messages permission.');
    }

    const doc = await createCase({
      type: 'warn',
      targetId: target.id,
      moderatorId: interaction.user.id,
      reason,
      channelId,
    });
    const delivered = await notifyMember(ctx, target.user, {
      action: 'Warning (message removed)',
      reason,
    });
    await setDmDelivered(doc.caseNumber, delivered);
    const active = await countActiveWarnings(target.id);
    await postModLog(ctx, { ...doc, dmDelivered: delivered }, [
      { name: 'Deleted message', value: quoteText(text).slice(0, 1000) },
      { name: 'Active warnings', value: String(active) },
    ]);

    await interaction.editReply({
      embeds: [
        createEmbed('success', {
          title: `Case #${doc.caseNumber} — message deleted and warning given`,
          description:
            `${target.toString()} now has **${active}** active warning(s).` +
            (delivered ? '' : '\n⚠️ They could not be told by DM (DMs closed).'),
        }),
      ],
    });
  },
});
