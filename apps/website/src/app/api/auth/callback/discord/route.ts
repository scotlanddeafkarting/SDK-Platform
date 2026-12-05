/**
 * Step 2: Discord sends the person back here.
 * Checks state (CSRF) and PKCE, reads their Discord ID, checks SDK server membership,
 * creates or finds their SDK account, then starts a secure session.
 * Signing in NEVER approves membership — new accounts start as "Guest".
 */
import { randomUUID, timingSafeEqual } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { audit } from '@/lib/audit';
import { OAUTH_COOKIE, exchangeCode, getCurrentUser, getGuildMembership } from '@/lib/auth/discord';
import { SESSION_COOKIE, createSession, sessionCookieOptions } from '@/lib/auth/session';
import { connectDb } from '@/lib/db';
import { adminDiscordIds, env } from '@/lib/env';
import { Account, Counter } from '@/lib/models';
import { ensureDefaultRoles, permissionsForRoles } from '@/lib/roles';

function same(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

async function nextMemberId(): Promise<string> {
  const c = await Counter.findOneAndUpdate({ _id: 'sdkMemberId' }, { $inc: { seq: 1 } }, { upsert: true, returnDocument: 'after' }).lean();
  return `SDK-${String(c?.seq ?? 0).padStart(5, '0')}`;
}

export async function GET(request: NextRequest) {
  const base = env().APP_URL;
  const fail = (reason: string) => {
    const res = NextResponse.redirect(new URL(`/signin?error=${reason}`, base));
    res.cookies.delete({ name: OAUTH_COOKIE, path: '/api/auth' });
    return res;
  };

  const params = request.nextUrl.searchParams;
  if (params.get('error')) return fail('cancelled');
  const code = params.get('code');
  const state = params.get('state');
  const [cookieState, verifier] = (request.cookies.get(OAUTH_COOKIE)?.value ?? '').split('.');
  if (!code || !state || !cookieState || !verifier || code.length > 200 || !same(state, cookieState)) {
    return fail('invalid_request');
  }

  try {
    const accessToken = await exchangeCode(code, verifier);
    const user = await getCurrentUser(accessToken);
    await connectDb();
    await ensureDefaultRoles();

    // SDK Discord server membership
    const e = env();
    let inGuild = false;
    let nick: string | null = null;
    if (e.DISCORD_GUILD_ID) {
      const m = await getGuildMembership(accessToken, e.DISCORD_GUILD_ID);
      inGuild = m !== false;
      nick = m === false ? null : m.nick;
      if (!inGuild && e.REQUIRE_GUILD_MEMBERSHIP === 'true') {
        await audit({ actorDiscordId: user.id, action: 'auth.denied', reason: 'Not in the SDK Discord server' });
        return fail('not_in_server');
      }
    }
    // The access token is not stored anywhere.

    const now = new Date();
    const profile = {
      discordUsername: user.username,
      discordDisplayName: (nick ?? user.globalName ?? user.username).slice(0, 64),
      discordAvatar: user.avatar,
      inGuild,
      guildCheckedAt: e.DISCORD_GUILD_ID ? now : null,
      lastSignInAt: now,
    };

    let account = await Account.findOneAndUpdate({ discordId: user.id }, { $set: profile }, { returnDocument: 'after' });
    if (!account) {
      account = await Account.create({
        sdkAccountId: randomUUID(),
        sdkMemberId: await nextMemberId(),
        discordId: user.id,
        membershipStatus: 'guest',
        roles: ['guest'],
        ...profile,
      });
      await audit({ actorAccountId: account.sdkAccountId, actorDiscordId: user.id, action: 'account.created', targetId: account.sdkMemberId });
    }

    if (account.accountStatus !== 'active') return fail('account_locked');

    // Initial Platform Administrator, from PLATFORM_ADMIN_DISCORD_IDS in .env.local
    if (adminDiscordIds().has(user.id) && !account.roles.includes('platform_admin')) {
      const before = [...account.roles];
      account.roles = [...account.roles, 'platform_admin'];
      await account.save();
      await audit({
        actorAccountId: 'system',
        action: 'role.assigned',
        targetId: account.sdkAccountId,
        before,
        after: account.roles,
        reason: 'Bootstrap administrator from PLATFORM_ADMIN_DISCORD_IDS',
      });
    }

    const { token, maxAge } = await createSession(account._id, request.headers.get('user-agent'));
    await audit({ actorAccountId: account.sdkAccountId, actorDiscordId: user.id, action: 'auth.signin' });

    const perms = await permissionsForRoles(account.roles);
    const res = NextResponse.redirect(new URL(perms.has('staff.access') ? '/staff' : '/portal', base));
    res.cookies.set(SESSION_COOKIE, token, sessionCookieOptions(maxAge));
    res.cookies.delete({ name: OAUTH_COOKIE, path: '/api/auth' });
    return res;
  } catch (err) {
    console.error('[auth] Discord sign-in failed:', err);
    return fail('discord_error');
  }
}
