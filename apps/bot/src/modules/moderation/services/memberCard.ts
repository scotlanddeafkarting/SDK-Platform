/**
 * Member card (Apps → Member card, Volunteers and above).
 *
 * Privacy: shows only club and Discord information. No address, email,
 * phone, date of birth, medical or payment details — those stay in SDK Hub.
 */
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  time,
  TimestampStyles,
  type GuildMember,
} from 'discord.js';
import { BOT_NAME, COLOURS, SLOGAN } from '../../../config/constants.js';
import type { GuildConfig } from '../../../config/guild.js';
import { customId } from '../../../core/types/Component.js';
import { SELF_ASSIGN_ROLES } from '../../welcome/roles.js';

export const MEMBER_CARD_IDS = { history: 'mod.cardHistory' } as const;

/** Everything the card shows, gathered first so the layout is easy to test. */
export interface MemberCardData {
  displayName: string;
  username: string;
  userId: string;
  avatarUrl: string;
  roleIds: ReadonlySet<string>;
  joinedAt: Date | null;
  accountCreatedAt: Date;
  timedOutUntil: Date | null;
  rulesAgreed: { version: number; at: Date } | null;
  activeWarnings: number;
  totalCases: number;
  openReports: number;
}

const OFFICE_LABELS: Record<keyof GuildConfig['roles']['offices'], string> = {
  fixturesEventsOfficer: 'Fixtures & Events Officer',
  safeguardingOfficer: 'Safeguarding Officer',
  mensTeamCaptain: "Men's Team Captain",
  womensTeamCaptain: "Women's Team Captain",
  mensTeamManager: "Men's Team Manager",
  womensTeamManager: "Women's Team Manager",
  socialMediaOfficer: 'Social Media Officer',
};

export function clubRole(roles: GuildConfig['roles'], ids: ReadonlySet<string>): string {
  if (ids.has(roles.sdkJuniorMember)) return '🔰 SDK Junior Member (14–17)';
  if (ids.has(roles.sdkMember)) return 'SDK Member';
  if (ids.has(roles.guest)) return 'Guest';
  return 'None yet (has not agreed to the rules)';
}

export function officerRoles(roles: GuildConfig['roles'], ids: ReadonlySet<string>): string[] {
  const list: string[] = [];
  if (ids.has(roles.sdkFounder)) list.push('SDK Founder');
  if (ids.has(roles.chairperson)) list.push('Chairperson');
  if (ids.has(roles.secretary)) list.push('Secretary');
  if (ids.has(roles.treasurer)) list.push('Treasurer');
  if (ids.has(roles.trustees)) list.push('Trustee');
  if (ids.has(roles.admins)) list.push('Admin');
  if (ids.has(roles.volunteer)) list.push('Volunteer');
  for (const [key, id] of Object.entries(roles.offices) as [keyof typeof OFFICE_LABELS, string][]) {
    if (id !== '' && ids.has(id)) list.push(OFFICE_LABELS[key]);
  }
  return list;
}

/** Colour bar: red = timed out, yellow = active warnings, blue = member, grey = guest. */
export function cardColour(data: MemberCardData, roles: GuildConfig['roles'], now: Date): number {
  if (data.timedOutUntil !== null && data.timedOutUntil > now) return COLOURS.error;
  if (data.activeWarnings > 0) return COLOURS.warning;
  if (data.roleIds.has(roles.sdkMember) || data.roleIds.has(roles.sdkJuniorMember))
    return COLOURS.brand;
  return COLOURS.neutral;
}

const date = (d: Date): string =>
  `${time(d, TimestampStyles.LongDate)} (${time(d, TimestampStyles.RelativeTime)})`;

export function buildMemberCard(
  data: MemberCardData,
  roles: GuildConfig['roles'],
  now = new Date(),
): EmbedBuilder {
  const offices = officerRoles(roles, data.roleIds);
  const notifications = SELF_ASSIGN_ROLES.filter((r) => {
    const id = roles.selfAssign[r.key];
    return id !== '' && data.roleIds.has(id);
  }).map((r) => `${r.emoji} ${r.label}`);
  const isJunior = data.roleIds.has(roles.sdkJuniorMember);
  const timedOut = data.timedOutUntil !== null && data.timedOutUntil > now;

  const embed = new EmbedBuilder()
    .setColor(cardColour(data, roles, now))
    .setTitle(`🪪 Member card — ${data.displayName}`)
    .setDescription(
      `@${data.username} · ${data.userId}` +
        (isJunior
          ? '\n\n🔰 **Junior member (14–17).** Follow the SDK safeguarding guidance in all contact.'
          : '') +
        (timedOut && data.timedOutUntil
          ? `\n\n🔇 **Timed out** until ${time(data.timedOutUntil, TimestampStyles.LongDateShortTime)}`
          : ''),
    )
    .setThumbnail(data.avatarUrl)
    .addFields(
      { name: 'Club role', value: clubRole(roles, data.roleIds), inline: true },
      { name: 'Team', value: 'Not linked yet', inline: true },
      { name: 'Officer role', value: offices.length > 0 ? offices.join(', ') : '—', inline: true },
      {
        name: 'Notifications',
        value: notifications.length > 0 ? notifications.join(' · ') : '—',
      },
      {
        name: 'Membership (SDK Hub)',
        value: 'Status, member since and renewal date: **not linked yet**.',
      },
      {
        name: 'Joined server',
        value: data.joinedAt ? date(data.joinedAt) : 'Unknown',
        inline: true,
      },
      { name: 'Account created', value: date(data.accountCreatedAt), inline: true },
      {
        name: 'Rules agreed',
        value: data.rulesAgreed
          ? `✅ Version ${data.rulesAgreed.version} · ${time(data.rulesAgreed.at, TimestampStyles.ShortDate)}`
          : '❌ Not yet',
        inline: true,
      },
      {
        name: 'Active warnings',
        value: data.activeWarnings > 0 ? `⚠️ ${data.activeWarnings}` : '0',
        inline: true,
      },
      { name: 'Total cases', value: String(data.totalCases), inline: true },
      { name: 'Open reports', value: String(data.openReports), inline: true },
    )
    .setFooter({ text: `${BOT_NAME} • ${SLOGAN}` });
  return embed;
}

export function memberCardButtons(userId: string): ActionRowBuilder<ButtonBuilder> {
  return new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(customId(MEMBER_CARD_IDS.history, userId))
      .setLabel('View history')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setURL(`https://discord.com/users/${userId}`)
      .setLabel('Profile')
      .setStyle(ButtonStyle.Link),
  );
}

/** Collect the card data for a member (Discord + database). */
export async function gatherMemberCardData(
  member: GuildMember,
  lookups: {
    rulesAgreed(userId: string): Promise<{ version: number; at: Date } | null>;
    activeWarnings(userId: string): Promise<number>;
    totalCases(userId: string): Promise<number>;
    openReports(userId: string): Promise<number>;
  },
): Promise<MemberCardData> {
  const [rulesAgreed, activeWarnings, totalCases, openReports] = await Promise.all([
    lookups.rulesAgreed(member.id),
    lookups.activeWarnings(member.id),
    lookups.totalCases(member.id),
    lookups.openReports(member.id),
  ]);
  return {
    displayName: member.displayName,
    username: member.user.username,
    userId: member.id,
    avatarUrl: member.displayAvatarURL({ size: 128 }),
    roleIds: new Set(member.roles.cache.keys()),
    joinedAt: member.joinedAt,
    accountCreatedAt: member.user.createdAt,
    timedOutUntil: member.communicationDisabledUntil,
    rulesAgreed,
    activeWarnings,
    totalCases,
    openReports,
  };
}
