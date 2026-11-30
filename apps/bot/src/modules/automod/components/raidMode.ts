import { EmbedBuilder, GuildVerificationLevel, MessageFlags } from 'discord.js';
import { COLOURS } from '../../../config/constants.js';
import { createEmbed } from '../../../core/embeds/embedFactory.js';
import { AppError } from '../../../core/errors/AppError.js';
import { PermissionLevel } from '../../../core/permissions/levels.js';
import { defineComponent } from '../../../core/types/Component.js';
import { postAuditLog } from '../../logging/postLog.js';
import { AUTOMOD_IDS } from '../automodService.js';

/** The level to go back to when raid mode is turned off (remembered until restart). */
let levelBeforeRaid: GuildVerificationLevel | null = null;

const LEVEL_NAMES: Record<GuildVerificationLevel, string> = {
  [GuildVerificationLevel.None]: 'None',
  [GuildVerificationLevel.Low]: 'Low',
  [GuildVerificationLevel.Medium]: 'Medium',
  [GuildVerificationLevel.High]: 'High',
  [GuildVerificationLevel.VeryHigh]: 'Highest',
};

/** Raid mode buttons on a raid alert. Volunteers and above. */
export default defineComponent({
  prefix: AUTOMOD_IDS.raid,
  permission: PermissionLevel.Volunteer,
  async execute(interaction, args, ctx) {
    if (!interaction.isButton()) return;
    const turnOn = args[0] === 'on';
    const guild = interaction.guild;
    const current = guild.verificationLevel;

    let target: GuildVerificationLevel;
    if (turnOn) {
      if (current >= GuildVerificationLevel.High) {
        await interaction.reply({
          embeds: [createEmbed('info', { title: 'Raid mode is already on' })],
          flags: MessageFlags.Ephemeral,
        });
        return;
      }
      levelBeforeRaid = current;
      target = GuildVerificationLevel.High;
    } else {
      target = levelBeforeRaid ?? GuildVerificationLevel.Low;
      levelBeforeRaid = null;
    }

    try {
      await guild.setVerificationLevel(
        target,
        `${interaction.user.tag}: raid mode ${turnOn ? 'on' : 'off'}`,
      );
    } catch (error) {
      ctx.logger.error({ err: error }, 'Could not change verification level');
      throw new AppError(
        'I could not change the server verification level (Manage Server permission?).',
      );
    }

    const text = turnOn
      ? 'New joiners must wait **10 minutes** before they can post.'
      : `Verification level is back to **${LEVEL_NAMES[target]}**.`;
    await postAuditLog(
      ctx,
      new EmbedBuilder()
        .setColor(turnOn ? COLOURS.error : COLOURS.success)
        .setTitle(turnOn ? '🛡️ Raid mode ON' : '✅ Raid mode OFF')
        .setDescription(`${text}\nBy ${interaction.user.toString()}`)
        .setTimestamp(),
    );
    await interaction.reply({
      embeds: [
        createEmbed('success', { title: `Raid mode ${turnOn ? 'on' : 'off'}`, description: text }),
      ],
      flags: MessageFlags.Ephemeral,
    });
  },
});
