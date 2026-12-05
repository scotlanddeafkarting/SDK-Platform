/**
 * Report cases: create, open a private report channel, optional video chat,
 * close with a transcript, and delete old records.
 */
import {
  AttachmentBuilder,
  ChannelType,
  ComponentType,
  EmbedBuilder,
  OverwriteType,
  PermissionFlagsBits,
  type Guild,
  type GuildMember,
  type GuildTextBasedChannel,
  type Message,
  type OverwriteResolvable,
} from 'discord.js';
import { COLOURS } from '../../config/constants.js';
import { findChannel } from '../../config/guild.js';
import { settings } from '../../config/settings.js';
import { nextSequence } from '../../core/database/models/Counter.js';
import { AppError, NotFoundError, ValidationError } from '../../core/errors/AppError.js';
import { toMemberIdentity } from '../../core/permissions/guard.js';
import { getPermissionLevel, PermissionLevel } from '../../core/permissions/levels.js';
import type { BotContext } from '../../core/types/BotContext.js';
import { buildTranscript, type TranscriptMessage } from '../logging/messageLog.js';
import {
  ReportCase,
  type ReportCaseDoc,
  type ReportCaseStatus,
  type ReportKind,
  type TranscriptLine,
} from './models/ReportCase.js';
import {
  buildReportPanel,
  caseName,
  logButtons,
  reportWebUrl,
  statusText,
  ticketButtons,
  ticketChannelName,
} from './reportForm.js';
import { ensurePermanentMessage, type PermanentResult } from '../../core/utils/permanentMessage.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_TRANSCRIPT_MESSAGES = 2000;

/** Reserve the next case number before the log message exists. */
export async function nextReportNumber(): Promise<number> {
  return nextSequence('reportCase');
}

export async function saveReportCase(input: {
  caseNumber: number;
  kind?: ReportKind;
  subject?: string | null;
  details?: string | null;
  reporterId: string;
  reportedId: string | null;
  logChannelId: string;
  logMessageId: string;
  now?: Date;
}): Promise<void> {
  const now = input.now ?? new Date();
  await ReportCase.create({
    caseNumber: input.caseNumber,
    kind: input.kind ?? 'user',
    subject: input.subject ?? null,
    details: input.details ?? null,
    reporterId: input.reporterId,
    reportedId: input.reportedId,
    logChannelId: input.logChannelId,
    logMessageId: input.logMessageId,
    createdAt: now,
    deleteAt: new Date(now.getTime() + settings.reports.transcriptRetentionDays * DAY_MS),
  });
}

export async function getReportCase(caseNumber: number): Promise<ReportCaseDoc> {
  const doc = await ReportCase.findOne({ caseNumber }).lean();
  if (doc === null) throw new NotFoundError(`${caseName(caseNumber)} no longer exists.`);
  return doc;
}

/** Role IDs that can see every report channel (Volunteers and above). */
function staffRoleIds(ctx: BotContext): string[] {
  const { roles } = ctx.guild;
  return [
    roles.volunteer,
    roles.trustees,
    roles.chairperson,
    roles.secretary,
    roles.treasurer,
    roles.admins,
    roles.sdkFounder,
    ...Object.values(roles.offices),
  ].filter((id) => id !== '');
}

/** Who can claim and close a case: the Safeguarding Officer, Trustees and above. */
export function canHandleReports(ctx: BotContext, member: GuildMember): boolean {
  const safeguarding = ctx.guild.roles.offices.safeguardingOfficer;
  if (safeguarding !== '' && member.roles.cache.has(safeguarding)) return true;
  return getPermissionLevel(toMemberIdentity(member), ctx.guild.roles) >= PermissionLevel.Trustee;
}

/** Who can see a report channel: reporter + staff. Never the reported person. */
function ticketOverwrites(
  ctx: BotContext,
  guild: Guild,
  report: ReportCaseDoc,
  kind: 'text' | 'video',
): OverwriteResolvable[] {
  const base =
    kind === 'text'
      ? [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.ReadMessageHistory,
          PermissionFlagsBits.AttachFiles,
          PermissionFlagsBits.EmbedLinks,
        ]
      : [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.Connect,
          PermissionFlagsBits.Speak,
          PermissionFlagsBits.Stream,
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.ReadMessageHistory,
        ];
  const overwrites: OverwriteResolvable[] = [
    {
      id: guild.roles.everyone.id,
      deny: [PermissionFlagsBits.ViewChannel],
      type: OverwriteType.Role,
    },
    {
      id: ctx.client.user.id,
      allow: [...base, PermissionFlagsBits.ManageChannels],
      type: OverwriteType.Member,
    },
    ...staffRoleIds(ctx).map((id) => ({ id, allow: base, type: OverwriteType.Role })),
    { id: report.reporterId, allow: base, type: OverwriteType.Member },
  ];
  // The reported person must never see it, even if they have a staff role.
  if (report.reportedId !== null && report.reportedId !== report.reporterId) {
    overwrites.push({
      id: report.reportedId,
      deny: [PermissionFlagsBits.ViewChannel],
      type: OverwriteType.Member,
    });
  }
  return overwrites;
}

/** The category report channels go in (same as settings.reports.ticketCategoryFromChannel). */
async function ticketCategoryId(ctx: BotContext, guild: Guild): Promise<string | null> {
  const id = findChannel(ctx.guild, settings.reports.ticketCategoryFromChannel);
  if (id === '') return null;
  const channel = await guild.channels.fetch(id).catch(() => null);
  return channel?.parentId ?? null;
}

/** Update the report in #moderator-logs. */
async function updateLogMessage(
  ctx: BotContext,
  report: ReportCaseDoc,
  files: AttachmentBuilder[] = [],
): Promise<Message | null> {
  try {
    const channel = await ctx.client.channels.fetch(report.logChannelId);
    if (channel === null || !channel.isTextBased()) return null;
    const message = await channel.messages.fetch(report.logMessageId);
    const old = message.embeds[0];
    if (old === undefined) return null;

    const embed = EmbedBuilder.from(old).setColor(
      report.status === 'open'
        ? COLOURS.warning
        : report.status === 'taken'
          ? COLOURS.brand
          : report.status === 'resolved'
            ? COLOURS.success
            : COLOURS.neutral,
    );
    embed.setFields(
      old.fields.map((f) =>
        f.name === 'Status' ? { ...f, value: statusText(report.status, report) } : f,
      ),
    );
    // Keep the "Go to message" link if there was one.
    const webUrl = reportWebUrl(ctx.env.WEBSITE_URL, report.caseNumber);
    const link = message.components
      .flatMap((row) => (row.type === ComponentType.ActionRow ? row.components : []))
      .map((c) => (c.type === ComponentType.Button ? c.url : null))
      .find(
        (url): url is string => typeof url === 'string' && url.startsWith('https://discord.com/'),
      );

    return await message.edit({
      embeds: [embed],
      components: logButtons(report.status, report.caseNumber, link ?? null, webUrl),
      ...(files.length > 0 ? { files } : {}),
    });
  } catch (error) {
    ctx.logger.warn(
      { err: error, caseNumber: report.caseNumber },
      'Could not update report log message',
    );
    return null;
  }
}

/** Report channels that are open right now (channel ID → case number). Used by the live transcript copy. */
const openTicketChannels = new Map<string, number>();

/** Load open report channels when the bot starts. */
export async function loadOpenTicketChannels(): Promise<void> {
  openTicketChannels.clear();
  const open = await ReportCase.find(
    { status: { $in: ['open', 'taken'] }, ticketChannelId: { $ne: null } },
    { caseNumber: 1, ticketChannelId: 1 },
  ).lean();
  for (const r of open)
    if (r.ticketChannelId !== null) openTicketChannels.set(r.ticketChannelId, r.caseNumber);
}

/** Copy one report-channel message into the case (for the SDK website). Returns false if not a report channel. */
export async function appendTranscriptLine(
  channelId: string,
  line: TranscriptLine,
): Promise<boolean> {
  const caseNumber = openTicketChannels.get(channelId);
  if (caseNumber === undefined) return false;
  await ReportCase.updateOne(
    { caseNumber },
    { $push: { transcript: { $each: [line], $slice: -MAX_TRANSCRIPT_MESSAGES } } },
  );
  return true;
}

/** New report → open its private channel straight away (not claimed yet). */
export async function openReportChannel(
  ctx: BotContext,
  guild: Guild,
  caseNumber: number,
): Promise<GuildTextBasedChannel> {
  const report = await getReportCase(caseNumber);
  if (report.ticketChannelId !== null) {
    const existing = await guild.channels.fetch(report.ticketChannelId).catch(() => null);
    if (existing?.isTextBased() === true) return existing;
  }
  const parent = await ticketCategoryId(ctx, guild);
  if (parent === null) {
    throw new AppError(
      'I cannot find the category for report channels. Check reports.ticketCategoryFromChannel in settings.',
    );
  }

  const channel = await guild.channels.create({
    name: ticketChannelName(caseNumber),
    type: ChannelType.GuildText,
    parent,
    topic: `${caseName(caseNumber)} — private. Only the reporter and SDK staff can see this channel.`,
    permissionOverwrites: ticketOverwrites(ctx, guild, report, 'text'),
    reason: `${caseName(caseNumber)} opened`,
  });
  const updated = await ReportCase.findOneAndUpdate(
    { caseNumber },
    { $set: { ticketChannelId: channel.id } },
    { returnDocument: 'after' },
  ).lean();
  openTicketChannels.set(channel.id, caseNumber);

  // Safeguarding Officer is asked first; Trustees can also claim.
  const safeguardingRole = ctx.guild.roles.offices.safeguardingOfficer;
  const ping = [`<@${report.reporterId}>`, safeguardingRole !== '' ? `<@&${safeguardingRole}>` : '']
    .filter(Boolean)
    .join(' ');
  await channel.send({
    content: ping,
    embeds: [
      new EmbedBuilder()
        .setColor(COLOURS.warning)
        .setTitle(caseName(caseNumber))
        .setDescription(
          `Hi <@${report.reporterId}>, thank you for your report. A member of SDK staff will be with you soon.\n\n` +
            '• Write here in English, or\n' +
            '• press **BSL video chat** if you prefer to sign face to face.\n\n' +
            'This channel is private. The person you reported **cannot** see it.\n' +
            'When the case is finished, a copy is kept for 12 months, then deleted.\n\n' +
            '**Staff:** the Safeguarding Officer is asked first. A Trustee can press **Claim** if they are not available.',
        ),
    ],
    components: ticketButtons(caseNumber, false, false),
    allowedMentions: {
      users: [report.reporterId],
      roles: safeguardingRole !== '' ? [safeguardingRole] : [],
    },
  });

  // Copy the report details into the channel for staff.
  try {
    const logChannel = await ctx.client.channels.fetch(report.logChannelId);
    const logMessage = logChannel?.isTextBased()
      ? await logChannel.messages.fetch(report.logMessageId)
      : null;
    const details = logMessage?.embeds[0];
    if (details) {
      await channel.send({
        embeds: [
          EmbedBuilder.from(details).setFields(
            details.fields.filter((f) => f.name !== 'Status' && f.name !== 'Reported by'),
          ),
        ],
        allowedMentions: { parse: [] },
      });
    }
  } catch (error) {
    ctx.logger.warn({ err: error }, 'Could not copy report details into report channel');
  }

  if (updated !== null) await updateLogMessage(ctx, updated);
  return channel;
}

/** "Claim": a staff member takes responsibility for the case. */
export async function claimReport(
  ctx: BotContext,
  guild: Guild,
  caseNumber: number,
  handlerId: string,
): Promise<GuildTextBasedChannel> {
  const before = await getReportCase(caseNumber);
  if (before.status !== 'open')
    throw new ValidationError(`${caseName(caseNumber)} has already been claimed or closed.`);
  // Older reports (before 5 Dec 2026) have no channel yet.
  const channel = await openReportChannel(ctx, guild, caseNumber);

  const updated = await ReportCase.findOneAndUpdate(
    { caseNumber, status: 'open' },
    { $set: { status: 'taken', handlerId, claimedAt: new Date() } },
    { returnDocument: 'after' },
  ).lean();
  if (updated === null)
    throw new ValidationError(`${caseName(caseNumber)} has already been claimed.`);

  await channel.send({
    embeds: [
      new EmbedBuilder()
        .setColor(COLOURS.brand)
        .setDescription(`✋ <@${handlerId}> has claimed this case and will help you.`),
    ],
    allowedMentions: { users: [updated.reporterId] },
  });
  await updateLogMessage(ctx, updated);
  return channel;
}

/** Re-draw the buttons on the first bot message in a report channel. */
export async function refreshTicketButtons(
  channel: GuildTextBasedChannel,
  report: ReportCaseDoc,
): Promise<void> {
  const messages = await channel.messages.fetch({ limit: 20 }).catch(() => null);
  const first = messages
    ?.filter((m) => m.author.id === channel.client.user.id && m.components.length > 0)
    .last();
  await first
    ?.edit({
      components: ticketButtons(
        report.caseNumber,
        report.videoChannelId !== null,
        report.status !== 'open',
      ),
    })
    .catch(() => undefined);
}

/** Post or update the permanent panel in #report-an-issue. */
export async function ensureReportPanel(ctx: BotContext): Promise<PermanentResult> {
  return ensurePermanentMessage(
    ctx.client,
    ctx.logger,
    'report-panel',
    findChannel(ctx.guild, 'reportAnIssue'),
    buildReportPanel(),
  );
}

/** "Video chat": create a private voice/video channel for the case. */
export async function openVideo(
  ctx: BotContext,
  guild: Guild,
  caseNumber: number,
): Promise<string> {
  const report = await getReportCase(caseNumber);
  if (report.status !== 'taken' && report.status !== 'open')
    throw new ValidationError('This case is not open.');
  if (report.videoChannelId !== null) return report.videoChannelId;

  const parent = await ticketCategoryId(ctx, guild);
  const channel = await guild.channels.create({
    name: caseName(caseNumber),
    type: ChannelType.GuildVoice,
    parent,
    permissionOverwrites: ticketOverwrites(ctx, guild, report, 'video'),
    reason: `${caseName(caseNumber)} video chat`,
  });
  await ReportCase.updateOne({ caseNumber }, { $set: { videoChannelId: channel.id } });
  return channel.id;
}

async function collectMessages(channel: GuildTextBasedChannel): Promise<TranscriptMessage[]> {
  const all: TranscriptMessage[] = [];
  let before: string | undefined;
  while (all.length < MAX_TRANSCRIPT_MESSAGES) {
    const batch = await channel.messages.fetch({ limit: 100, ...(before ? { before } : {}) });
    if (batch.size === 0) break;
    for (const m of batch.values()) {
      const embedText = m.embeds
        .map((e) =>
          [e.title, e.description, ...e.fields.map((f) => `${f.name}: ${f.value}`)]
            .filter(Boolean)
            .join('\n'),
        )
        .join('\n');
      all.push({
        authorId: m.author.id,
        authorName: m.member?.displayName ?? m.author.username,
        content: [m.content, embedText].filter((t) => t !== '').join('\n'),
        createdAt: m.createdAt,
        attachments: [...m.attachments.values()].map((a) => a.name),
      });
    }
    before = batch.last()?.id;
  }
  return all;
}

/** "Resolved" or "Close without action": save transcript, delete channels, update the log. */
export async function closeReport(
  ctx: BotContext,
  guild: Guild,
  caseNumber: number,
  closedBy: string,
  outcome: Extract<ReportCaseStatus, 'resolved' | 'closed'>,
  reason: string | null = null,
): Promise<void> {
  const report = await getReportCase(caseNumber);
  if (report.status === 'resolved' || report.status === 'closed') {
    throw new ValidationError(`${caseName(caseNumber)} is already closed.`);
  }

  const files: AttachmentBuilder[] = [];
  if (report.ticketChannelId !== null) {
    const channel = await guild.channels.fetch(report.ticketChannelId).catch(() => null);
    if (channel?.isTextBased() === true) {
      const messages = await collectMessages(channel);
      const closer = await guild.members.fetch(closedBy).catch(() => null);
      const text = buildTranscript(messages, {
        title: `${caseName(caseNumber)} transcript`,
        channelName: channel.name,
        deletedBy: closer ? `${closer.displayName} (${closedBy})` : closedBy,
        at: new Date(),
        byLabel: outcome === 'resolved' ? 'Resolved by' : 'Closed by',
        atLabel: 'Closed at',
      });
      files.push(
        new AttachmentBuilder(Buffer.from(text, 'utf8'), {
          name: `${ticketChannelName(caseNumber)}-transcript.txt`,
        }),
      );
    }
  }

  const updated = await ReportCase.findOneAndUpdate(
    { caseNumber, status: { $in: ['open', 'taken'] } },
    {
      $set: {
        status: outcome,
        closedAt: new Date(),
        closeReason: reason,
        handlerId: report.handlerId ?? closedBy,
      },
    },
    { returnDocument: 'after' },
  ).lean();
  if (updated === null) throw new ValidationError(`${caseName(caseNumber)} is already closed.`);

  await updateLogMessage(ctx, { ...updated, handlerId: closedBy }, files);

  if (report.ticketChannelId !== null) openTicketChannels.delete(report.ticketChannelId);
  for (const id of [report.ticketChannelId, report.videoChannelId]) {
    if (id === null) continue;
    const channel = await guild.channels.fetch(id).catch(() => null);
    await channel?.delete(`${caseName(caseNumber)} ${outcome}`).catch((error: unknown) => {
      ctx.logger.warn({ err: error, channelId: id }, 'Could not delete report channel');
    });
  }
  ctx.logger.info({ caseNumber, outcome, by: closedBy }, 'Report closed');
}

/** Delete report records and their log messages after the retention period. */
export async function deleteExpiredReports(ctx: BotContext, now = new Date()): Promise<number> {
  const expired = await ReportCase.find({ deleteAt: { $lte: now } }).lean();
  for (const report of expired) {
    try {
      const channel = await ctx.client.channels.fetch(report.logChannelId).catch(() => null);
      if (channel?.isTextBased() === true) {
        await channel.messages.delete(report.logMessageId).catch(() => undefined);
      }
    } finally {
      await ReportCase.deleteOne({ caseNumber: report.caseNumber });
    }
  }
  if (expired.length > 0) ctx.logger.info({ count: expired.length }, 'Expired reports deleted');
  return expired.length;
}

/** The log channel for new reports. */
export function reportLogChannelId(ctx: BotContext): string {
  return findChannel(ctx.guild, 'moderatorLogs');
}
