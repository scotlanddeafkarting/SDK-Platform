import 'server-only';
import mongoose, { Schema, type Model, type Types } from 'mongoose';
import { connectDb } from './db';

/**
 * Discord report cases (SDK Guardian) for Staff → Discord Reports.
 * Reads Guardian's `reportcases`; actions are sent to Guardian as jobs in `bot_jobs`
 * (the only Guardian collection the website writes to). Staff notes live in the website database.
 */
export type ReportStatus = 'open' | 'taken' | 'resolved' | 'closed';
export const STATUS_LABEL: Record<ReportStatus, string> = { open: 'Waiting to be claimed', taken: 'Claimed', resolved: 'Resolved', closed: 'Closed' };
export const KIND_LABEL = { user: 'Member reported', message: 'Message reported', general: 'Issue reported' } as const;

export interface TranscriptLine { authorId: string; authorName: string; staff: boolean; text: string; attachments: string[]; at: Date }
export interface ReportCaseRow {
  caseNumber: number; kind?: keyof typeof KIND_LABEL; subject?: string | null; details?: string | null;
  reporterId: string; reportedId: string | null; status: ReportStatus; handlerId: string | null;
  ticketChannelId: string | null; videoChannelId: string | null; createdAt: Date; claimedAt?: Date | null;
  closedAt: Date | null; closeReason?: string | null; transcript?: TranscriptLine[];
}
export interface JobRow { type: string; status: 'pending' | 'running' | 'done' | 'failed'; error?: string; actorName: string; createdAt: Date }

async function gdb() {
  const m = await connectDb();
  return m.connection.useDb(process.env.GUARDIAN_DB_NAME?.trim() || 'sdk-guardian', { useCache: true });
}

export async function listReportCases(): Promise<ReportCaseRow[]> {
  return (await gdb()).collection('reportcases')
    .find({}, { projection: { transcript: 0 } }).sort({ caseNumber: -1 }).limit(300).toArray() as unknown as Promise<ReportCaseRow[]>;
}

export async function getReportCase(caseNumber: number): Promise<ReportCaseRow | null> {
  return (await gdb()).collection('reportcases').findOne({ caseNumber }) as unknown as Promise<ReportCaseRow | null>;
}

export async function countUnclaimed(): Promise<number> {
  return (await gdb()).collection('reportcases').countDocuments({ status: 'open' });
}

export async function recentJobs(caseNumber: number): Promise<JobRow[]> {
  return (await gdb()).collection('bot_jobs')
    .find({ caseNumber }, { projection: { type: 1, status: 1, error: 1, actorName: 1, createdAt: 1 } })
    .sort({ createdAt: -1 }).limit(10).toArray() as unknown as Promise<JobRow[]>;
}

export type JobInput =
  | { type: 'report.reply'; caseNumber: number; text: string }
  | { type: 'report.claim'; caseNumber: number }
  | { type: 'report.close'; caseNumber: number; outcome: 'resolved' | 'closed'; reason: string | null }
  | { type: 'report.delete'; caseNumber: number };

export async function queueJob(job: JobInput, actor: { discordId: string; name: string }): Promise<void> {
  await (await gdb()).collection('bot_jobs').insertOne({
    ...job, status: 'pending', actorDiscordId: actor.discordId, actorName: actor.name.slice(0, 80), createdAt: new Date(),
  });
}

/** Reset numbering so the next report is Report Case #1. Only allowed when no report cases exist. */
export async function resetReportNumbering(): Promise<{ ok: boolean; remaining: number }> {
  const db = await gdb();
  const remaining = await db.collection('reportcases').countDocuments({});
  if (remaining > 0) return { ok: false, remaining };
  await db.collection<{ _id: string; seq: number }>('counters').updateOne({ _id: 'reportCase' }, { $set: { seq: 0 } }, { upsert: true });
  return { ok: true, remaining: 0 };
}

/* ── Private staff notes (website only, never shown in Discord) ── */
export interface ReportNoteDoc { _id: Types.ObjectId; caseNumber: number; authorAccountId: string; authorName: string; text: string; createdAt: Date }
const noteSchema = new Schema<ReportNoteDoc>(
  {
    caseNumber: { type: Number, required: true, index: true },
    authorAccountId: { type: String, required: true },
    authorName: { type: String, required: true, maxlength: 80 },
    text: { type: String, required: true, maxlength: 2000 },
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: 'report_notes' },
);
export const ReportNote: Model<ReportNoteDoc> =
  (mongoose.models.ReportNote as Model<ReportNoteDoc> | undefined) ?? mongoose.model<ReportNoteDoc>('ReportNote', noteSchema);
