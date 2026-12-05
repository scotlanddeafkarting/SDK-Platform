/** Step 1 of "Sign in with Discord": create state + PKCE and send the person to Discord. */
import { NextResponse } from 'next/server';
import { OAUTH_COOKIE, authorizeUrl, pkceChallenge, randomToken } from '@/lib/auth/discord';
import { env, isConfigured } from '@/lib/env';



export function GET() {
  if (!isConfigured()) {
    return NextResponse.redirect(new URL('/signin?error=not_configured', process.env.APP_URL ?? 'http://localhost:3000'));
  }
  const state = randomToken(16);
  const verifier = randomToken(48);
  const res = NextResponse.redirect(authorizeUrl(state, pkceChallenge(verifier)));
  res.cookies.set(OAUTH_COOKIE, `${state}.${verifier}`, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env().APP_URL.startsWith('https://'),
    path: '/api/auth',
    maxAge: 600,
  });
  return res;
}
