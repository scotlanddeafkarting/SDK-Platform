'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { audit } from '@/lib/audit';
import { requirePermission } from '@/lib/auth/session';
import { connectDb } from '@/lib/db';
import { DOC_CATEGORIES, DocFile, MAX_DOC_BYTES, SdkDocument, VISIBILITY, isPdf } from '@/lib/documents';

const PERM = 'documents.manage' as const;
const bool = z.preprocess((v) => v === 'on' || v === 'true', z.boolean());
const url = z.string().trim().max(300).optional().transform((v) => v || null).refine((v) => v === null || /^https:\/\//.test(v), 'Video link must start with https://');

async function readPdf(formData: FormData): Promise<Buffer> {
  const f = formData.get('file');
  if (!(f instanceof File) || f.size === 0) throw new Error('Choose a PDF file.');
  if (f.size > MAX_DOC_BYTES) throw new Error('The file is larger than 2 MB.');
  const buf = Buffer.from(await f.arrayBuffer());
  if (!isPdf(buf)) throw new Error('Only PDF files can be uploaded.');
  return buf;
}

export async function createDocument(formData: FormData): Promise<void> {
  const actor = await requirePermission(PERM);
  const d = z.object({
    title: z.string().trim().min(2).max(150), category: z.enum(DOC_CATEGORIES), visibility: z.enum(VISIBILITY),
    requiresAcceptance: bool, bslVideoUrl: url, note: z.string().trim().max(200).optional(),
  }).parse(Object.fromEntries([...formData.entries()].filter(([k]) => k !== 'file')));
  const buf = await readPdf(formData);
  await connectDb();
  const file = await DocFile.create({ data: buf, size: buf.length });
  const { note, ...rest } = d;
  const doc = await SdkDocument.create({ ...rest, versions: [{ v: 1, note: note || 'First version', fileId: String(file._id), size: buf.length, uploadedBy: actor.displayName || actor.username, at: new Date() }] });
  await audit({ actorAccountId: actor.accountId, actorDiscordId: actor.discordId, action: 'document.created', targetId: String(doc._id), after: { title: d.title, visibility: d.visibility } });
  revalidatePath('/staff/documents');
  redirect(`/staff/documents?id=${String(doc._id)}`);
}

/** New version. If members must accept it, everyone is asked again (acceptance is per version). */
export async function uploadVersion(formData: FormData): Promise<void> {
  const actor = await requirePermission(PERM);
  const { id, note } = z.object({ id: z.string().refine(isValidObjectId), note: z.string().trim().min(2).max(200) }).parse({ id: formData.get('id'), note: formData.get('note') });
  const buf = await readPdf(formData);
  await connectDb();
  const doc = await SdkDocument.findById(id);
  if (!doc) return;
  const file = await DocFile.create({ data: buf, size: buf.length });
  const v = (doc.versions[doc.versions.length - 1]?.v ?? 0) + 1;
  doc.versions.push({ v, note, fileId: String(file._id), size: buf.length, uploadedBy: actor.displayName || actor.username, at: new Date() });
  doc.status = 'draft'; // a new version must be approved again
  await doc.save();
  await audit({ actorAccountId: actor.accountId, actorDiscordId: actor.discordId, action: 'document.version_uploaded', targetId: id, after: { v, note } });
  revalidatePath('/staff/documents');
}

export async function saveDocumentSettings(formData: FormData): Promise<void> {
  const actor = await requirePermission(PERM);
  const d = z.object({
    id: z.string().refine(isValidObjectId), title: z.string().trim().min(2).max(150), category: z.enum(DOC_CATEGORIES),
    visibility: z.enum(VISIBILITY), requiresAcceptance: bool, bslVideoUrl: url, status: z.enum(['draft', 'approved']),
  }).parse(Object.fromEntries(formData));
  await connectDb();
  const before = await SdkDocument.findById(d.id).lean();
  if (!before) return;
  const { id, ...set } = d;
  await SdkDocument.updateOne({ _id: id }, { $set: set });
  await audit({ actorAccountId: actor.accountId, actorDiscordId: actor.discordId, action: 'document.settings_changed', targetId: id, before: { status: before.status, visibility: before.visibility, requiresAcceptance: before.requiresAcceptance }, after: { status: set.status, visibility: set.visibility, requiresAcceptance: set.requiresAcceptance } });
  revalidatePath('/staff/documents');
}
