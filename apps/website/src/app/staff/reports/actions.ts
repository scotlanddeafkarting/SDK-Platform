'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { audit } from '@/lib/audit';
import { requirePermission } from '@/lib/auth/session';
import { connectDb } from '@/lib/db';
import { ReportNote, getReportCase, queueJob, resetReportNumbering } from '@/lib/discord-reports';

const caseNo = z.coerce.number().int().positive();

async function actor() {
  const user = await requirePermission('safeguarding.manage');
  return { user, who: { discordId: user.discordId, name: user.displayName || user.username } };
}

function back(caseNumber: number) {
  revalidatePath(`/staff/reports/${caseNumber}`);
  revalidatePath('/staff/reports');
}

export async function replyToReport(formData: FormData): Promise<void> {
  const { user, who } = await actor();
  const { caseNumber, text } = z.object({ caseNumber: caseNo, text: z.string().trim().min(1).max(4000) }).parse(Object.fromEntries(formData));
  await queueJob({ type: 'report.reply', caseNumber, text }, who);
  await audit({ actorAccountId: user.accountId, actorDiscordId: user.discordId, action: 'report.reply_sent', targetId: `report-${caseNumber}` });
  back(caseNumber);
}

export async function claimFromWebsite(formData: FormData): Promise<void> {
  const { user, who } = await actor();
  const { caseNumber } = z.object({ caseNumber: caseNo }).parse(Object.fromEntries(formData));
  await queueJob({ type: 'report.claim', caseNumber }, who);
  await audit({ actorAccountId: user.accountId, actorDiscordId: user.discordId, action: 'report.claim_requested', targetId: `report-${caseNumber}` });
  back(caseNumber);
}

export async function closeFromWebsite(formData: FormData): Promise<void> {
  const { user, who } = await actor();
  const { caseNumber, outcome, reason } = z.object({
    caseNumber: caseNo, outcome: z.enum(['resolved', 'closed']), reason: z.string().trim().max(500).optional(),
  }).parse(Object.fromEntries(formData));
  await queueJob({ type: 'report.close', caseNumber, outcome, reason: reason || null }, who);
  await audit({ actorAccountId: user.accountId, actorDiscordId: user.discordId, action: 'report.close_requested', targetId: `report-${caseNumber}`, after: outcome, reason: reason || null });
  back(caseNumber);
}

export async function deleteFromWebsite(formData: FormData): Promise<void> {
  const { user, who } = await actor();
  const { caseNumber } = z.object({ caseNumber: caseNo }).parse(Object.fromEntries(formData));
  const report = await getReportCase(caseNumber);
  if (!report || (report.status !== 'resolved' && report.status !== 'closed')) throw new Error('Only closed reports can be deleted.');
  await queueJob({ type: 'report.delete', caseNumber }, who);
  await connectDb();
  await ReportNote.deleteMany({ caseNumber });
  await audit({ actorAccountId: user.accountId, actorDiscordId: user.discordId, action: 'report.delete_requested', targetId: `report-${caseNumber}` });
  revalidatePath('/staff/reports');
  redirect('/staff/reports');
}

export async function addNote(formData: FormData): Promise<void> {
  const { user, who } = await actor();
  const { caseNumber, text } = z.object({ caseNumber: caseNo, text: z.string().trim().min(1).max(2000) }).parse(Object.fromEntries(formData));
  await connectDb();
  await ReportNote.create({ caseNumber, authorAccountId: user.accountId, authorName: who.name, text });
  await audit({ actorAccountId: user.accountId, actorDiscordId: user.discordId, action: 'report.note_added', targetId: `report-${caseNumber}` });
  back(caseNumber);
}

export async function resetNumbering(): Promise<void> {
  const { user } = await actor();
  const result = await resetReportNumbering();
  await audit({ actorAccountId: user.accountId, actorDiscordId: user.discordId, action: result.ok ? 'report.numbering_reset' : 'report.numbering_reset_refused', after: result });
  revalidatePath('/staff/reports');
  redirect(`/staff/reports?reset=${result.ok ? 'done' : 'blocked'}`);
}

/** Delete several closed reports at once (checkbox selection). */
export async function deleteManyFromWebsite(formData: FormData): Promise<void> {
  const { user, who } = await actor();
  const numbers = z.array(caseNo).min(1).max(200).parse(formData.getAll('caseNumber'));
  const done: number[] = [];
  for (const caseNumber of new Set(numbers)) {
    const report = await getReportCase(caseNumber);
    if (!report || (report.status !== 'resolved' && report.status !== 'closed')) continue;
    await queueJob({ type: 'report.delete', caseNumber }, who);
    done.push(caseNumber);
  }
  await connectDb();
  await ReportNote.deleteMany({ caseNumber: { $in: done } });
  await audit({ actorAccountId: user.accountId, actorDiscordId: user.discordId, action: 'report.bulk_delete_requested', after: done });
  revalidatePath('/staff/reports');
}
