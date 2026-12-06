'use server';
import { revalidatePath } from 'next/cache';
import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { audit } from '@/lib/audit';
import { requirePermission } from '@/lib/auth/session';
import { connectDb } from '@/lib/db';
import { Enquiry, EnquiryNote } from '@/lib/enquiries';
import { deleteContactAlert } from '@/lib/contact-alerts';

export async function setEnquiryStatus(formData: FormData): Promise<void> {
  const actor = await requirePermission('members.read');
  const { id, status } = z.object({ id: z.string().refine(isValidObjectId), status: z.enum(['new', 'replied', 'closed']) }).parse(Object.fromEntries(formData));
  await connectDb();
  const doc = await Enquiry.findById(id);
  if (!doc) return;
  // Safeguarding messages: only staff with safeguarding.read may change them.
  if (doc.topic === 'safeguarding' && !actor.permissions.includes('safeguarding.read')) throw new Error('Not allowed');
  const before = doc.status;
  doc.status = status;
  await doc.save();
  await audit({ actorAccountId: actor.accountId, actorDiscordId: actor.discordId, action: 'enquiry.status_changed', targetId: id, before, after: status });
  revalidatePath('/staff/enquiries');
}

/** Permanently delete a contact message. Audited (topic only, never the message text). */
export async function deleteEnquiry(formData: FormData): Promise<void> {
  const actor = await requirePermission('members.update');
  const { id } = z.object({ id: z.string().refine(isValidObjectId) }).parse(Object.fromEntries(formData));
  await connectDb();
  const doc = await Enquiry.findById(id);
  if (!doc) return;
  // Safeguarding messages may only be deleted by staff who manage safeguarding.
  if (doc.topic === 'safeguarding' && !actor.permissions.includes('safeguarding.manage')) throw new Error('Not allowed');
  await doc.deleteOne();
  await deleteContactAlert(doc.alertWebhookKey, doc.alertMessageId);
  await EnquiryNote.deleteMany({ enquiryId: id });
  await audit({ actorAccountId: actor.accountId, actorDiscordId: actor.discordId, action: 'enquiry.deleted', targetId: id, before: doc.topic, after: null });
  revalidatePath('/staff/enquiries');
}

/** Delete several enquiries at once (checkbox selection). Same rules as single delete. */
export async function deleteEnquiries(formData: FormData): Promise<void> {
  const actor = await requirePermission('members.update');
  const ids = z.array(z.string().refine(isValidObjectId)).min(1).max(200).parse(formData.getAll('id'));
  await connectDb();
  const docs = await Enquiry.find({ _id: { $in: ids } });
  const canSg = actor.permissions.includes('safeguarding.manage');
  const deleted: string[] = [];
  for (const doc of docs) {
    if (doc.topic === 'safeguarding' && !canSg) continue;
    await doc.deleteOne();
    await deleteContactAlert(doc.alertWebhookKey, doc.alertMessageId);
    deleted.push(String(doc._id));
  }
  await EnquiryNote.deleteMany({ enquiryId: { $in: deleted } });
  await audit({ actorAccountId: actor.accountId, actorDiscordId: actor.discordId, action: 'enquiry.bulk_deleted', after: deleted.length });
  revalidatePath('/staff/enquiries');
}

/** Private staff note on an enquiry. */
export async function addEnquiryNote(formData: FormData): Promise<void> {
  const actor = await requirePermission('members.read');
  const { id, text } = z.object({ id: z.string().refine(isValidObjectId), text: z.string().trim().min(1).max(2000) }).parse(Object.fromEntries(formData));
  await connectDb();
  const doc = await Enquiry.findById(id);
  if (!doc) return;
  if (doc.topic === 'safeguarding' && !actor.permissions.includes('safeguarding.read')) throw new Error('Not allowed');
  await EnquiryNote.create({ enquiryId: id, authorAccountId: actor.accountId, authorName: actor.displayName || actor.username, text });
  await audit({ actorAccountId: actor.accountId, actorDiscordId: actor.discordId, action: 'enquiry.note_added', targetId: id });
  revalidatePath('/staff/enquiries');
}
