'use server';
import { revalidatePath } from 'next/cache';
import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { audit } from '@/lib/audit';
import { requirePermission } from '@/lib/auth/session';
import { connectDb } from '@/lib/db';
import { Enquiry } from '@/lib/enquiries';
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
  await audit({ actorAccountId: actor.accountId, actorDiscordId: actor.discordId, action: 'enquiry.deleted', targetId: id, before: doc.topic, after: null });
  revalidatePath('/staff/enquiries');
}
