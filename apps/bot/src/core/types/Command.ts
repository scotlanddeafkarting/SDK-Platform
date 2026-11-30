import type {
  ChatInputCommandInteraction,
  MessageContextMenuCommandInteraction,
  RESTPostAPIChatInputApplicationCommandsJSONBody,
  RESTPostAPIContextMenuApplicationCommandsJSONBody,
  UserContextMenuCommandInteraction,
} from 'discord.js';
import type { PermissionLevel } from '../permissions/levels.js';
import type { BotContext } from './BotContext.js';

interface BaseCommand {
  /** Minimum permission level needed to use the command. */
  permission: PermissionLevel;
  /** Seconds a person must wait between uses. Defaults to DEFAULT_COOLDOWN_SECONDS. */
  cooldownSeconds?: number;
}

/** A slash command, e.g. /warn. */
export interface SlashCommand extends BaseCommand {
  kind?: 'slash';
  /** Slash command definition (usually a SlashCommandBuilder). */
  data: { name: string; toJSON(): RESTPostAPIChatInputApplicationCommandsJSONBody };
  execute(interaction: ChatInputCommandInteraction<'cached'>, ctx: BotContext): Promise<void>;
}

/** Right-click a message → Apps → (name). */
export interface MessageMenuCommand extends BaseCommand {
  kind: 'message';
  data: { name: string; toJSON(): RESTPostAPIContextMenuApplicationCommandsJSONBody };
  execute(
    interaction: MessageContextMenuCommandInteraction<'cached'>,
    ctx: BotContext,
  ): Promise<void>;
}

/** Right-click a person → Apps → (name). */
export interface UserMenuCommand extends BaseCommand {
  kind: 'user';
  data: { name: string; toJSON(): RESTPostAPIContextMenuApplicationCommandsJSONBody };
  execute(interaction: UserContextMenuCommandInteraction<'cached'>, ctx: BotContext): Promise<void>;
}

/** The shape every file in a module's commands/ folder must default-export. */
export type Command = SlashCommand | MessageMenuCommand | UserMenuCommand;

/** Helpers that give full type checking when writing a command file. */
export function defineCommand(command: SlashCommand): SlashCommand {
  return command;
}
export function defineMessageMenu(command: Omit<MessageMenuCommand, 'kind'>): MessageMenuCommand {
  return { ...command, kind: 'message' };
}
export function defineUserMenu(command: Omit<UserMenuCommand, 'kind'>): UserMenuCommand {
  return { ...command, kind: 'user' };
}
