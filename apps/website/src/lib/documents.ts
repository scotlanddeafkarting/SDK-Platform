import 'server-only';
import mongoose, { Schema, type Model, type Types } from 'mongoose';
import type { CurrentUser } from './auth/session';

/**
 * SDK documents (policies, forms, governance papers) with versions and member acceptance.
 * PDF files are stored in their own collection (max 2 MB each, the website's upload limit).
 */
export const DOC_CATEGORIES = ['policies', 'forms', 'governance', 'racing'] as const;
export type DocCategory = (typeof DOC_CATEGORIES)[number];
export const CATEGORY_LABEL: Record<DocCategory, string> = { policies: 'Policies', forms: 'Forms', governance: 'Governance', racing: 'Racing' };
export const VISIBILITY = ['everyone', 'members', 'staff', 'trustees'] as const;
export type Visibility = (typeof VISIBILITY)[number];
export const VISIBILITY_LABEL: Record<Visibility, string> = { everyone: 'Everyone (public)', members: 'Members', staff: 'Staff', trustees: 'Trustees' };
export const MAX_DOC_BYTES = 2 * 1024 * 1024;

export interface DocVersion { v: number; note: string; fileId: string; size: number; uploadedBy: string; at: Date }
export interface SdkDocumentDoc {
  _id: Types.ObjectId;
  title: string;
  category: DocCategory;
  visibility: Visibility;
  requiresAcceptance: boolean;
  bslVideoUrl?: string | null;
  status: 'draft' | 'approved';
  versions: DocVersion[];
  createdAt: Date;
  updatedAt: Date;
}
const docSchema = new Schema<SdkDocumentDoc>(
  {
    title: { type: String, required: true, maxlength: 150 },
    category: { type: String, enum: DOC_CATEGORIES, required: true },
    visibility: { type: String, enum: VISIBILITY, default: 'members' },
    requiresAcceptance: { type: Boolean, default: false },
    bslVideoUrl: { type: String, maxlength: 300, default: null },
    status: { type: String, enum: ['draft', 'approved'], default: 'draft' },
    versions: { type: [{ _id: false, v: Number, note: { type: String, maxlength: 200 }, fileId: String, size: Number, uploadedBy: { type: String, maxlength: 80 }, at: Date }], default: [] },
  },
  { timestamps: true, collection: 'documents' },
);
export const SdkDocument: Model<SdkDocumentDoc> =
  (mongoose.models.SdkDocument as Model<SdkDocumentDoc> | undefined) ?? mongoose.model<SdkDocumentDoc>('SdkDocument', docSchema);

export interface DocFileDoc { _id: Types.ObjectId; data: Buffer; size: number }
const fileSchema = new Schema<DocFileDoc>({ data: { type: Buffer, required: true }, size: Number }, { timestamps: { createdAt: true, updatedAt: false }, collection: 'document_files' });
export const DocFile: Model<DocFileDoc> = (mongoose.models.DocFile as Model<DocFileDoc> | undefined) ?? mongoose.model<DocFileDoc>('DocFile', fileSchema);

export interface AcceptanceDoc { _id: Types.ObjectId; documentId: string; version: number; accountId: string; at: Date }
const acceptSchema = new Schema<AcceptanceDoc>({ documentId: { type: String, required: true }, version: { type: Number, required: true }, accountId: { type: String, required: true }, at: { type: Date, default: () => new Date() } }, { collection: 'policy_acceptances' });
acceptSchema.index({ documentId: 1, version: 1, accountId: 1 }, { unique: true });
export const PolicyAcceptance: Model<AcceptanceDoc> =
  (mongoose.models.PolicyAcceptance as Model<AcceptanceDoc> | undefined) ?? mongoose.model<AcceptanceDoc>('PolicyAcceptance', acceptSchema);

export const latest = (d: Pick<SdkDocumentDoc, 'versions'>): DocVersion | undefined => d.versions[d.versions.length - 1];

/** Who may open a document. Drafts: document managers only. */
export function canSee(d: Pick<SdkDocumentDoc, 'visibility' | 'status'>, user: CurrentUser | null): boolean {
  const manager = !!user?.permissions.includes('documents.manage');
  if (d.status !== 'approved') return manager;
  if (d.visibility === 'everyone') return true;
  if (!user) return false;
  if (d.visibility === 'members') return user.membershipStatus === 'active' || user.isStaff;
  if (d.visibility === 'staff') return user.isStaff;
  return user.permissions.includes('governance.read');
}

/** PDF magic bytes: %PDF- */
export const isPdf = (b: Buffer) => b.length > 5 && b.subarray(0, 5).toString('latin1') === '%PDF-';
