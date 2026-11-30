import type {
  ButtonInteraction,
  ModalSubmitInteraction,
  StringSelectMenuInteraction,
} from 'discord.js';
import type { PermissionLevel } from '../permissions/levels.js';
import type { BotContext } from './BotContext.js';

/** Buttons, select menus and form (modal) submissions. */
export type ComponentInteraction =
  | ButtonInteraction<'cached'>
  | StringSelectMenuInteraction<'cached'>
  | ModalSubmitInteraction<'cached'>;

/**
 * A handler for buttons/forms whose custom ID starts with `prefix`.
 *
 * Custom IDs look like `prefix:arg1:arg2`, for example `welcome.role:sdkNews`.
 * IDs starting with `local:` are handled inside a command (e.g. confirm buttons)
 * and are ignored by the router.
 */
export interface ComponentHandler {
  prefix: string;
  /** Minimum permission level needed. */
  permission: PermissionLevel;
  execute(interaction: ComponentInteraction, args: string[], ctx: BotContext): Promise<void>;
}

export function defineComponent(handler: ComponentHandler): ComponentHandler {
  return handler;
}

/** Build a custom ID. Discord allows at most 100 characters. */
export function customId(prefix: string, ...args: string[]): string {
  const id = [prefix, ...args].join(':');
  if (id.length > 100) throw new Error(`Custom ID too long: ${id}`);
  return id;
}

/** Split a custom ID into its prefix and arguments. */
export function parseCustomId(id: string): { prefix: string; args: string[] } {
  const [prefix = '', ...args] = id.split(':');
  return { prefix, args };
}

export const LOCAL_PREFIX = 'local';
