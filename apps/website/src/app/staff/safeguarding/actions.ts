'use server';
import { revalidatePath } from 'next/cache';
import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { audit } from '@/lib/audit';
import { requirePermission } from '@/lib/auth/session';
import { connectDb } from '@/lib/db';
import { REPORT_STATUSES, SafeguardingNote, SafeguardingReport } from '@/lib/safeguarding';

/** Change a report's status. Needs safeguarding.manage. Audited (status only, never content). */
export async function setReportStatus(formData: FormData): Promise<void> {
  const actor = await requirePermission('safeguarding.manage');
  const { id, status } = z.object({ id: z.string().refine(isValidObjectId), status: z.enum(REPORT_STATUSES) }).parse(Object.fromEntries(formData));
  await connectDb();
  const doc = await SafeguardingReport.findById(id);
  if (!doc) return;
  const before = doc.status;
  if (before === status) return;
  doc.status = status;
  await doc.save();
  await audit({ actorAccountId: actor.accountId, actorDiscordId: actor.discordId, action: 'safeguarding.status_changed', targetId: id, before, after: status, reason: doc.reference });
  revalidatePath('/staff/safeguarding');
}

/** Private case note. Needs safeguarding.manage. Audited (no content). */
export async function addReportNote(formData: FormData): Promise<void> {
  const actor = await requirePermission('safeguarding.manage');
  const { id, text } = z.object({ id: z.string().refine(isValidObjectId), text: z.string().trim().min(1).max(4000) }).parse(Object.fromEntries(formData));
  await connectDb();
  const doc = await SafeguardingReport.findById(id);
  if (!doc) return;
  await SafeguardingNote.create({ reportId: id, authorAccountId: actor.accountId, authorName: actor.displayName || actor.username, text });
  await audit({ actorAccountId: actor.accountId, actorDiscordId: actor.discordId, action: 'safeguarding.note_added', targetId: id, reason: doc.reference });
  revalidatePath('/staff/safeguarding');
}
