import {
  ApplicationCommandType,
  ContextMenuCommandBuilder,
  MessageFlags,
  PermissionFlagsBits,
} from 'discord.js';
import { ValidationError } from '../../../core/errors/AppError.js';
import { PermissionLevel } from '../../../core/permissions/levels.js';
import { defineUserMenu } from '../../../core/types/Command.js';
import { MemberOnboarding } from '../../welcome/models/MemberOnboarding.js';
import { ReportCase } from '../../reports/models/ReportCase.js';
import { ModCase } from '../models/ModCase.js';
import { countActiveWarnings } from '../services/caseService.js';
import {
  buildMemberCard,
  gatherMemberCardData,
  memberCardButtons,
} from '../services/memberCard.js';

/** Right-click a person → Apps → Member card (Volunteers and above). */
export default defineUserMenu({
  data: new ContextMenuCommandBuilder()
    .setName('Member card')
    .setType(ApplicationCommandType.User)
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers),
  permission: PermissionLevel.Volunteer,
  cooldownSeconds: 3,
  async execute(interaction, ctx) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const member = interaction.targetMember;
    if (member === null) throw new ValidationError('That person is not in the server.');

    const data = await gatherMemberCardData(member, {
      async rulesAgreed(userId) {
        const doc = await MemberOnboarding.findOne({ userId }).lean();
        const last = doc?.acceptances.at(-1);
        return last ? { version: last.version, at: last.acceptedAt } : null;
      },
      activeWarnings: (userId) => countActiveWarnings(userId),
      totalCases: (userId) => ModCase.countDocuments({ targetId: userId }),
      openReports: (userId) =>
        ReportCase.countDocuments({ reportedId: userId, status: { $in: ['open', 'taken'] } }),
    });

    await interaction.editReply({
      embeds: [buildMemberCard(data, ctx.guild.roles)],
      components: [memberCardButtons(member.id)],
    });
  },
});
