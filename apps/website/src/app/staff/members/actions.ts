'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { audit } from '@/lib/audit';
import { requirePermission } from '@/lib/auth/session';
import { connectDb } from '@/lib/db';
import { Account } from '@/lib/models';
import { processPhoto } from '@/lib/profile-photo';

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
  await audit({
    actorAccountId: actor.accountId,
    actorDiscordId: actor.discordId,
    action: 'member.photo_set_by_staff',
    targetId: discordId,
    before: null,
    after: 'custom photo',
  });
  revalidatePath('/staff/members');
  redirect('/staff/members?photo=saved');
}

/** Go back to the Discord picture. */
export async function staffRemovePhoto(form: FormData): Promise<void> {
  const actor = await requirePermission('members.update');
  const discordId = idInput.parse(form.get('discordId'));
  await connectDb();
  await Account.updateOne({ discordId }, { $unset: { profilePhoto: 1 } });
  await audit({
    actorAccountId: actor.accountId,
    actorDiscordId: actor.discordId,
    action: 'member.photo_removed_by_staff',
    targetId: discordId,
    before: 'custom photo',
    after: 'Discord picture',
  });
  revalidatePath('/staff/members');
  redirect('/staff/members?photo=removed');
}
