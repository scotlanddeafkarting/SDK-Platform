import 'server-only';
import { createHash, randomBytes } from 'node:crypto';
import { env } from '../env';

const API = 'https://discord.com/api/v10';
/** identify = ID, username, avatar. guilds.members.read = check SDK server membership. No email. */
export const SCOPES = 'identify guilds.members.read';

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString('base64url');
}

export function pkceChallenge(verifier: string): string {
  return createHash('sha256').update(verifier).digest('base64url');
}

export function authorizeUrl(state: string, codeChallenge: string): string {
  const e = env();
  const url = new URL('https://discord.com/oauth2/authorize');
  url.search = new URLSearchParams({
    response_type: 'code',
    client_id: e.DISCORD_CLIENT_ID,
    redirect_uri: e.DISCORD_REDIRECT_URI,
    scope: SCOPES,
    state,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
    prompt: 'none',
  }).toString();
  return url.toString();
}

export async function exchangeCode(code: string, codeVerifier: string): Promise<string> {
  const e = env();
  const res = await fetch(`${API}/oauth2/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: e.DISCORD_REDIRECT_URI,
      client_id: e.DISCORD_CLIENT_ID,
      client_secret: e.DISCORD_CLIENT_SECRET,
      code_verifier: codeVerifier,
    }),
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`Discord token exchange failed (${res.status})`);
  const data = (await res.json()) as { access_token?: string };
  if (!data.access_token) throw new Error('Discord returned no access token');
  return data.access_token;
}

export interface DiscordUser {
  id: string;
  username: string;
  globalName: string | null;
  avatar: string | null;
}

export async function getCurrentUser(accessToken: string): Promise<DiscordUser> {
  const res = await fetch(`${API}/users/@me`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`Discord user lookup failed (${res.status})`);
  const u = (await res.json()) as { id: string; username: string; global_name?: string | null; avatar?: string | null };
  if (typeof u.id !== 'string' || !/^\d{15,25}$/.test(u.id)) throw new Error('Unexpected Discord user ID');
  return { id: u.id, username: u.username, globalName: u.global_name ?? null, avatar: u.avatar ?? null };
}

/** Returns the person's nickname-or-null if in the server, or `false` if not a member. */
export async function getGuildMembership(accessToken: string, guildId: string): Promise<{ nick: string | null } | false> {
  const res = await fetch(`${API}/users/@me/guilds/${guildId}/member`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: 'no-store',
  });
  if (res.status === 404) return false;
  if (!res.ok) throw new Error(`Discord server membership lookup failed (${res.status})`);
  const m = (await res.json()) as { nick?: string | null };
  return { nick: m.nick ?? null };
}

export function avatarUrl(userId: string, avatar: string | null): string {
  if (avatar) return `https://cdn.discordapp.com/avatars/${userId}/${avatar}.png?size=128`;
  const index = Number((BigInt(userId) >> 22n) % 6n);
  return `https://cdn.discordapp.com/embed/avatars/${index}.png`;
}
export const OAUTH_COOKIE = 'sdk_oauth';
