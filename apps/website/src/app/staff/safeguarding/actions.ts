'use server';
import { revalidatePath } from 'next/cache';
import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { audit } from '@/lib/audit';
import { requirePermission } from '@/lib/auth/session';
import { connectDb } from '@/lib/db';
import { REPORT_STATUSES, SafeguardingReport } from '@/lib/safeguarding';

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
