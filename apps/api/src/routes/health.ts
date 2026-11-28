import type { FastifyInstance } from 'fastify';
import type { ApiDeps } from '../types.js';

/** GET /health — is the API running and connected to the database? */
export function healthRoutes(app: FastifyInstance, deps: ApiDeps): void {
  app.get('/health', async (_request, reply) => {
    const database = deps.databaseStatus();
    const ok = database === 'connected';
    return reply.code(ok ? 200 : 503).send({
      status: ok ? 'ok' : 'degraded',
      version: deps.version,
      database,
    });
  });
}
