import { Events } from 'discord.js';
import { routeCommand } from '../core/interactions/commandRouter.js';
import { routeComponent } from '../core/interactions/componentRouter.js';
import { defineEvent } from '../core/types/Event.js';
import { CooldownManager } from '../core/utils/cooldowns.js';

const cooldowns = new CooldownManager();

/** Receives every interaction: slash commands, Apps (right-click) commands, buttons, select menus and forms. */
export default defineEvent({
  name: Events.InteractionCreate,
  async execute(ctx, interaction) {
    if (
      interaction.isChatInputCommand() ||
      interaction.isMessageContextMenuCommand() ||
      interaction.isUserContextMenuCommand()
    ) {
      await routeCommand(interaction, ctx, cooldowns);
    } else if (
      interaction.isButton() ||
      interaction.isStringSelectMenu() ||
      interaction.isModalSubmit()
    ) {
      await routeComponent(interaction, ctx);
    }
  },
});
