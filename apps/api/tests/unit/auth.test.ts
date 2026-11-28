import { afterEach, describe, expect, it } from 'vitest';
import { PermissionLevel } from '@sdk/shared/permissions';
import { HUB, makeApp } from '../helpers/fakes.js';

type Ctx = Awaited<ReturnType<typeof makeApp>>;
let ctx: Ctx | undefined;
afterEach(async () => {
  await ctx?.app.close();
  ctx = undefined;
});

/** Parse Set-Cookie headers into name → value. */
function cookiesOf(headers: Record<string, unknown>): Record<string, string> {
  const raw = headers['set-cookie'];
  const list = Array.isArray(raw) ? (raw as string[]) : typeof raw === 'string' ? [raw] : [];
  return Object.fromEntries(
    list.map((c) => {
      const [pair = ''] = c.split(';');
      const i = pair.indexOf('=');
      return [pair.slice(0, i), pair.slice(i + 1)];
    }),
  );
}

/** Run the full Discord login and return the session cookie. */
async function login(c: Ctx): Promise<{ status: number; location: string; session?: string }> {
  const start = await c.app.inject({ method: 'GET', url: '/auth/discord' });
  const stateCookie = cookiesOf(start.headers).sdk_oauth_state ?? '';
  const state = new URL(String(start.headers.location)).searchParams.get('state') ?? '';
  const back = await c.app.inject({
    method: 'GET',
    url: `/auth/discord/callback?code=abc&state=${state}`,
    cookies: { sdk_oauth_state: decodeURIComponent(stateCookie) },
  });
  const session = cookiesOf(back.headers).sdk_session;
  return {
    status: back.statusCode,
    location: String(back.headers.location),
    ...(session ? { session } : {}),
  };
}

describe('GET /health', () => {
  it('reports ok when the database is connected', async () => {
    ctx = await makeApp();
    const res = await ctx.app.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ status: 'ok', database: 'connected' });
  });

  it('reports 503 when the database is down', async () => {
    ctx = await makeApp({ databaseStatus: () => 'disconnected' });
    const res = await ctx.app.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(503);
  });
});

describe('Log in with Discord', () => {
  it('sends the person to Discord with a signed state cookie', async () => {
    ctx = await makeApp();
    const res = await ctx.app.inject({ method: 'GET', url: '/auth/discord' });
    expect(res.statusCode).toBe(302);
    expect(String(res.headers.location)).toMatch(/^https:\/\/discord\.com\/oauth2\/authorize/);
    const setCookie = String(res.headers['set-cookie']);
    expect(setCookie).toMatch(/sdk_oauth_state=/);
    expect(setCookie).toMatch(/HttpOnly/);
  });

  it('refuses a callback without the matching state (forged link)', async () => {
    ctx = await makeApp();
    const res = await ctx.app.inject({
      method: 'GET',
      url: '/auth/discord/callback?code=abc&state=xyz',
    });
    expect(res.headers.location).toBe(`${HUB}/login?error=invalid_request`);
    expect(String(res.headers['set-cookie'])).not.toMatch(/sdk_session=[^;]/);
  });

  it('handles "cancel" on the Discord page', async () => {
    ctx = await makeApp();
    const res = await ctx.app.inject({
      method: 'GET',
      url: '/auth/discord/callback?error=access_denied',
    });
    expect(res.headers.location).toBe(`${HUB}/login?error=cancelled`);
  });

  it('refuses people who are not in the SDK server', async () => {
    ctx = await makeApp();
    ctx.discord.member = null;
    const result = await login(ctx);
    expect(result.location).toBe(`${HUB}/login?error=not_in_server`);
    expect(result.session).toBeUndefined();
    expect(ctx.audits.map((a) => a.action)).toContain('auth.denied');
  });

  it('refuses people who have not agreed to the rules (no Guest role)', async () => {
    ctx = await makeApp();
    const result = await login(ctx);
    expect(result.location).toBe(`${HUB}/login?error=rules_not_agreed`);
  });

  it('logs in a Guest and sends them to SDK Hub', async () => {
    ctx = await makeApp();
    ctx.discord.member = { roleIds: [ctx.guild.roles.guest], nick: 'Jamie Mackenzie' };
    const result = await login(ctx);
    expect(result.location).toBe(HUB);
    expect(result.session).toBeDefined();
    expect(ctx.audits.map((a) => a.action)).toContain('auth.login');
  });

  it('reports a Discord failure without crashing', async () => {
    ctx = await makeApp();
    ctx.discord.failExchange = true;
    const result = await login(ctx);
    expect(result.location).toBe(`${HUB}/login?error=discord_error`);
  });

  it('stores only a hash of the session token', async () => {
    ctx = await makeApp();
    ctx.discord.member = { roleIds: [ctx.guild.roles.guest], nick: null };
    const { session } = await login(ctx);
    expect([...ctx.sessions.byHash.keys()]).not.toContain(session);
  });
});

describe('GET /me', () => {
  it('needs a login', async () => {
    ctx = await makeApp();
    const res = await ctx.app.inject({ method: 'GET', url: '/me' });
    expect(res.statusCode).toBe(401);
    expect(res.json()).toMatchObject({ error: { code: 'not_logged_in' } });
  });

  it('shows the Secretary as an Officer with the secretary office', async () => {
    ctx = await makeApp();
    ctx.discord.member = { roleIds: [ctx.guild.roles.secretary], nick: 'Samantha' };
    const { session } = await login(ctx);
    const res = await ctx.app.inject({
      method: 'GET',
      url: '/me',
      cookies: { sdk_session: session ?? '' },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      user: { displayName: 'Samantha' },
      access: { level: PermissionLevel.Officer, levelName: 'Officer', offices: ['secretary'] },
    });
  });

  it('ends the session when the person has left the SDK server', async () => {
    ctx = await makeApp();
    ctx.discord.member = { roleIds: [ctx.guild.roles.guest], nick: null };
    const { session } = await login(ctx);
    ctx.sessions.ageAll(10);
    ctx.discord.member = null;
    const res = await ctx.app.inject({
      method: 'GET',
      url: '/me',
      cookies: { sdk_session: session ?? '' },
    });
    expect(res.statusCode).toBe(401);
    expect(ctx.sessions.byHash.size).toBe(0);
  });

  it('picks up new Discord roles after the refresh time', async () => {
    ctx = await makeApp();
    ctx.discord.member = { roleIds: [ctx.guild.roles.guest], nick: null };
    const { session } = await login(ctx);
    ctx.sessions.ageAll(10);
    ctx.discord.member = { roleIds: [ctx.guild.roles.trustees], nick: null };
    const res = await ctx.app.inject({
      method: 'GET',
      url: '/me',
      cookies: { sdk_session: session ?? '' },
    });
    expect(res.json()).toMatchObject({ access: { level: PermissionLevel.Trustee } });
  });
});

describe('POST /auth/logout and request safety', () => {
  it('logs out from an allowed website', async () => {
    ctx = await makeApp();
    ctx.discord.member = { roleIds: [ctx.guild.roles.guest], nick: null };
    const { session } = await login(ctx);
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/auth/logout',
      headers: { origin: HUB },
      cookies: { sdk_session: session ?? '' },
    });
    expect(res.statusCode).toBe(204);
    expect(ctx.sessions.byHash.size).toBe(0);
  });

  it('blocks changes from other websites', async () => {
    ctx = await makeApp();
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/auth/logout',
      headers: { origin: 'https://evil.example.com' },
    });
    expect(res.statusCode).toBe(403);
    expect(res.json()).toMatchObject({ error: { code: 'bad_origin' } });
  });

  it('returns JSON for unknown addresses', async () => {
    ctx = await makeApp();
    const res = await ctx.app.inject({ method: 'GET', url: '/nope' });
    expect(res.statusCode).toBe(404);
    expect(res.json()).toMatchObject({ error: { code: 'not_found' } });
  });

  it('sends security headers', async () => {
    ctx = await makeApp();
    const res = await ctx.app.inject({ method: 'GET', url: '/health' });
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });
});
