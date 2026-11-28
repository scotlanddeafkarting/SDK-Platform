/**
 * Builds the SDK API (without starting it), so tests can call it directly.
 *
 * Every request passes, in order:
 *   1. rate limit  2. origin check (changes only)  3. login check  4. route
 * and every error is returned in one safe format.
 */
import { randomBytes } from 'node:crypto';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import Fastify, { type FastifyBaseLogger, type FastifyError, type FastifyInstance } from 'fastify';
import { createAuthenticator } from './auth/authenticate.js';
import { settings } from './config/settings.js';
import { HttpError } from './errors/HttpError.js';
import { authRoutes } from './routes/auth.js';
import { healthRoutes } from './routes/health.js';
import { meRoutes } from './routes/me.js';
import type { ApiDeps } from './types.js';

const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export async function buildApp(deps: ApiDeps): Promise<FastifyInstance> {
  const app = Fastify({
    // pino's Logger is a FastifyBaseLogger; the cast keeps every route on the default types.
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-assertion
    loggerInstance: deps.logger as FastifyBaseLogger,
    bodyLimit: 100_000,
    // Set to true only behind a trusted reverse proxy (hosting step).
    trustProxy: false,
  });

  await app.register(helmet);
  await app.register(cors, {
    origin: deps.env.allowedOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
  });
  await app.register(cookie, { secret: deps.env.SESSION_SECRET });
  await app.register(rateLimit, { max: settings.rateLimitPerMinute, timeWindow: '1 minute' });

  app.decorateRequest('auth', null);

  // Changes must come from an SDK website (protects against cross-site requests).
  app.addHook('onRequest', async (request) => {
    if (!UNSAFE_METHODS.has(request.method)) return;
    const origin = request.headers.origin?.replace(/\/$/, '');
    if (origin === undefined || !deps.env.allowedOrigins.includes(origin)) {
      throw new HttpError(403, 'bad_origin', 'This request is not allowed from this website.');
    }
    await Promise.resolve();
  });

  const resolveAuth = createAuthenticator(deps);
  app.addHook('preHandler', async (request, reply) => {
    request.auth = await resolveAuth(request, reply);
  });

  app.setErrorHandler((error: FastifyError, request, reply) => {
    if (error instanceof HttpError) {
      return reply
        .code(error.statusCode)
        .send({ error: { code: error.code, message: error.message } });
    }
    const status = error.statusCode ?? 500;
    if (status === 429) {
      return reply.code(429).send({
        error: { code: 'rate_limited', message: 'Too many requests. Please wait a minute.' },
      });
    }
    if (status >= 400 && status < 500) {
      return reply
        .code(status)
        .send({ error: { code: 'bad_request', message: 'The request was not valid.' } });
    }
    const reference = randomBytes(3).toString('hex').toUpperCase();
    request.log.error({ err: error, reference }, 'Unexpected API error');
    return reply.code(500).send({
      error: { code: 'server_error', message: `Something went wrong. Reference ${reference}.` },
    });
  });

  app.setNotFoundHandler((_request, reply) =>
    reply.code(404).send({ error: { code: 'not_found', message: 'Not found.' } }),
  );

  healthRoutes(app, deps);
  authRoutes(app, deps);
  meRoutes(app);

  return app;
}
