import { EmbedBuilder, MessageFlags, time, TimestampStyles } from 'discord.js';
import { COLOURS } from '../../../config/constants.js';
import { createEmbed } from '../../../core/embeds/embedFactory.js';
import { AppError } from '../../../core/errors/AppError.js';
import { PermissionLevel } from '../../../core/permissions/levels.js';
import { defineComponent } from '../../../core/types/Component.js';
import { getSendableChannel } from '../../../core/utils/channels.js';
import { IDS } from '../messages.js';
import {
  getCurrentRulesVersion,
  hasAcceptedVersion,
  hasSetName,
  recordAcceptance,
} from '../services/onboardingService.js';
import { findChannel } from '../../../config/guild.js';

/** "I have read and agree" → give Guest (if not already a member) and log it. */
export default defineComponent({
  prefix: IDS.agreeButton,
  permission: PermissionLevel.Everyone,
  async execute(interaction, _args, ctx) {
    if (!interaction.isButton()) return;
    const member = interaction.member;
    const roles = ctx.guild.roles;

    if (!(await hasSetName(member.id))) {
      await interaction.reply({
        embeds: [
          createEmbed('warning', {
            title: 'Set your name first',
            description: 'Please press **Set your name** first, then agree to the rules.',
          }),
        ],
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const isMember =
      member.roles.cache.has(roles.sdkMember) || member.roles.cache.has(roles.sdkJuniorMember);
    const hasAccess = isMember || member.roles.cache.has(roles.guest);

    // "Already agreed" only if they also still have access. Otherwise carry on
    // and give Guest again (safety net, e.g. roles removed by mistake).
    const version = await getCurrentRulesVersion();
    if (hasAccess && (await hasAcceptedVersion(member.id, version))) {
      await interaction.reply({
        embeds: [
          createEmbed('info', {
            title: 'Already agreed',
            description: `You have already agreed to rules version ${version}. Thank you!`,
          }),
        ],
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    // Members keep their member role; everyone else receives Guest.
    let gaveGuest = false;
    if (!isMember && !member.roles.cache.has(roles.guest)) {
      try {
        await member.roles.add(roles.guest, `Agreed to rules version ${version}`);
        gaveGuest = true;
      } catch (error) {
        ctx.logger.error({ err: error, userId: member.id }, 'Could not give Guest role');
        throw new AppError(
          'I could not give you access. Please tell an Admin — my role may need to be moved higher.',
        );
      }
    }

    const acceptedAt = new Date();
    await recordAcceptance(member.id, version, acceptedAt);

    // Log to #sdk-rules-log
    const logChannel = await getSendableChannel(
      ctx.client,
      findChannel(ctx.guild, 'sdkRulesLog'),
      ctx.logger,
      'rules log',
    );
    await logChannel?.send({
      embeds: [
        new EmbedBuilder()
          .setColor(COLOURS.success)
          .setTitle('✅ Rules Accepted')
          .addFields(
            { name: 'Member', value: member.toString(), inline: true },
            { name: 'Discord ID', value: member.id, inline: true },
            { name: 'Name set', value: member.displayName, inline: true },
            { name: 'Rules', value: `Version ${version}`, inline: true },
            { name: 'Guest role', value: gaveGuest ? 'Given' : 'Not needed', inline: true },
            {
              name: 'Agreed at',
              value: time(acceptedAt, TimestampStyles.LongDateShortTime),
              inline: true,
            },
          ),
      ],
      allowedMentions: { parse: [] },
    });

    const chooseYourRoles = findChannel(ctx.guild, 'chooseYourRoles');
    const howToJoin = findChannel(ctx.guild, 'howToJoin');
    const next: string[] = [];
    if (chooseYourRoles !== '') next.push(`• Pick your notifications in <#${chooseYourRoles}>`);
    if (howToJoin !== '') next.push(`• Want to become a member? See <#${howToJoin}>`);

    await interaction.reply({
      embeds: [
        createEmbed('success', {
          title: `Welcome, ${member.displayName}!`,
          description:
            (gaveGuest
              ? 'You now have access to the community channels.\n\n'
              : 'Thank you for agreeing.\n\n') + next.join('\n'),
        }),
      ],
      flags: MessageFlags.Ephemeral,
    });
  },
});
