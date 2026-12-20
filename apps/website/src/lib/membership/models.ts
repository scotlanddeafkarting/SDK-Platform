import 'server-only';
import mongoose, { Schema, type Model, type Types } from 'mongoose';
import { Counter } from '../models';
import type { Sealed } from './crypto';
import type { Contacts, Details, GuardianConsent } from './form';
import type { Category, RuleKey } from './rules';

/**
 * Membership applications. Medical answers are NOT stored here: they are encrypted in
 * MembershipMedical. Signature images are in MembershipSignature (kept out of list queries).
 */
export const APP_STAGES = ['draft', 'submitted', 'info', 'approved', 'paid_claimed', 'active', 'declined', 'withdrawn'] as const;
export type AppStage = (typeof APP_STAGES)[number];

export interface HistoryItem {
  at: Date;
  text: string;
  by: string;
}
export interface ApplicationDoc {
  _id: Types.ObjectId;
  applicationNo: string | null;
  accountId: string;
  discordId: string;
  /** 'renewal' = an existing member renewing (prefilled from their last membership). */
  kind: 'new' | 'renewal';
  category: Category;
  stage: AppStage;
  details: Details;
  contacts: Contacts;
  access: { communication: string[]; support: string[]; otherAdjustments: string };
  declaration: { readAt: Partial<Record<RuleKey, Date>>; agreed: boolean; signName: string; signedAt: Date | null };
  guardian: Omit<GuardianConsent, 'confirmed'> & { confirmed: boolean; signedAt: Date | null; signatureId: string | null };
  submittedAt: Date | null;
  infoRequest: { items: string[]; message: string; at: Date; by: string } | null;
  safeguarding: { method: string; date: string; note: string; by: string; at: Date } | null;
  decision: { by: string; at: Date; reason: string; message: string } | null;
  approvedAt: Date | null;
  approvedBy: string | null;
  paymentClaimedAt: Date | null;
  payment: { amountPence: number; receivedOn: Date; reference: string; txId: string; receiptNo: string | null; by: string; expiresAt: Date } | null;
  history: HistoryItem[];
  createdAt: Date;
  updatedAt: Date;
}

const loose = { type: Schema.Types.Mixed, default: () => ({}) };
const schema = new Schema<ApplicationDoc>(
  {
    applicationNo: { type: String, default: null },
    accountId: { type: String, required: true, index: true },
    discordId: { type: String, required: true },
    kind: { type: String, enum: ['new', 'renewal'], default: 'new' },
    category: { type: String, enum: ['adult', 'junior'], required: true },
    stage: { type: String, enum: APP_STAGES, default: 'draft', index: true },
    details: loose,
    contacts: loose,
    access: loose,
    declaration: loose,
    guardian: loose,
    submittedAt: { type: Date, default: null },
    infoRequest: { type: Schema.Types.Mixed, default: null },
    safeguarding: { type: Schema.Types.Mixed, default: null },
    decision: { type: Schema.Types.Mixed, default: null },
    approvedAt: { type: Date, default: null },
    approvedBy: { type: String, default: null },
    paymentClaimedAt: { type: Date, default: null },
    payment: { type: Schema.Types.Mixed, default: null },
    history: { type: [{ _id: false, at: Date, text: String, by: String }], default: [] },
  },
  { timestamps: true, collection: 'membership_applications', minimize: false },
);
schema.index({ applicationNo: 1 }, { unique: true, partialFilterExpression: { applicationNo: { $type: 'string' } } });

export interface MedicalDoc {
  _id: Types.ObjectId;
  applicationId: string;
  accountId: string;
  sealed: Sealed;
  safetyPlan: string;
  reviewedAt: Date | null;
  reviewedBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}
const medicalSchema = new Schema<MedicalDoc>(
  {
    applicationId: { type: String, required: true, unique: true },
    accountId: { type: String, required: true, index: true },
    sealed: { type: Schema.Types.Mixed, required: true },
    safetyPlan: { type: String, default: '', maxlength: 1000 },
    reviewedAt: { type: Date, default: null },
    reviewedBy: { type: String, default: null },
  },
  { timestamps: true, collection: 'membership_medical' },
);

export interface SignatureDoc {
  _id: Types.ObjectId;
  applicationId: string;
  kind: 'screen' | 'upload';
  contentType: 'image/png' | 'image/webp' | 'application/pdf';
  size: number;
  data: Buffer;
  createdAt: Date;
}
const signatureSchema = new Schema<SignatureDoc>(
  {
    applicationId: { type: String, required: true, index: true },
    kind: { type: String, enum: ['screen', 'upload'], required: true },
    contentType: { type: String, enum: ['image/png', 'image/webp', 'application/pdf'], required: true },
    size: { type: Number, required: true, max: 2 * 1024 * 1024 },
    data: { type: Buffer, required: true, select: false },
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: 'membership_signatures' },
);

function model<T>(name: string, s: Schema<T>): Model<T> {
  return (mongoose.models[name] as Model<T> | undefined) ?? mongoose.model<T>(name, s);
}
export const MembershipApplication = model<ApplicationDoc>('MembershipApplication', schema);
export const MembershipMedical = model<MedicalDoc>('MembershipMedical', medicalSchema);
export const MembershipSignature = model<SignatureDoc>('MembershipSignature', signatureSchema);

/** SDK-APP-YYYY-NNNN, atomic. */
export async function nextApplicationNo(now = new Date()): Promise<string> {
  const y = now.getUTCFullYear();
  const doc = await Counter.findOneAndUpdate({ _id: `APP-${y}` }, { $inc: { seq: 1 } }, { upsert: true, returnDocument: 'after' }).lean();
  return `SDK-APP-${y}-${String(doc?.seq ?? 1).padStart(4, '0')}`;
}
