/**
 * Website → Guardian jobs for report cases (same idea as Cortana's bot_jobs).
 * The SDK website (Staff → Discord Reports) writes a job to the `bot_jobs` collection;
 * Guardian picks it up within a few seconds and acts in Discord.
 *
 * Jobs: report.reply {caseNumber, text} · report.claim {caseNumber} · report.close {caseNumber, outcome, reason}
 *       report.delete {caseNumber} — closed cases only: removes the #moderator-logs message and the record.
 * Every job carries actorDiscordId + actorName. Guardian re-checks the actor can handle reports.
 */
import { EmbedBuilder } from 'discord.js';
import mongoose from 'mongoose';
import { COLOURS } from '../../config/constants.js';
import type { BotContext } from '../../core/types/BotContext.js';
import { ReportCase } from './models/ReportCase.js';
import { caseName } from './reportForm.js';
import {
  canHandleReports,
  claimReport,
  closeReport,
  getReportCase,
  refreshTicketButtons,
} from './reportService.js';

const POLL_MS = 3000;
const JOB_TYPES = ['report.reply', 'report.claim', 'report.close', 'report.delete'] as const;
type JobType = (typeof JOB_TYPES)[number];

interface BotJob {
  _id: mongoose.Types.ObjectId;
  type: JobType;
  status: 'pending' | 'running' | 'done' | 'failed';
  caseNumber: number;
  actorDiscordId: string;
  actorName: string;
  text?: string;
  outcome?: 'resolved' | 'closed';
  reason?: string;
  createdAt: Date;
}

function jobs(): mongoose.mongo.Collection<BotJob> | null {
  const db = mongoose.connection.db;
  return db ? db.collection<BotJob>('bot_jobs') : null;
}

async function runJob(ctx: BotContext, job: BotJob): Promise<void> {
  const guild = await ctx.client.guilds.fetch(ctx.guild.guildId);
  const member = await guild.members.fetch(job.actorDiscordId).catch(() => null);
  if (member === null || !canHandleReports(ctx, member)) {
    throw new Error('Not allowed: only the Safeguarding Officer or a Trustee can handle reports.');
  }

  if (job.type === 'report.claim') {
    const channel = await claimReport(ctx, guild, job.caseNumber, job.actorDiscordId);
    await refreshTicketButtons(channel, await getReportCase(job.caseNumber));
    return;
  }

  if (job.type === 'report.close') {
    await closeReport(
      ctx,
      guild,
      job.caseNumber,
      job.actorDiscordId,
      job.outcome === 'resolved' ? 'resolved' : 'closed',
      job.reason?.slice(0, 500) ?? null,
    );
    return;
  }

  if (job.type === 'report.delete') {
    const doc = await getReportCase(job.caseNumber);
    if (doc.status !== 'resolved' && doc.status !== 'closed') {
      throw new Error(`${caseName(job.caseNumber)} must be closed before it can be deleted.`);
    }
    const logChannel = await ctx.client.channels.fetch(doc.logChannelId).catch(() => null);
    if (logChannel?.isTextBased() === true) {
      await logChannel.messages.delete(doc.logMessageId).catch(() => undefined);
    }
    await ReportCase.deleteOne({ caseNumber: job.caseNumber });
    return;
  }

  // report.reply
  const report = await getReportCase(job.caseNumber);
  if (
    report.ticketChannelId === null ||
    report.status === 'resolved' ||
    report.status === 'closed'
  ) {
    throw new Error(`${caseName(job.caseNumber)} is not open.`);
  }
  const channel = await guild.channels.fetch(report.ticketChannelId).catch(() => null);
  if (channel?.isTextBased() !== true) throw new Error('The report channel no longer exists.');
  const text = (job.text ?? '').trim().slice(0, 4000);
  if (text === '') throw new Error('Empty reply.');
  await channel.send({
    embeds: [
      new EmbedBuilder()
        .setColor(COLOURS.brand)
        .setAuthor({ name: `${job.actorName} (SDK staff, via website)` })
        .setDescription(text),
    ],
    allowedMentions: { parse: [] },
  });
}

async function poll(ctx: BotContext): Promise<void> {
  const col = jobs();
  if (!col) return;
  // Claim one job at a time so two Guardian instances could never run the same job.
  for (let i = 0; i < 10; i++) {
    const job = await col.findOneAndUpdate(
      { status: 'pending', type: { $in: [...JOB_TYPES] } },
      { $set: { status: 'running', startedAt: new Date() } },
      { sort: { createdAt: 1 }, returnDocument: 'after' },
    );
    if (job === null) return;
    try {
      await runJob(ctx, job);
      await col.updateOne({ _id: job._id }, { $set: { status: 'done', doneAt: new Date() } });
      ctx.logger.info({ type: job.type, caseNumber: job.caseNumber }, 'Website job done');
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await col.updateOne(
        { _id: job._id },
        { $set: { status: 'failed', error: message.slice(0, 300), doneAt: new Date() } },
      );
      ctx.logger.warn(
        { type: job.type, caseNumber: job.caseNumber, err: message },
        'Website job failed',
      );
    }
  }
}

export function startReportJobs(ctx: BotContext): void {
  let busy = false;
  const tick = (): void => {
    if (busy) return;
    busy = true;
    poll(ctx)
      .catch((error: unknown) => {
        ctx.logger.warn({ err: error }, 'Website job poll failed');
      })
      .finally(() => {
        busy = false;
      });
  };
  // Jobs that were running when Guardian stopped are tried again.
  void jobs()
    ?.updateMany({ status: 'running' }, { $set: { status: 'pending' } })
    .catch(() => undefined);
  setInterval(tick, POLL_MS).unref();
}
