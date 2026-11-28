/**
 * Reads the session cookie and works out who is calling.
 *
 * Discord roles are re-checked every few minutes, so removing someone's role in
 * Discord (or banning them) also removes their SDK Hub access quickly.
 */
import type { FastifyReply, FastifyRequest } from 'fastify';
import { getMemberAccess, type PermissionLevel } from '@sdk/shared/permissions';
import { settings } from '../config/settings.js';
import { forbidden, unauthorised } from '../errors/HttpError.js';
import type { ApiDeps, AuthContext } from '../types.js';

export const SESSION_COOKIE = 'sdk_session';

export function createAuthenticator(deps: ApiDeps) {
  const { sessions, discord, guild } = deps;
  const refreshMs = settings.rolesRefreshMinutes * 60_000;

  return async function resolveAuth(
    request: FastifyRequest,
    reply: FastifyReply,
  ): Promise<AuthContext | null> {
    const token = request.cookies[SESSION_COOKIE];
    if (token === undefined || token === '') return null;

    const session = await sessions.findByToken(token);
    if (session === null) {
      void reply.clearCookie(SESSION_COOKIE, { path: '/' });
      return null;
    }

    const now = new Date();
    if (now.getTime() - session.rolesCheckedAt.getTime() > refreshMs) {
      const member = await discord.getGuildMember(guild.guildId, session.userId);
      if (member === null) {
        // Left or was removed from the SDK server: end the session.
        await sessions.delete(session.id);
        void reply.clearCookie(SESSION_COOKIE, { path: '/' });
        await deps.audit({
          actorId: session.userId,
          action: 'auth.sessionEnded',
          details: 'No longer in the SDK server',
        });
        return null;
      }
      const ownerId = await discord.getGuildOwnerId(guild.guildId);
      session.roleIds = member.roleIds;
      session.isServerOwner = ownerId === session.userId;
      session.rolesCheckedAt = now;
      await sessions.updateRoles(session.id, session.roleIds, session.isServerOwner, now);
    }

    const access = getMemberAccess(
      { roleIds: new Set(session.roleIds), isServerOwner: session.isServerOwner },
      guild.roles,
    );
    return { session, access };
  };
}

/** Route guard: require a login, and optionally a minimum level. */
export function requireAuth(minLevel?: PermissionLevel) {
  return async (request: FastifyRequest): Promise<void> => {
    if (request.auth === null) throw unauthorised();
    if (minLevel !== undefined && request.auth.access.level < minLevel) throw forbidden();
    await Promise.resolve();
  };
}
