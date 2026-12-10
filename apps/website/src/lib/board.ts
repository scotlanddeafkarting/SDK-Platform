import 'server-only';
import mongoose, { Schema, type Model, type Types } from 'mongoose';

/**
 * Board of Trustees records. The trustee list itself comes from Management Profiles (group "trustee"),
 * so names are kept in one place. These records hold only check status and dates —
 * NEVER PVG certificate numbers, copies of certificates or the content of conflict declarations.
 */
export const PVG_STATUSES = ['not_recorded', 'applied', 'done'] as const;
export type PvgStatus = (typeof PVG_STATUSES)[number];
export const TRAINING_STATUSES = ['needed', 'booked', 'done'] as const;
export type TrainingStatus = (typeof TRAINING_STATUSES)[number];
export const COI_STATUSES = ['due', 'declared'] as const;
export type CoiStatus = (typeof COI_STATUSES)[number];

export const PVG_LABEL: Record<PvgStatus, string> = { not_recorded: 'Not recorded', applied: 'Applied', done: 'Done' };
export const TRAINING_LABEL: Record<TrainingStatus, string> = { needed: 'Needed', booked: 'Booked', done: 'Done' };
export const COI_LABEL: Record<CoiStatus, string> = { due: 'Due', declared: 'Declared' };

export const COC_STATUSES = ['not_signed', 'signed'] as const;
export type CocStatus = (typeof COC_STATUSES)[number];

/** One record per position (any group — trustees, officers, racing). Name kept for compatibility. */
export interface TrusteeRecordDoc {
  _id: Types.ObjectId;
  profileId: string; // ManagementProfile _id
  accountId?: string | null; // linked SDK account (sdkAccountId)
  pvgRequired: boolean;
  cocStatus: CocStatus;
  cocDate?: Date | null;
  appointedAt?: Date | null;
  termEndsAt?: Date | null;
  pvgStatus: PvgStatus;
  pvgDate?: Date | null;
  pvgRenewalDue?: Date | null;
  trainingStatus: TrainingStatus;
  trainingLevel?: string | null;
  trainingDate?: Date | null;
  trainingRenewalDue?: Date | null;
  coiStatus: CoiStatus;
  coiDate?: Date | null;
  updatedAt: Date;
}

const recordSchema = new Schema<TrusteeRecordDoc>(
  {
    profileId: { type: String, required: true, unique: true },
    accountId: { type: String, default: null, index: true },
    pvgRequired: { type: Boolean, default: true },
    cocStatus: { type: String, enum: COC_STATUSES, default: 'not_signed' },
    cocDate: { type: Date, default: null },
    appointedAt: { type: Date, default: null },
    termEndsAt: { type: Date, default: null },
    pvgStatus: { type: String, enum: PVG_STATUSES, default: 'not_recorded' },
    pvgDate: { type: Date, default: null },
    pvgRenewalDue: { type: Date, default: null },
    trainingStatus: { type: String, enum: TRAINING_STATUSES, default: 'needed' },
    trainingLevel: { type: String, maxlength: 60, default: null },
    trainingDate: { type: Date, default: null },
    trainingRenewalDue: { type: Date, default: null },
    coiStatus: { type: String, enum: COI_STATUSES, default: 'due' },
    coiDate: { type: Date, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: true }, collection: 'trustee_records' },
);
export const TrusteeRecord: Model<TrusteeRecordDoc> =
  (mongoose.models.TrusteeRecord as Model<TrusteeRecordDoc> | undefined) ?? mongoose.model<TrusteeRecordDoc>('TrusteeRecord', recordSchema);

export const TASK_STATUSES = ['not_started', 'in_progress', 'done'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];
export const TASK_LABEL: Record<TaskStatus, string> = { not_started: 'Not started', in_progress: 'In progress', done: 'Done' };

export interface BoardTaskDoc {
  _id: Types.ObjectId;
  title: string;
  owner?: string | null;
  dueAt?: Date | null;
  status: TaskStatus;
  createdAt: Date;
}
const taskSchema = new Schema<BoardTaskDoc>(
  {
    title: { type: String, required: true, maxlength: 200 },
    owner: { type: String, maxlength: 80, default: null },
    dueAt: { type: Date, default: null },
    status: { type: String, enum: TASK_STATUSES, default: 'not_started' },
  },
  { timestamps: { createdAt: true, updatedAt: true }, collection: 'board_tasks' },
);
export const BoardTask: Model<BoardTaskDoc> =
  (mongoose.models.BoardTask as Model<BoardTaskDoc> | undefined) ?? mongoose.model<BoardTaskDoc>('BoardTask', taskSchema);

/** Traffic-light tone for a check, including "renewal due within 60 days". */
export function checkTone(done: boolean, renewalDue?: Date | null): 'green' | 'amber' | 'red' {
  if (!done) return 'red';
  if (renewalDue && renewalDue.getTime() - Date.now() < 60 * 864e5) return 'amber';
  return 'green';
}
