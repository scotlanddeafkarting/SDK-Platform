/**
 * Server (guild) configuration — the schema and rules live in @sdk/shared so
 * SDK Guardian and SDK API read config/guild.json in exactly the same way.
 *
 * This file only adds the bot-specific loader (paths relative to apps/bot).
 */
import path from 'node:path';
import { loadGuildConfig as loadFromPath, type GuildConfig } from '@sdk/shared/guild';
import { PROJECT_ROOT } from './paths.js';

export * from '@sdk/shared/guild';

/** Read and validate the guild config file (path relative to apps/bot). */
export function loadGuildConfig(relativePath: string): GuildConfig {
  return loadFromPath(path.resolve(PROJECT_ROOT, relativePath));
}
