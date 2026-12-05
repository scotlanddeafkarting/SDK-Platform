import { NextResponse, type NextRequest } from 'next/server';
import { audit } from '@/lib/audit';
import { SESSION_COOKIE, VIEW_COOKIE, destroySession, getCurrentUser } from '@/lib/auth/session';
import { env } from '@/lib/env';

/** POST only (a link cannot sign someone out). Origin is checked against APP_URL. */
export async function POST(request: NextRequest) {
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(env().APP_URL).origin) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }
  const user = await getCurrentUser();
  await destroySession(request.cookies.get(SESSION_COOKIE)?.value);
  if (user) await audit({ actorAccountId: user.accountId, actorDiscordId: user.discordId, action: 'auth.signout' });
  const res = NextResponse.redirect(new URL('/?signedout=1', env().APP_URL), 303);
  res.cookies.delete(SESSION_COOKIE);
  res.cookies.delete(VIEW_COOKIE);
  return res;
}
