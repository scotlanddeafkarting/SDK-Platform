/**
 * Sends SDK Guardian's slash and Apps commands to Discord (SDK server only).
 *
 * Used automatically when the bot starts, and by `npm run deploy:commands`.
 * On start-up it only sends them when something changed, to avoid Discord's
 * rate limits.
 */
import { createHash } from 'node:crypto';
import { REST, Routes } from 'discord.js';
import type { CommandRegistry } from '../loaders/commandLoader.js';
import type { Command } from '../types/Command.js';

export const COMMANDS_HASH_KEY = 'commandsHash';

/** How a command is shown in lists: "/warn" or "Apps → Member card". */
export function commandLabel(command: Pick<Command, 'kind'> & { data: { name: string } }): string {
  return command.kind === 'message' || command.kind === 'user'
    ? `Apps → ${command.data.name}`
    : `/${command.data.name}`;
}

export function commandBody(commands: CommandRegistry): unknown[] {
  return [...commands.values()].map((command) => command.data.toJSON());
}

/** Fingerprint of the command list, to see if anything changed. */
export function commandsHash(body: unknown[]): string {
  return createHash('sha256').update(JSON.stringify(body)).digest('hex');
}

export async function putGuildCommands(options: {
  token: string;
  clientId: string;
  guildId: string;
  body: unknown[];
}): Promise<void> {
  const rest = new REST().setToken(options.token);
  await rest.put(Routes.applicationGuildCommands(options.clientId, options.guildId), {
    body: options.body,
  });
}

/**
 * Register commands if they changed since last time.
 * Returns 'updated' or 'unchanged'.
 */
export async function syncCommands(options: {
  token: string;
  clientId: string;
  guildId: string;
  commands: CommandRegistry;
  storedHash: string | null;
  saveHash(hash: string): Promise<void>;
}): Promise<'updated' | 'unchanged'> {
  const body = commandBody(options.commands);
  const hash = commandsHash(body);
  if (hash === options.storedHash) return 'unchanged';
  await putGuildCommands({ ...options, body });
  await options.saveHash(hash);
  return 'updated';
}
