/**
 * Log in with Discord (OAuth2 "authorization code" flow).
 *
 *  1. GET /auth/discord            → sends the person to Discord's login page
 *  2. Discord sends them back to    GET /auth/discord/callback?code=…&state=…
 *  3. The API checks they are in the SDK server and have agreed to the rules,
 *     creates a session cookie and sends them to SDK Hub.
 *  4. POST /auth/logout            → ends the session
 */
import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { getMemberAccess } from '@sdk/shared/permissions';
import { SESSION_COOKIE } from '../auth/authenticate.js';
import { settings } from '../config/settings.js';
import { avatarUrl } from '../discord/discordApi.js';
import type { ApiDeps } from '../types.js';

export const STATE_COOKIE = 'sdk_oauth_state';

const callbackQuery = z.object({
  code: z.string().min(1).max(200).optional(),
  state: z.string().min(1).max(200).optional(),
  error: z.string().max(100).optional(),
});

/** Reasons a login can fail, shown by SDK Hub's login page. */
export type LoginError =
  'cancelled' | 'invalid_request' | 'not_in_server' | 'rules_not_agreed' | 'discord_error';

function sameText(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function authRoutes(app: FastifyInstance, deps: ApiDeps): void {
  const { env, discord, guild, sessions, logger } = deps;
  const secure = env.NODE_ENV === 'production';
  const loginLimit = {
    rateLimit: { max: settings.loginRateLimitPerMinute, timeWindow: '1 minute' },
  };
  const failTo = (reason: LoginError): string => `${env.HUB_URL}/login?error=${reason}`;

  app.get('/auth/discord', { config: loginLimit }, async (_request, reply) => {
    const state = randomBytes(16).toString('base64url');
    void reply.setCookie(STATE_COOKIE, state, {
      signed: true,
      httpOnly: true,
      sameSite: 'lax',
      secure,
      path: '/auth',
      maxAge: 600,
    });
    return reply.redirect(discord.authorizeUrl(state));
  });

  app.get('/auth/discord/callback', { config: loginLimit }, async (request, reply) => {
    const parsed = callbackQuery.safeParse(request.query);
    const stateCookie = request.cookies[STATE_COOKIE];
    void reply.clearCookie(STATE_COOKIE, { path: '/auth' });

    if (!parsed.success) return reply.redirect(failTo('invalid_request'));
    const { code, state, error } = parsed.data;
    if (error !== undefined) return reply.redirect(failTo('cancelled'));

    // Protect against forged login links (CSRF): state must match our signed cookie.
    const unsigned = stateCookie === undefined ? null : request.unsignCookie(stateCookie);
    if (
      code === undefined ||
      state === undefined ||
      unsigned?.valid !== true ||
      !sameText(unsigned.value, state)
    ) {
      return reply.redirect(failTo('invalid_request'));
    }

    try {
      const accessToken = await discord.exchangeCode(code);
      const user = await discord.getCurrentUser(accessToken);

      const member = await discord.getGuildMember(guild.guildId, user.id);
      if (member === null) {
        await deps.audit({
          actorId: user.id,
          action: 'auth.denied',
          details: 'Not in the SDK server',
        });
        return await reply.redirect(failTo('not_in_server'));
      }

      const ownerId = await discord.getGuildOwnerId(guild.guildId);
      const isServerOwner = ownerId === user.id;
      const access = getMemberAccess(
        { roleIds: new Set(member.roleIds), isServerOwner },
        guild.roles,
      );
      if (access.level < settings.minLoginLevel) {
        await deps.audit({
          actorId: user.id,
          action: 'auth.denied',
          details: 'Has not agreed to the rules',
        });
        return await reply.redirect(failTo('rules_not_agreed'));
      }

      const now = new Date();
      const { token } = await sessions.create({
        userId: user.id,
        username: user.username,
        displayName: (member.nick ?? user.globalName ?? user.username).slice(0, 64),
        avatar: avatarUrl(user),
        roleIds: member.roleIds,
        isServerOwner,
        rolesCheckedAt: now,
        expiresAt: new Date(now.getTime() + settings.sessionHours * 3_600_000),
      });

      void reply.setCookie(SESSION_COOKIE, token, {
        httpOnly: true,
        sameSite: 'lax',
        secure,
        path: '/',
        maxAge: settings.sessionHours * 3600,
      });
      await deps.audit({ actorId: user.id, action: 'auth.login' });
      return await reply.redirect(env.HUB_URL);
    } catch (err) {
      logger.error({ err }, 'Discord login failed');
      return reply.redirect(failTo('discord_error'));
    }
  });

  app.post('/auth/logout', async (request, reply) => {
    if (request.auth !== null) {
      await sessions.delete(request.auth.session.id);
      await deps.audit({ actorId: request.auth.session.userId, action: 'auth.logout' });
    }
    void reply.clearCookie(SESSION_COOKIE, { path: '/' });
    return reply.code(204).send();
  });
}
