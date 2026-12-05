'use server';
import { revalidatePath } from 'next/cache';
import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { audit } from '@/lib/audit';
import { requirePermission } from '@/lib/auth/session';
import { connectDb } from '@/lib/db';
import { Enquiry } from '@/lib/enquiries';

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
