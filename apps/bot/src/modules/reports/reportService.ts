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
  type GuildTextBasedChannel,
  type Message,
  type OverwriteResolvable,
} from 'discord.js';
import { COLOURS } from '../../config/constants.js';
import { findChannel } from '../../config/guild.js';
import { settings } from '../../config/settings.js';
import { nextSequence } from '../../core/database/models/Counter.js';
import { AppError, NotFoundError, ValidationError } from '../../core/errors/AppError.js';
import type { BotContext } from '../../core/types/BotContext.js';
import { buildTranscript, type TranscriptMessage } from '../logging/messageLog.js';
import { ReportCase, type ReportCaseDoc, type ReportCaseStatus } from './models/ReportCase.js';
import {
  caseName,
  logButtons,
  statusText,
  ticketButtons,
  ticketChannelName,
} from './reportForm.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_TRANSCRIPT_MESSAGES = 2000;

/** Reserve the next case number before the log message exists. */
export async function nextReportNumber(): Promise<number> {
  return nextSequence('reportCase');
}

export async function saveReportCase(input: {
  caseNumber: number;
  reporterId: string;
  reportedId: string | null;
  logChannelId: string;
  logMessageId: string;
  now?: Date;
}): Promise<void> {
  const now = input.now ?? new Date();
  await ReportCase.create({
    caseNumber: input.caseNumber,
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
    const link = message.components
      .flatMap((row) => (row.type === ComponentType.ActionRow ? row.components : []))
      .map((c) => (c.type === ComponentType.Button ? c.url : null))
      .find((url): url is string => typeof url === 'string');

    return await message.edit({
      embeds: [embed],
      components: logButtons(report.status, report.caseNumber, link ?? null),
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

/** "Take case": create the private report channel. */
export async function takeReport(
  ctx: BotContext,
  guild: Guild,
  caseNumber: number,
  handlerId: string,
): Promise<GuildTextBasedChannel> {
  const report = await getReportCase(caseNumber);
  if (report.status !== 'open')
    throw new ValidationError(`${caseName(caseNumber)} has already been taken or closed.`);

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
    topic: `${caseName(caseNumber)} — private. Only the reporter and Volunteers can see this channel.`,
    permissionOverwrites: ticketOverwrites(ctx, guild, report, 'text'),
    reason: `${caseName(caseNumber)} taken by ${handlerId}`,
  });

  const updated = await ReportCase.findOneAndUpdate(
    { caseNumber, status: 'open' },
    { $set: { status: 'taken', handlerId, ticketChannelId: channel.id } },
    { returnDocument: 'after' },
  ).lean();
  if (updated === null) {
    // Someone else took it at the same moment.
    await channel.delete('Duplicate report channel').catch(() => undefined);
    throw new ValidationError(`${caseName(caseNumber)} has already been taken.`);
  }

  await channel.send({
    content: `<@${report.reporterId}> <@${handlerId}>`,
    embeds: [
      new EmbedBuilder()
        .setColor(COLOURS.brand)
        .setTitle(caseName(caseNumber))
        .setDescription(
          `Hi <@${report.reporterId}>, thank you for your report.\n` +
            `<@${handlerId}> from the SDK Volunteers is here to help.\n\n` +
            '• You can write here in English, or\n' +
            '• press **Video chat** if you prefer to sign in **BSL** or talk face to face.\n\n' +
            'This channel is private. The person you reported **cannot** see it.\n' +
            'When the case is finished, this channel is closed and a copy is kept for 12 months.',
        ),
    ],
    components: ticketButtons(caseNumber, false),
    allowedMentions: { users: [report.reporterId, handlerId] },
  });

  // Copy the report details into the channel for the Volunteer.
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

  await updateLogMessage(ctx, updated);
  return channel;
}

/** "Video chat": create a private voice/video channel for the case. */
export async function openVideo(
  ctx: BotContext,
  guild: Guild,
  caseNumber: number,
): Promise<string> {
  const report = await getReportCase(caseNumber);
  if (report.status !== 'taken') throw new ValidationError('This case is not open.');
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
    { $set: { status: outcome, closedAt: new Date(), handlerId: report.handlerId ?? closedBy } },
    { returnDocument: 'after' },
  ).lean();
  if (updated === null) throw new ValidationError(`${caseName(caseNumber)} is already closed.`);

  await updateLogMessage(ctx, { ...updated, handlerId: closedBy }, files);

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
