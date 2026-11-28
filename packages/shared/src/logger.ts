/**
 * Structured logger (pino).
 *
 * - Development: readable, coloured output in the terminal.
 * - Production: one JSON object per line, easy to search and store.
 * - Secrets are hidden automatically, even if passed in by mistake.
 */
import { pino, type Logger, type LoggerOptions } from 'pino';

export type { Logger } from 'pino';

/** Field names that must never appear in logs. */
export const REDACTED_PATHS = [
  'token',
  '*.token',
  'DISCORD_TOKEN',
  '*.DISCORD_TOKEN',
  'MONGODB_URI',
  '*.MONGODB_URI',
  'uri',
  '*.uri',
  'password',
  '*.password',
  'authorization',
  '*.authorization',
];

export interface LoggerSettings {
  LOG_LEVEL: 'fatal' | 'error' | 'warn' | 'info' | 'debug' | 'trace';
  NODE_ENV: 'development' | 'production' | 'test';
  /** Shown in production logs, e.g. "sdk-guardian" or "sdk-api". */
  name?: string;
}

export function createLogger(env: LoggerSettings): Logger {
  const options: LoggerOptions = {
    name: env.name ?? 'sdk',
    level: env.LOG_LEVEL,
    redact: { paths: REDACTED_PATHS, censor: '[hidden]' },
  };

  if (env.NODE_ENV === 'development') {
    options.transport = {
      target: 'pino-pretty',
      options: { colorize: true, translateTime: 'SYS:HH:MM:ss', ignore: 'pid,hostname,name' },
    };
  }

  return pino(options);
}
