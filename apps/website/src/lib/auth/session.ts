import 'server-only';
import { createHash } from 'node:crypto';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { connectDb } from '../db';
import { env } from '../env';
import { Account, Session, type AccountDoc } from '../models';
import type { Permission } from '../rbac';
import { permissionsForRoles } from '../roles';
import { avatarUrl, randomToken } from './discord';

export const SESSION_COOKIE = 'sdk_session';
export const VIEW_COOKIE = 'sdk_view';
/** Stay signed in for 30 days on this device (Sign out ends it straight away). */
const SESSION_HOURS = 24 * 30;

const hash = (token: string) =>
  createHash('sha256').update(`${token}.${env().SESSION_SECRET}`).digest('hex');

export function sessionCookieOptions(maxAgeSeconds: number) {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: env().APP_URL.startsWith('https://'),
    path: '/',
    maxAge: maxAgeSeconds,
  };
}

/** Creates a session and returns the raw token for the cookie (only its hash is stored). */
export async function createSession(accountId: AccountDoc['_id'], userAgent: string | null): Promise<{ token: string; maxAge: number }> {
  await connectDb();
  const token = randomToken(32);
  const maxAge = SESSION_HOURS * 3600;
  await Session.create({
    tokenHash: hash(token),
    accountId,
    expiresAt: new Date(Date.now() + maxAge * 1000),
    userAgent: userAgent?.slice(0, 200) ?? undefined,
  });
  return { token, maxAge };
}

export async function destroySession(token: string | undefined): Promise<void> {
  if (!token) return;
  await connectDb();
  await Session.deleteOne({ tokenHash: hash(token) });
}

export interface CurrentUser {
  accountId: string;
  sdkMemberId: string;
  discordId: string;
  username: string;
  displayName: string;
  avatar: string;
  profilePhoto?: string;
  inGuild: boolean;
  membershipStatus: AccountDoc['membershipStatus'];
  roles: string[];
  permissions: Permission[];
  isStaff: boolean;
}

/** The signed-in person for this request, or null. Cached per request. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || token.length > 100) return null;
  await connectDb();
  const session = await Session.findOne({ tokenHash: hash(token), expiresAt: { $gt: new Date() } }).lean();
  if (!session) return null;
  const account = await Account.findById(session.accountId).lean();
  if (!account || account.accountStatus !== 'active') return null;
  const perms = await permissionsForRoles(account.roles);
  return {
    accountId: account.sdkAccountId,
    sdkMemberId: account.sdkMemberId,
    discordId: account.discordId,
    username: account.discordUsername,
    displayName: account.discordDisplayName ?? account.discordUsername,
    avatar: avatarUrl(account.discordId, account.discordAvatar ?? null),
    profilePhoto: account.profilePhoto ?? undefined,
    inGuild: account.inGuild,
    membershipStatus: account.membershipStatus,
    roles: account.roles,
    permissions: [...perms],
    isStaff: perms.has('staff.access'),
  };
});

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect('/signin');
  return user;
}

export function can(user: CurrentUser | null, permission: Permission): boolean {
  return user?.permissions.includes(permission) ?? false;
}

/** Server-side gate. Use in every staff page, server action and API route. */
export async function requirePermission(permission: Permission): Promise<CurrentUser> {
  const user = await requireUser();
  if (!can(user, permission)) redirect('/portal?denied=1');
  return user;
}
