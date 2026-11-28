/**
 * SDK API — entry point.
 *
 * Start-up order: .env → guild.json → MongoDB → API listens.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { connectDatabase, disconnectDatabase, getDatabaseStatus } from '@sdk/shared/database';
import { loadGuildConfig } from '@sdk/shared/guild';
import { createLogger, type Logger } from '@sdk/shared/logger';
import { writeAudit } from '@sdk/shared/models/audit';
import { buildApp } from './app.js';
import { createMongoSessionStore } from './auth/sessionStore.js';
import { loadEnv } from './config/env.js';
import { PROJECT_ROOT } from './config/paths.js';
import { settings } from './config/settings.js';
import { createDiscordApi } from './discord/discordApi.js';

function readVersion(): string {
  try {
    const pkg = JSON.parse(readFileSync(path.join(PROJECT_ROOT, 'package.json'), 'utf8')) as {
      version?: unknown;
    };
    return typeof pkg.version === 'string' ? pkg.version : 'unknown';
  } catch {
    return 'unknown';
  }
}

async function main(): Promise<void> {
  let env;
  try {
    env = loadEnv();
  } catch (error) {
    process.stderr.write(`\n${error instanceof Error ? error.message : String(error)}\n\n`);
    process.exit(1);
  }

  const logger = createLogger({ ...env, name: 'sdk-api' });
  const guild = loadGuildConfig(path.resolve(PROJECT_ROOT, env.GUILD_CONFIG_PATH));
  await connectDatabase(env.MONGODB_URI, logger, { autoIndex: env.NODE_ENV !== 'production' });

  const app = await buildApp({
    env,
    guild,
    logger,
    discord: createDiscordApi({
      clientId: env.DISCORD_CLIENT_ID,
      clientSecret: env.DISCORD_CLIENT_SECRET,
      redirectUri: env.DISCORD_REDIRECT_URI,
      botToken: env.DISCORD_TOKEN,
    }),
    sessions: createMongoSessionStore(),
    audit: (entry) => writeAudit({ ...entry, source: 'api' }, settings.auditRetentionDays),
    databaseStatus: getDatabaseStatus,
    version: readVersion(),
  });

  registerShutdown(logger, async () => {
    await app.close();
    await disconnectDatabase(logger);
  });

  await app.listen({ host: env.HOST, port: env.PORT });
  logger.info(`SDK API ready on http://${env.HOST}:${env.PORT}`);
}

function registerShutdown(logger: Logger, cleanup: () => Promise<void>): void {
  let stopping = false;
  const stop = (signal: string): void => {
    if (stopping) return;
    stopping = true;
    logger.info({ signal }, 'Shutting down...');
    const timer = setTimeout(() => process.exit(1), 10_000);
    timer.unref();
    cleanup()
      .then(() => process.exit(0))
      .catch((err: unknown) => {
        logger.error({ err }, 'Error during shutdown');
        process.exit(1);
      });
  };
  process.on('SIGINT', () => {
    stop('SIGINT');
  });
  process.on('SIGTERM', () => {
    stop('SIGTERM');
  });
  process.on('unhandledRejection', (reason) => {
    logger.error({ err: reason }, 'Unhandled promise rejection');
  });
}

main().catch((error: unknown) => {
  process.stderr.write(
    `\nSDK API failed to start:\n${error instanceof Error ? error.message : String(error)}\n\n`,
  );
  process.exit(1);
});
