import { MessageFlags } from 'discord.js';
import { settings } from '../../../config/settings.js';
import { createEmbed } from '../../../core/embeds/embedFactory.js';
import { CooldownError, ValidationError } from '../../../core/errors/AppError.js';
import { PermissionLevel } from '../../../core/permissions/levels.js';
import { defineComponent } from '../../../core/types/Component.js';
import { CooldownManager } from '../../../core/utils/cooldowns.js';
import { IDS } from '../messages.js';
import { buildNickname } from '../nameRules.js';
import { markNameSet } from '../services/onboardingService.js';
import { findChannel } from '../../../config/guild.js';

const nameCooldowns = new CooldownManager();
const COOLDOWN_KEY = 'set-name';
const cooldownSeconds = settings.welcome.nameChangeCooldownMinutes * 60;

/** "Set your name" form submitted → check the name, change the nickname. */
export default defineComponent({
  prefix: IDS.nameForm,
  permission: PermissionLevel.Everyone,
  async execute(interaction, _args, ctx) {
    if (!interaction.isModalSubmit()) return;

    const wait = nameCooldowns.remaining(interaction.user.id, COOLDOWN_KEY, cooldownSeconds);
    if (wait > 0) throw new CooldownError(wait);

    const result = buildNickname(
      interaction.fields.getTextInputValue(IDS.firstNameInput),
      interaction.fields.getTextInputValue(IDS.surnameInput),
    );
    if (!result.ok) throw new ValidationError(result.error);

    const member = interaction.member;
    const rulesChannel = findChannel(ctx.guild, 'sdkRules');
    const nextStep =
      rulesChannel === ''
        ? 'Next: agree to the rules.'
        : `Next: go to <#${rulesChannel}> and press **I have read and agree**.`;

    // Server owner / roles above the bot: Discord won't let the bot rename them.
    // Don't block onboarding — mark the name step done and ask them to rename themselves.
    if (member.guild.ownerId === member.id || !member.manageable) {
      await markNameSet(member.id);
      nameCooldowns.record(member.id, COOLDOWN_KEY);
      ctx.logger.info({ userId: member.id }, 'Name step skipped (role above bot)');
      await interaction.reply({
        embeds: [
          createEmbed('warning', {
            title: 'Please change your nickname yourself',
            description:
              `Your role is higher than mine, so I cannot change your name.\n` +
              `Please set your server nickname to **${result.nickname}** yourself ` +
              `(right-click your name → Edit Server Profile).\n\n${nextStep}`,
          }),
        ],
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    await member.setNickname(result.nickname, 'Set your name (SDK Guardian)');
    await markNameSet(member.id);
    nameCooldowns.record(member.id, COOLDOWN_KEY);
    ctx.logger.info({ userId: member.id }, 'Nickname set');

    await interaction.reply({
      embeds: [
        createEmbed('success', {
          title: 'Name saved',
          description:
            `Your name is now **${result.nickname}**.\n\n` +
            (result.shortened
              ? `Your name was shortened to fit Discord's 32-character limit.\n\n`
              : '') +
            nextStep,
        }),
      ],
      flags: MessageFlags.Ephemeral,
    });
  },
});
