/**
 * Structured logger (pino) — shared with SDK API via @sdk/shared.
 */
import { createLogger as createSharedLogger, type LoggerSettings } from '@sdk/shared/logger';
import type { Logger } from '@sdk/shared/logger';

export { REDACTED_PATHS } from '@sdk/shared/logger';
export type { Logger } from '@sdk/shared/logger';

export function createLogger(env: Omit<LoggerSettings, 'name'>): Logger {
  return createSharedLogger({ ...env, name: 'sdk-guardian' });
}
