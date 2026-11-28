/**
 * SDK API settings from `.env`. Checked at start-up: if anything is missing or
 * wrong, the API stops with a clear message (secret values are never shown).
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { PROJECT_ROOT } from './paths.js';

const snowflake = z.string().regex(/^\d{17,20}$/, 'must be a Discord ID (17–20 digits)');
const httpUrl = z.url({ protocol: /^https?$/, error: 'must be a full http(s) address' });

export const envSchema = z.object({
  /** The SDK Guardian bot token — used only to look up a person's roles in the SDK server. */
  DISCORD_TOKEN: z.string().min(50, 'looks too short to be a Discord bot token'),
  DISCORD_CLIENT_ID: snowflake,
  /** Developer Portal → OAuth2 → Client Secret. */
  DISCORD_CLIENT_SECRET: z.string().min(20, 'looks too short to be a client secret'),
  /** Must match a Redirect in Developer Portal → OAuth2 exactly. */
  DISCORD_REDIRECT_URI: httpUrl,
  MONGODB_URI: z
    .string()
    .regex(/^mongodb(\+srv)?:\/\//, 'must start with mongodb:// or mongodb+srv://'),
  /** Long random text used to sign cookies. At least 32 characters. */
  SESSION_SECRET: z.string().min(32, 'must be at least 32 characters'),
  /** Where people go after logging in (SDK Hub). */
  HUB_URL: httpUrl.default('http://localhost:3000'),
  /** Websites allowed to call the API, comma separated. Defaults to HUB_URL. */
  ALLOWED_ORIGINS: z.string().optional(),
  HOST: z.string().default('127.0.0.1'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
  /** Shared with SDK Guardian (path relative to apps/api). */
  GUILD_CONFIG_PATH: z.string().min(1).default('../bot/config/guild.json'),
});

export type Env = z.infer<typeof envSchema> & { allowedOrigins: string[] };

export class EnvValidationError extends Error {
  constructor(public readonly problems: string[]) {
    super(`Invalid SDK API settings:\n  - ${problems.join('\n  - ')}`);
    this.name = 'EnvValidationError';
  }
}

/** Validate raw values. Pure function, easy to test. */
export function parseEnv(raw: NodeJS.ProcessEnv): Env {
  const result = envSchema.safeParse(raw);
  if (!result.success) {
    const problems = result.error.issues.map((issue) => {
      const name = issue.path.join('.') || '(root)';
      const missing = issue.code === 'invalid_type' && issue.message.endsWith('undefined');
      return missing ? `${name} is missing — add it to apps/api/.env` : `${name}: ${issue.message}`;
    });
    throw new EnvValidationError(problems);
  }
  const data = result.data;
  const allowedOrigins = (data.ALLOWED_ORIGINS ?? data.HUB_URL)
    .split(',')
    .map((origin) => origin.trim().replace(/\/$/, ''))
    .filter((origin) => origin !== '');
  return { ...data, allowedOrigins };
}

export function loadEnv(): Env {
  const envFile = path.join(PROJECT_ROOT, '.env');
  if (existsSync(envFile)) process.loadEnvFile(envFile);
  return parseEnv(process.env);
}
