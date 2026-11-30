/**
 * A member report ("Report Case #1").
 *
 * Data minimisation: Discord IDs only. The report text and transcript live
 * in #moderator-logs (private), not in the database.
 * After `deleteAt`, the bot deletes the log message (with the transcript)
 * and this record.
 */
import { model, Schema } from 'mongoose';

export const REPORT_STATUSES = ['open', 'taken', 'resolved', 'closed'] as const;
export type ReportCaseStatus = (typeof REPORT_STATUSES)[number];

export interface ReportCaseDoc {
  caseNumber: number;
  reporterId: string;
  /** The person reported (null if unknown, e.g. the message was already deleted). */
  reportedId: string | null;
  logChannelId: string;
  logMessageId: string;
  status: ReportCaseStatus;
  handlerId: string | null;
  ticketChannelId: string | null;
  videoChannelId: string | null;
  createdAt: Date;
  closedAt: Date | null;
  deleteAt: Date;
}

const discordId = { type: String, match: /^\d{17,20}$/ };

const schema = new Schema<ReportCaseDoc>(
  {
    caseNumber: { type: Number, required: true, unique: true, min: 1 },
    reporterId: { ...discordId, required: true },
    reportedId: { ...discordId, default: null },
    logChannelId: { ...discordId, required: true },
    logMessageId: { ...discordId, required: true },
    status: { type: String, enum: REPORT_STATUSES, default: 'open' },
    handlerId: { ...discordId, default: null },
    ticketChannelId: { ...discordId, default: null },
    videoChannelId: { ...discordId, default: null },
    createdAt: { type: Date, required: true, default: () => new Date() },
    closedAt: { type: Date, default: null },
    deleteAt: { type: Date, required: true, index: true },
  },
  { versionKey: false },
);

export const ReportCase = model<ReportCaseDoc>('ReportCase', schema);
