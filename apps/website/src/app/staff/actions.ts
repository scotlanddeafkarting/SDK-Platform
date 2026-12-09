'use server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { audit } from '@/lib/audit';
import { requirePermission } from '@/lib/auth/session';
import { connectDb } from '@/lib/db';
import { Account, Role } from '@/lib/models';
import { MEMBERSHIP_STATUSES } from '@/lib/rbac';

const roleInput = z.object({
  accountId: z.string().uuid(),
  roleKey: z.string().regex(/^[a-z0-9_]{2,40}$/),
  op: z.enum(['add', 'remove']),
});

/** Assign or remove a role. Server-checked: needs permissions.manage. Audited. */
export async function changeRole(formData: FormData): Promise<void> {
  const actor = await requirePermission('permissions.manage');
  const input = roleInput.parse(Object.fromEntries(formData));
  await connectDb();
  if (!(await Role.exists({ key: input.roleKey }))) throw new Error('Unknown role');
  if (input.op === 'remove' && input.roleKey === 'platform_admin' && input.accountId === actor.accountId) {
    throw new Error('You cannot remove your own Platform Administrator role.');
  }
  const account = await Account.findOne({ sdkAccountId: input.accountId });
  if (!account) throw new Error('Account not found');
  const before = [...account.roles];
  const set = new Set(account.roles);
  if (input.op === 'add') set.add(input.roleKey);
  else set.delete(input.roleKey);
  if (set.size === 0) set.add('guest');
  account.roles = [...set];
  await account.save();
  await audit({
    actorAccountId: actor.accountId,
    actorDiscordId: actor.discordId,
    action: input.op === 'add' ? 'role.assigned' : 'role.removed',
    targetId: account.sdkAccountId,
    before,
    after: account.roles,
  });
  revalidatePath('/staff', 'layout');
}

const statusInput = z.object({ accountId: z.string().uuid(), status: z.enum(MEMBERSHIP_STATUSES) });

/** Change membership status. Server-checked: needs members.approve. Audited. */
export async function changeMembershipStatus(formData: FormData): Promise<void> {
  const actor = await requirePermission('members.approve');
  const input = statusInput.parse(Object.fromEntries(formData));
  await connectDb();
  const account = await Account.findOne({ sdkAccountId: input.accountId });
  if (!account) throw new Error('Account not found');
  const before = account.membershipStatus;
  if (before === input.status) return;
  account.membershipStatus = input.status;
  // Becoming Active = payment confirmed: paid today, expires in 1 year.
  if (input.status === 'active') {
    const paid = new Date();
    const expires = new Date(paid);
    expires.setFullYear(expires.getFullYear() + 1);
    account.membershipPaidAt = paid;
    account.membershipExpiresAt = expires;
  }
  await account.save();
  await audit({
    actorAccountId: actor.accountId,
    actorDiscordId: actor.discordId,
    action: 'membership.status_changed',
    targetId: account.sdkMemberId,
    before,
    after: input.status === 'active' ? `active (expires ${account.membershipExpiresAt?.toISOString().slice(0, 10)})` : input.status,
  });
  revalidatePath('/staff', 'layout');
}
