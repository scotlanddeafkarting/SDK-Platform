'use server';
import { queueMemberRole } from '@/lib/membership/discord-role';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { audit } from '@/lib/audit';
import { requirePermission } from '@/lib/auth/session';
import { connectDb } from '@/lib/db';
import { Account, Role } from '@/lib/models';
import { PERMISSIONS, MEMBERSHIP_STATUSES } from '@/lib/rbac';
import { LOCKED_ROLES } from '@/lib/permission-labels';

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
  // Discord role follows the status: SDK Member while active, removed otherwise.
  if ((before === 'active') !== (input.status === 'active'))
    await queueMemberRole({
      discordId: account.discordId,
      active: input.status === 'active',
      category: account.membershipCategory,
      reason: `status changed to ${input.status}`,
      actorName: actor.displayName || actor.username,
    }).catch((e: unknown) => console.error('[membership] could not queue Discord role:', e instanceof Error ? e.message : e));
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

const rolePermsInput = z.object({ roleKey: z.string().max(40), perms: z.array(z.enum(PERMISSIONS)).max(PERMISSIONS.length) });

/** Edit what a role can do. Needs permissions.manage. Built-in roles are locked. Audited with what was added/removed. */
export async function saveRolePermissions(formData: FormData): Promise<void> {
  const actor = await requirePermission('permissions.manage');
  const input = rolePermsInput.parse({ roleKey: formData.get('roleKey'), perms: formData.getAll('perms') });
  if (LOCKED_ROLES.has(input.roleKey)) throw new Error('Built-in roles cannot be edited.');
  if (input.perms.includes('permissions.manage')) throw new Error('Only the Platform Administrator role can give roles and permissions.');
  await connectDb();
  const role = await Role.findOne({ key: input.roleKey });
  if (!role) throw new Error('Unknown role');
  const before = [...role.permissions];
  const after = [...new Set(input.perms)];
  role.permissions = after;
  await role.save();
  await audit({
    actorAccountId: actor.accountId, actorDiscordId: actor.discordId, action: 'role.permissions_changed', targetId: input.roleKey,
    reason: `${role.name}: +${after.filter((p) => !before.includes(p)).join(', ') || 'none'} / -${before.filter((p) => !after.includes(p as never)).join(', ') || 'none'}`,
    before, after,
  });
  revalidatePath('/staff', 'layout');
  redirect(`/staff/roles?tab=roles&role=${encodeURIComponent(input.roleKey)}&msg=saved`);
}
