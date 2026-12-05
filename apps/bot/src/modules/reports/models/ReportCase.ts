/**
 * A member report ("Report Case #1").
 *
 * The report channel conversation is copied into `transcript` while the case is open,
 * so safeguarding staff can read it in the SDK website staff portal (approved 5 Dec 2026).
 * After `deleteAt`, the bot deletes the log message (with the transcript file)
 * and this record, including the copied conversation.
 */
import { model, Schema } from 'mongoose';

export const REPORT_STATUSES = ['open', 'taken', 'resolved', 'closed'] as const;
export type ReportCaseStatus = (typeof REPORT_STATUSES)[number];

export const REPORT_KINDS = ['user', 'message', 'general'] as const;
export type ReportKind = (typeof REPORT_KINDS)[number];

/** One message from the report channel (copied live for the website). */
export interface TranscriptLine {
  authorId: string;
  authorName: string;
  staff: boolean;
  text: string;
  attachments: string[];
  at: Date;
}

export interface ReportCaseDoc {
  caseNumber: number;
  kind: ReportKind;
  /** General reports: what it is about (optional, short). */
  subject: string | null;
  /** The reporter's first message (the form text). */
  details: string | null;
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
  claimedAt: Date | null;
  closedAt: Date | null;
  closeReason: string | null;
  transcript: TranscriptLine[];
  deleteAt: Date;
}

const discordId = { type: String, match: /^\d{17,20}$/ };

const schema = new Schema<ReportCaseDoc>(
  {
    caseNumber: { type: Number, required: true, unique: true, min: 1 },
    kind: { type: String, enum: REPORT_KINDS, default: 'user' },
    subject: { type: String, maxlength: 200, default: null },
    details: { type: String, maxlength: 1000, default: null },
    reporterId: { ...discordId, required: true },
    reportedId: { ...discordId, default: null },
    logChannelId: { ...discordId, required: true },
    logMessageId: { ...discordId, required: true },
    status: { type: String, enum: REPORT_STATUSES, default: 'open' },
    handlerId: { ...discordId, default: null },
    ticketChannelId: { ...discordId, default: null, index: true },
    videoChannelId: { ...discordId, default: null },
    createdAt: { type: Date, required: true, default: () => new Date() },
    claimedAt: { type: Date, default: null },
    closedAt: { type: Date, default: null },
    closeReason: { type: String, maxlength: 500, default: null },
    transcript: {
      type: [
        {
          _id: false,
          authorId: { type: String, required: true },
          authorName: { type: String, required: true, maxlength: 100 },
          staff: { type: Boolean, default: false },
          text: { type: String, maxlength: 4000, default: '' },
          attachments: { type: [String], default: [] },
          at: { type: Date, required: true },
        },
      ],
      default: [],
    },
    deleteAt: { type: Date, required: true, index: true },
  },
  { versionKey: false },
);

export const ReportCase = model<ReportCaseDoc>('ReportCase', schema);
