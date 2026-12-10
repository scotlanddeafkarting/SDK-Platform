'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { audit } from '@/lib/audit';
import { requirePermission } from '@/lib/auth/session';
import { COC_STATUSES, COI_STATUSES, PVG_STATUSES, TRAINING_STATUSES, TrusteeRecord } from '@/lib/board';
import { connectDb } from '@/lib/db';
import { ManagementProfile } from '@/lib/management';
import { Account } from '@/lib/models';

const PERM = 'staff.manage' as const;
const date = z.string().trim().optional().transform((v) => (v ? new Date(`${v}T12:00:00Z`) : null)).refine((d) => d === null || !Number.isNaN(d.getTime()), 'Invalid date');
const done = () => { revalidatePath('/staff/leadership'); };

/** Update checks for any position. Only status and dates — never certificate details. */
export async function saveStaffChecks(formData: FormData): Promise<void> {
  const actor = await requirePermission(PERM);
  const d = z.object({
    profileId: z.string().refine(isValidObjectId),
    pvgRequired: z.string().optional().transform((v) => v === 'on'),
    pvgStatus: z.enum(PVG_STATUSES), pvgRenewalDue: date,
    cocStatus: z.enum(COC_STATUSES), cocDate: date,
    trainingStatus: z.enum(TRAINING_STATUSES), trainingDate: date, trainingRenewalDue: date,
    coiStatus: z.enum(COI_STATUSES).optional(), coiDate: date,
  }).parse(Object.fromEntries(formData));
  await connectDb();
  const profile = await ManagementProfile.findById(d.profileId).lean();
  if (!profile) throw new Error('Position not found');
  const { profileId, coiStatus, ...set } = d;
  const update = profile.group === 'trustee' && coiStatus ? { ...set, coiStatus } : { ...set, coiDate: undefined };
  const before = await TrusteeRecord.findOne({ profileId }).lean();
  await TrusteeRecord.updateOne({ profileId }, { $set: Object.fromEntries(Object.entries(update).filter(([, v]) => v !== undefined)) }, { upsert: true });
  await audit({ actorAccountId: actor.accountId, actorDiscordId: actor.discordId, action: 'leadership.checks_updated', targetId: profileId, reason: `${profile.position}: ${profile.name}`,
    before: before ? { pvg: before.pvgStatus, coc: before.cocStatus, training: before.trainingStatus } : null, after: { pvg: set.pvgStatus, coc: set.cocStatus, training: set.trainingStatus } });
  done();
}

/** Appoint an SDK account to a position. The public profile is hidden until staff publish it (name consent). */
export async function appointToPosition(formData: FormData): Promise<void> {
  const actor = await requirePermission(PERM);
  const d = z.object({ profileId: z.string().refine(isValidObjectId), accountId: z.string().uuid(), appointedAt: date }).parse(Object.fromEntries(formData));
  await connectDb();
  const [profile, account] = await Promise.all([ManagementProfile.findById(d.profileId), Account.findOne({ sdkAccountId: d.accountId }, { sdkAccountId: 1, discordDisplayName: 1, discordUsername: 1 }).lean()]);
  if (!profile || !account) throw new Error('Position or account not found');
  const name = (account.discordDisplayName ?? account.discordUsername).slice(0, 80);
  const before = profile.name;
  profile.name = name;
  profile.published = false;
  await profile.save();
  await TrusteeRecord.updateOne({ profileId: d.profileId }, { $set: { accountId: account.sdkAccountId, appointedAt: d.appointedAt ?? new Date() } }, { upsert: true });
  await audit({ actorAccountId: actor.accountId, actorDiscordId: actor.discordId, action: 'leadership.appointed', targetId: d.profileId,
    reason: profile.group === 'trustee' ? `${profile.position} (trustee) — record the Board decision at the next meeting` : profile.position, before: before || null, after: name });
  done();
  redirect('/staff/leadership?tab=team&msg=appointed');
}

/** Step down: position becomes vacant. History stays in the audit log. */
export async function stepDown(formData: FormData): Promise<void> {
  const actor = await requirePermission(PERM);
  const { profileId } = z.object({ profileId: z.string().refine(isValidObjectId) }).parse(Object.fromEntries(formData));
  await connectDb();
  const profile = await ManagementProfile.findById(profileId);
  if (!profile) return;
  const before = profile.name;
  profile.name = '';
  await profile.save();
  await TrusteeRecord.updateOne({ profileId }, { $set: { accountId: null, appointedAt: null, termEndsAt: null } });
  await audit({ actorAccountId: actor.accountId, actorDiscordId: actor.discordId, action: 'leadership.stepped_down', targetId: profileId, reason: profile.position, before, after: 'Vacant' });
  done();
  redirect('/staff/leadership?tab=team&msg=stepped');
}
