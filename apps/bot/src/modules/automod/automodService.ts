/**
 * Auto-moderation: anti-spam, suspicious links and raid alerts.
 *
 * Proportionate by design:
 * - Volunteers and above are never checked.
 * - The strongest automatic action is a short timeout (settings.automod.spam.timeoutMinutes).
 * - No automatic kicks or bans. Raid mode is only turned on by a person.
 * - Every action is logged in #moderator-logs with a button to undo it.
 */
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  type GuildMember,
  type Message,
} from 'discord.js';
import { BOT_NAME, COLOURS } from '../../config/constants.js';
import { findChannel } from '../../config/guild.js';
import { settings } from '../../config/settings.js';
import { toMemberIdentity } from '../../core/permissions/guard.js';
import { getPermissionLevel, PermissionLevel } from '../../core/permissions/levels.js';
import type { BotContext } from '../../core/types/BotContext.js';
import { customId } from '../../core/types/Component.js';
import { getSendableChannel } from '../../core/utils/channels.js';
import { formatDuration } from '../../core/utils/duration.js';
import { quoteText } from '../logging/messageLog.js';
import { notifyMember } from '../moderation/notify.js';
import { createCase } from '../moderation/services/caseService.js';
import { checkLinks, type LinkVerdict } from './links.js';
import { RaidTracker } from './raidTracker.js';
import { normaliseText, SpamTracker, type SpamReason, type TrackedMessage } from './spamTracker.js';

export const AUTOMOD_IDS = {
  untimeout: 'automod.untimeout',
  raid: 'automod.raid',
  appeal: 'automod.appeal',
} as const;

const DAY_MS = 24 * 60 * 60 * 1000;
const INVITE_CACHE_MS = 10 * 60 * 1000;

const spam = new SpamTracker(settings.automod.spam);
const raid = new RaidTracker(settings.automod.raid);
let ownInvites: { codes: Set<string>; fetchedAt: number } = { codes: new Set(), fetchedAt: 0 };

/** True if this member is never checked (Volunteers and above). */
function isTrusted(ctx: BotContext, member: GuildMember): boolean {
  return getPermissionLevel(toMemberIdentity(member), ctx.guild.roles) >= PermissionLevel.Volunteer;
}

/** Invite codes that lead to the SDK server (refreshed every 10 minutes). */
async function getOwnInviteCodes(ctx: BotContext, member: GuildMember): Promise<Set<string>> {
  if (Date.now() - ownInvites.fetchedAt < INVITE_CACHE_MS) return ownInvites.codes;
  const codes = new Set<string>();
  try {
    const invites = await member.guild.invites.fetch();
    for (const code of invites.keys()) codes.add(code);
    if (member.guild.vanityURLCode !== null) codes.add(member.guild.vanityURLCode);
  } catch (error) {
    ctx.logger.warn({ err: error }, 'Could not read server invites (Manage Server permission?)');
  }
  ownInvites = { codes, fetchedAt: Date.now() };
  return codes;
}

async function postAlert(
  ctx: BotContext,
  embed: EmbedBuilder,
  buttons: ButtonBuilder[] = [],
): Promise<void> {
  const channel = await getSendableChannel(
    ctx.client,
    findChannel(ctx.guild, 'moderatorLogs'),
    ctx.logger,
    'moderator log (automod)',
  );
  await channel?.send({
    embeds: [embed.setFooter({ text: `${BOT_NAME} • Auto-moderation` }).setTimestamp()],
    components:
      buttons.length > 0 ? [new ActionRowBuilder<ButtonBuilder>().addComponents(buttons)] : [],
    allowedMentions: { parse: [] },
  });
}

/** Delete messages, grouped by channel. Failures are logged, never thrown. */
async function deleteMessages(ctx: BotContext, messages: TrackedMessage[]): Promise<number> {
  const byChannel = new Map<string, string[]>();
  for (const m of messages)
    byChannel.set(m.channelId, [...(byChannel.get(m.channelId) ?? []), m.messageId]);
  let deleted = 0;
  for (const [channelId, ids] of byChannel) {
    try {
      const channel = await ctx.client.channels.fetch(channelId);
      if (channel === null || !('bulkDelete' in channel)) continue;
      const result = await channel.bulkDelete(ids, true);
      deleted += result.size;
    } catch (error) {
      ctx.logger.warn({ err: error, channelId }, 'Automod could not delete messages');
    }
  }
  return deleted;
}

const SPAM_TEXT: Record<SpamReason | 'mentions', string> = {
  repeat: 'Sending the same message again and again',
  flood: 'Sending too many messages too quickly',
  mentions: 'Mentioning too many people or roles in one message',
};

async function actOnSpam(
  ctx: BotContext,
  member: GuildMember,
  reason: SpamReason | 'mentions',
  messages: TrackedMessage[],
): Promise<void> {
  spam.clear(member.id);
  const deleted = await deleteMessages(ctx, messages);
  const minutes = settings.automod.spam.timeoutMinutes;
  const reasonText = `Automatic: ${SPAM_TEXT[reason]}`;

  let timedOut = false;
  if (member.moderatable && !member.isCommunicationDisabled()) {
    try {
      await member.timeout(minutes * 60_000, `${BOT_NAME}: ${reasonText}`);
      timedOut = true;
    } catch (error) {
      ctx.logger.warn({ err: error, userId: member.id }, 'Automod could not time out member');
    }
  }

  const delivered = timedOut
    ? await notifyMember(ctx, member.user, {
        action: 'Automatic timeout',
        reason: `${SPAM_TEXT[reason]}. This was done automatically to protect the server.`,
        duration: formatDuration(minutes),
      })
    : null;

  const doc = timedOut
    ? await createCase({
        type: 'timeout',
        targetId: member.id,
        moderatorId: ctx.client.user.id,
        reason: reasonText,
        durationMinutes: minutes,
        channelId: messages.at(-1)?.channelId ?? null,
        dmDelivered: delivered,
      })
    : null;

  const embed = new EmbedBuilder()
    .setColor(COLOURS.warning)
    .setTitle(doc ? `🛡️ Case #${doc.caseNumber} — Spam stopped` : '🛡️ Spam stopped')
    .addFields(
      { name: 'Member', value: `${member.toString()} (${member.id})`, inline: true },
      { name: 'Reason', value: SPAM_TEXT[reason], inline: true },
      { name: 'Messages deleted', value: String(deleted), inline: true },
      {
        name: 'Timeout',
        value: timedOut ? formatDuration(minutes) : 'Not given (already timed out, or I cannot)',
        inline: true,
      },
    );
  if (delivered === false)
    embed.addFields({ name: 'Member notified', value: 'No — DMs closed', inline: true });
  const sample = messages.at(-1)?.text ?? '';
  if (sample !== '') embed.addFields({ name: 'Example', value: quoteText(sample).slice(0, 1000) });

  await postAlert(
    ctx,
    embed,
    timedOut
      ? [
          new ButtonBuilder()
            .setCustomId(customId(AUTOMOD_IDS.untimeout, member.id))
            .setLabel('Cancel timeout')
            .setEmoji('↩️')
            .setStyle(ButtonStyle.Secondary),
        ]
      : [],
  );
  ctx.logger.info({ userId: member.id, reason, deleted, timedOut }, 'Automod: spam stopped');
}

const LINK_TEXT: Record<Exclude<LinkVerdict['kind'], 'ok' | 'newAccountLink'>, string> = {
  scam: 'a link that looks like a scam (pretending to be Discord or Steam)',
  invites: 'an invite link to another Discord server',
};

async function actOnLink(
  ctx: BotContext,
  message: Message<true>,
  member: GuildMember,
  verdict: LinkVerdict,
): Promise<void> {
  if (verdict.kind === 'ok') return;
  const where = `in <#${message.channelId}>`;

  if (verdict.kind === 'newAccountLink') {
    // Flag only: a Volunteer checks it. Nothing is deleted.
    const ageDays = Math.floor((Date.now() - member.user.createdTimestamp) / DAY_MS);
    await postAlert(
      ctx,
      new EmbedBuilder()
        .setColor(COLOURS.brand)
        .setTitle('🔎 Link from a new account — please check')
        .setDescription(`${where}\n\n${quoteText(message.content).slice(0, 1500)}`)
        .addFields(
          { name: 'Member', value: `${member.toString()} (${member.id})`, inline: true },
          { name: 'Account age', value: `${ageDays} day${ageDays === 1 ? '' : 's'}`, inline: true },
          { name: 'Websites', value: verdict.hosts.join(', ').slice(0, 1000), inline: true },
          { name: 'Action', value: 'None — the message was **not** deleted.' },
        ),
      [
        new ButtonBuilder()
          .setURL(message.url)
          .setLabel('Go to message')
          .setStyle(ButtonStyle.Link),
      ],
    );
    return;
  }

  try {
    await message.delete();
  } catch (error) {
    ctx.logger.warn({ err: error }, 'Automod could not delete link message');
  }
  let told: string;
  if (verdict.kind === 'scam') {
    // Public warning in the same channel, so everyone knows it was a scam.
    told = 'Warning posted in the channel.';
    try {
      await message.channel.send({
        embeds: [
          new EmbedBuilder()
            .setColor(COLOURS.error)
            .setTitle('⚠️ Scam link removed')
            .setDescription(
              `${member.toString()}, your message was removed because it contained a link ` +
                `that looks like a **scam** (pretending to be Discord or Steam, e.g. "free Nitro").\n\n` +
                '**Everyone:** do not open links offering free Nitro, gifts or prizes. ' +
                'Never log in to Discord or Steam through a link someone sends you.\n\n' +
                'If your account was hacked, please change your password and turn on two-factor authentication.',
            )
            .addFields({
              name: 'Not a scam?',
              value: 'Press **Appeal** and a Volunteer will check it.',
            })
            .setFooter({ text: `${BOT_NAME} • Auto-moderation` }),
        ],
        components: [
          new ActionRowBuilder<ButtonBuilder>().addComponents(
            new ButtonBuilder()
              .setCustomId(customId(AUTOMOD_IDS.appeal, member.id, verdict.host.slice(0, 60)))
              .setLabel('Appeal')
              .setEmoji('✋')
              .setStyle(ButtonStyle.Secondary),
          ),
        ],
        allowedMentions: { users: [member.id] },
      });
    } catch (error) {
      told = 'Could not post the warning in the channel.';
      ctx.logger.warn({ err: error }, 'Automod could not post scam warning');
    }
  } else {
    const delivered = await notifyMember(ctx, member.user, {
      action: 'Message removed',
      reason: `Your message ${where} was removed automatically because it contained ${LINK_TEXT[verdict.kind]}. No further action was taken.`,
    });
    told = delivered ? 'Member told by DM.' : 'Member not told (DMs closed).';
  }
  await postAlert(
    ctx,
    new EmbedBuilder()
      .setColor(COLOURS.error)
      .setTitle(verdict.kind === 'scam' ? '🚫 Suspicious link removed' : '🚫 Server invite removed')
      .setDescription(`${where}\n\n${quoteText(message.content).slice(0, 1500)}`)
      .addFields(
        { name: 'Member', value: `${member.toString()} (${member.id})`, inline: true },
        {
          name: verdict.kind === 'scam' ? 'Website' : 'Invite',
          value: verdict.kind === 'scam' ? verdict.host : verdict.codes.join(', '),
          inline: true,
        },
        { name: 'Action', value: `Message deleted. ${told} No timeout.` },
      ),
  );
  ctx.logger.info({ userId: member.id, kind: verdict.kind }, 'Automod: link removed');
}

/** Check one new message. Called from the messageCreate event. */
export async function checkMessage(ctx: BotContext, message: Message<true>): Promise<void> {
  const member = message.member;
  if (member === null || isTrusted(ctx, member)) return;
  const { spam: spamSettings, links: linkSettings } = settings.automod;

  if (linkSettings.enabled && /https?:\/\/|discord\.gg/i.test(message.content)) {
    const verdict = checkLinks(message.content, {
      blockedDomains: linkSettings.blockedDomains,
      blockOtherServerInvites: linkSettings.blockOtherServerInvites,
      accountAgeDays: (Date.now() - member.user.createdTimestamp) / DAY_MS,
      newAccountDays: linkSettings.newAccountDays,
      ownInviteCodes: await getOwnInviteCodes(ctx, member),
    });
    if (verdict.kind === 'scam' || verdict.kind === 'invites') {
      await actOnLink(ctx, message, member, verdict);
      return; // Message is gone — no need for spam checks.
    }
    if (verdict.kind === 'newAccountLink') await actOnLink(ctx, message, member, verdict);
  }

  if (!spamSettings.enabled) return;
  const tracked: TrackedMessage = {
    messageId: message.id,
    channelId: message.channelId,
    text: normaliseText(message.content),
    at: message.createdTimestamp,
  };

  const mentions =
    message.mentions.users.size + message.mentions.roles.size + (message.mentions.everyone ? 1 : 0);
  if (mentions > spamSettings.maxMentions) {
    await actOnSpam(ctx, member, 'mentions', [tracked]);
    return;
  }

  const result = spam.add(member.id, tracked);
  if (result !== null) await actOnSpam(ctx, member, result.reason, result.messages);
  spam.prune(Date.now());
}

/** Record a join and alert Volunteers if many people join at once. */
export async function checkJoin(ctx: BotContext): Promise<void> {
  if (!settings.automod.raid.enabled) return;
  const count = raid.addJoin(Date.now());
  if (count === null) return;

  await postAlert(
    ctx,
    new EmbedBuilder()
      .setColor(COLOURS.error)
      .setTitle('🚨 Possible raid — many people joining')
      .setDescription(
        `**${count}** people joined in the last ${settings.automod.raid.windowSeconds} seconds.\n\n` +
          '**Raid mode** makes new joiners wait **10 minutes** before they can post ' +
          '(Discord "High" verification level). Nobody is kicked or banned.\n' +
          'Turn it off again when things are calm.',
      ),
    [
      new ButtonBuilder()
        .setCustomId(customId(AUTOMOD_IDS.raid, 'on'))
        .setLabel('Turn raid mode ON')
        .setEmoji('🛡️')
        .setStyle(ButtonStyle.Danger),
      new ButtonBuilder()
        .setCustomId(customId(AUTOMOD_IDS.raid, 'off'))
        .setLabel('Turn raid mode OFF')
        .setStyle(ButtonStyle.Secondary),
    ],
  );
  ctx.logger.warn({ count }, 'Automod: possible raid');
}
