/**
 * Finds and loads slash commands and component (button/form) handlers.
 *
 * Looks in src/modules/<module>/commands/ and src/modules/<module>/components/
 * for every module that is switched on in config/features.ts.
 * Each file must default-export a Command or a ComponentHandler.
 */
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { isFeatureEnabled } from '../../config/features.js';
import type { Command } from '../types/Command.js';
import type { ComponentHandler } from '../types/Component.js';
import { listLoadableFiles } from './fileScan.js';

export type CommandRegistry = ReadonlyMap<string, Command>;
export type ComponentRegistry = ReadonlyMap<string, ComponentHandler>;

export class CommandLoadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CommandLoadError';
  }
}

function isCommand(value: unknown): value is Command {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Partial<Command>;
  return (
    typeof candidate.execute === 'function' &&
    typeof candidate.permission === 'number' &&
    typeof candidate.data === 'object' &&
    typeof candidate.data.name === 'string' &&
    typeof candidate.data.toJSON === 'function'
  );
}

function isComponent(value: unknown): value is ComponentHandler {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Partial<ComponentHandler>;
  return (
    typeof candidate.prefix === 'string' &&
    typeof candidate.permission === 'number' &&
    typeof candidate.execute === 'function'
  );
}

function enabledModules(modulesDir: string, enabled: (name: string) => boolean): string[] {
  if (!existsSync(modulesDir)) return [];
  return readdirSync(modulesDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && enabled(entry.name))
    .map((entry) => entry.name)
    .sort();
}

async function importDefault(file: string): Promise<unknown> {
  const imported = (await import(pathToFileURL(file).href)) as { default?: unknown };
  return imported.default;
}

/** Called once for each command that loads (used for the startup list). */
export type OnCommandLoaded = (info: {
  name: string;
  label: string;
  moduleName: string;
  file: string;
}) => void;

export async function loadCommands(
  modulesDir: string,
  enabled: (moduleName: string) => boolean = isFeatureEnabled,
  onLoaded?: OnCommandLoaded,
): Promise<CommandRegistry> {
  const registry = new Map<string, Command>();
  for (const moduleName of enabledModules(modulesDir, enabled)) {
    for (const file of listLoadableFiles(path.join(modulesDir, moduleName, 'commands'))) {
      const command = await importDefault(file);
      if (!isCommand(command)) {
        throw new CommandLoadError(`${file} does not default-export a valid command.`);
      }
      if (registry.has(command.data.name)) {
        throw new CommandLoadError(`Two commands are named "/${command.data.name}" (${file}).`);
      }
      registry.set(command.data.name, command);
      onLoaded?.({
        name: command.data.name,
        label:
          command.kind === 'message' || command.kind === 'user'
            ? `Apps → ${command.data.name}`
            : `/${command.data.name}`,
        moduleName,
        file: path.basename(file),
      });
    }
  }
  return registry;
}

export async function loadComponents(
  modulesDir: string,
  enabled: (moduleName: string) => boolean = isFeatureEnabled,
): Promise<ComponentRegistry> {
  const registry = new Map<string, ComponentHandler>();
  for (const moduleName of enabledModules(modulesDir, enabled)) {
    for (const file of listLoadableFiles(path.join(modulesDir, moduleName, 'components'))) {
      const handler = await importDefault(file);
      if (!isComponent(handler)) {
        throw new CommandLoadError(`${file} does not default-export a valid component handler.`);
      }
      if (registry.has(handler.prefix)) {
        throw new CommandLoadError(`Two component handlers use prefix "${handler.prefix}".`);
      }
      registry.set(handler.prefix, handler);
    }
  }
  return registry;
}
