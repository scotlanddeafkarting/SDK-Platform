import 'server-only';
import mongoose, { Schema, type Model, type Types } from 'mongoose';

/**
 * Safeguarding concern reports from the public Safeguarding page.
 * Only staff with safeguarding.read can see them (Designated Safeguarding Lead and Deputy).
 * Retention: no automatic deletion until SDK's safeguarding policy sets a retention period.
 */
export const REPORTER_ROLES = [
  { key: 'member', label: 'SDK member' },
  { key: 'parent', label: 'Parent or guardian' },
  { key: 'volunteer', label: 'SDK volunteer, officer or trustee' },
  { key: 'other', label: 'Someone else' },
] as const;
export type ReporterRole = (typeof REPORTER_ROLES)[number]['key'];

export const REPORT_STATUSES = ['new', 'in_progress', 'closed'] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];
export const REPORT_STATUS_LABEL: Record<ReportStatus, string> = { new: 'New', in_progress: 'In progress', closed: 'Closed' };

export interface SafeguardingReportDoc {
  _id: Types.ObjectId;
  reference: string; // SG-2026-0001
  reporterName?: string;
  reporterEmail?: string;
  reporterRole: ReporterRole;
  involvesUnder18: 'yes' | 'no' | 'unsure';
  concernAbout?: string;
  whatHappened: string;
  whenHappened?: string;
  whereHappened?: string;
  status: ReportStatus;
  alertMessageId?: string;
  alertWebhookKey?: string;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<SafeguardingReportDoc>(
  {
    reference: { type: String, required: true, unique: true },
    reporterName: { type: String, maxlength: 80 },
    reporterEmail: { type: String, maxlength: 120 },
    reporterRole: { type: String, enum: REPORTER_ROLES.map((r) => r.key), required: true },
    involvesUnder18: { type: String, enum: ['yes', 'no', 'unsure'], required: true },
    concernAbout: { type: String, maxlength: 200 },
    whatHappened: { type: String, required: true, maxlength: 4000 },
    whenHappened: { type: String, maxlength: 100 },
    whereHappened: { type: String, maxlength: 150 },
    status: { type: String, enum: REPORT_STATUSES, default: 'new' },
    alertMessageId: { type: String, maxlength: 32 },
    alertWebhookKey: { type: String, maxlength: 40 },
  },
  { timestamps: true, collection: 'safeguarding_reports' },
);

export const SafeguardingReport: Model<SafeguardingReportDoc> =
  (mongoose.models.SafeguardingReport as Model<SafeguardingReportDoc> | undefined) ??
  mongoose.model<SafeguardingReportDoc>('SafeguardingReport', schema);

const Seq =
  (mongoose.models.SafeguardingSeq as Model<{ _id: string; n: number }> | undefined) ??
  mongoose.model<{ _id: string; n: number }>('SafeguardingSeq', new Schema({ _id: String, n: Number }, { collection: 'safeguarding_sequences' }));

/** Next reference number for the current year, e.g. SG-2026-0001. */
export async function nextReference(): Promise<string> {
  const year = new Date().getFullYear();
  const doc = await Seq.findOneAndUpdate({ _id: `sg-${year}` }, { $inc: { n: 1 } }, { upsert: true, new: true });
  return `SG-${year}-${String(doc.n).padStart(4, '0')}`;
}

/* ── Private case notes (actions taken, who was contacted). Safeguarding staff only. ── */
export interface SafeguardingNoteDoc { _id: Types.ObjectId; reportId: string; authorAccountId: string; authorName: string; text: string; createdAt: Date }
const noteSchema = new Schema<SafeguardingNoteDoc>(
  {
    reportId: { type: String, required: true, index: true },
    authorAccountId: { type: String, required: true },
    authorName: { type: String, required: true, maxlength: 80 },
    text: { type: String, required: true, maxlength: 4000 },
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: 'safeguarding_notes' },
);
export const SafeguardingNote: Model<SafeguardingNoteDoc> =
  (mongoose.models.SafeguardingNote as Model<SafeguardingNoteDoc> | undefined) ?? mongoose.model<SafeguardingNoteDoc>('SafeguardingNote', noteSchema);
