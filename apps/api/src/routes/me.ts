import type { FastifyInstance } from 'fastify';
import { PERMISSION_LEVEL_NAMES } from '@sdk/shared/permissions';
import { requireAuth } from '../auth/authenticate.js';
import { unauthorised } from '../errors/HttpError.js';

/** GET /me — who am I, and what am I allowed to see? */
export function meRoutes(app: FastifyInstance): void {
  app.get('/me', { preHandler: requireAuth() }, (request, reply) => {
    const auth = request.auth;
    if (auth === null) throw unauthorised();
    const { session, access } = auth;
    return reply.send({
      user: {
        id: session.userId,
        username: session.username,
        displayName: session.displayName,
        avatarUrl: session.avatar,
      },
      access: {
        level: access.level,
        levelName: PERMISSION_LEVEL_NAMES[access.level],
        offices: access.offices,
        isJunior: access.isJunior,
      },
    });
  });
}
