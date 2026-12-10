'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { audit } from '@/lib/audit';
import { requirePermission } from '@/lib/auth/session';
import { connectDb } from '@/lib/db';
import { Account } from '@/lib/models';
import { processPhoto } from '@/lib/profile-photo';
import { APPLICATION_NEXT, APPLICATION_STAGES } from '@/lib/membership';

const idInput = z.string().regex(/^\d{15,25}$/);

/** Staff upload a member's SDK profile photo. Needs members.update. Audited (no image data in the log). */
export async function staffUploadPhoto(form: FormData): Promise<void> {
  const actor = await requirePermission('members.update');
  const discordId = idInput.parse(form.get('discordId'));
  const photo = await processPhoto(form.get('photo'));
  if (!photo) redirect('/staff/members?photo=invalid');
  await connectDb();
  const res = await Account.updateOne({ discordId }, { $set: { profilePhoto: photo } }, { runValidators: true });
  if (res.matchedCount === 0) redirect('/staff/members?photo=noaccount');
  await audit({ actorAccountId: actor.accountId, actorDiscordId: actor.discordId, action: 'member.photo_set_by_staff', targetId: discordId, before: null, after: 'custom photo' });
  revalidatePath('/staff/members');
  redirect('/staff/members?photo=saved');
}

/** Go back to the Discord picture. */
export async function staffRemovePhoto(form: FormData): Promise<void> {
  const actor = await requirePermission('members.update');
  const discordId = idInput.parse(form.get('discordId'));
  await connectDb();
  await Account.updateOne({ discordId }, { $unset: { profilePhoto: 1 } });
  await audit({ actorAccountId: actor.accountId, actorDiscordId: actor.discordId, action: 'member.photo_removed_by_staff', targetId: discordId, before: 'custom photo', after: 'Discord picture' });
  revalidatePath('/staff/members');
  redirect('/staff/members?photo=removed');
}

const moveInput = z.object({
  accountId: z.string().uuid(),
  to: z.enum(['under_review', 'awaiting_payment', 'active', 'rejected']),
  reason: z.string().trim().max(500).optional(),
});

/** Move an application one step (or reject). Only the allowed next step is accepted. Needs members.approve. Audited. */
export async function moveApplication(form: FormData): Promise<void> {
  const actor = await requirePermission('members.approve');
  const d = moveInput.parse(Object.fromEntries(form));
  await connectDb();
  const account = await Account.findOne({ sdkAccountId: d.accountId });
  if (!account) throw new Error('Account not found');
  const from = account.membershipStatus;
  const stage = (APPLICATION_STAGES as readonly string[]).includes(from) ? (from as (typeof APPLICATION_STAGES)[number]) : null;
  if (!stage) redirect('/staff/members/applications?msg=moved');
  if (d.to === 'rejected') {
    if (!d.reason || d.reason.length < 3) redirect('/staff/members/applications?msg=reason');
  } else if (APPLICATION_NEXT[stage].to !== d.to) {
    throw new Error('Not an allowed step');
  }
  account.membershipStatus = d.to;
  if (d.to === 'active') {
    const paid = new Date();
    const expires = new Date(paid);
    expires.setFullYear(expires.getFullYear() + 1);
    account.membershipPaidAt = paid;
    account.membershipExpiresAt = expires;
  }
  await account.save();
  await audit({ actorAccountId: actor.accountId, actorDiscordId: actor.discordId, action: 'membership.status_changed', targetId: account.sdkMemberId, before: from,
    after: d.to === 'active' ? `active (expires ${account.membershipExpiresAt?.toISOString().slice(0, 10)})` : d.to, reason: d.reason ?? null });
  revalidatePath('/staff', 'layout');
  redirect(`/staff/members/applications?msg=${d.to}`);
}
