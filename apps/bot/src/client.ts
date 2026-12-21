/**
 * Creates the Discord client.
 *
 * Intents (what the bot is told about):
 * - Guilds: servers, channels, roles
 * - GuildMembers: members joining (welcome message). PRIVILEGED — must also be
 *   switched on in the Developer Portal → Bot → "Server Members Intent".
 * - GuildMessages + MessageContent: message log (deleted/edited messages).
 *   MessageContent is PRIVILEGED — switch on "Message Content Intent" too.
 */
import { Client, GatewayIntentBits, Options, Partials } from 'discord.js';

export function createClient(): Client {
  return new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMembers,
      GatewayIntentBits.GuildMessages,
      GatewayIntentBits.MessageContent,
      // Events made with Discord's own "Create Event" are copied to the website.
      GatewayIntentBits.GuildScheduledEvents,
    ],
    // Receive "member left" even for members not in the bot's memory (e.g. after a restart).
    // Also receive deletes/edits of messages sent before the bot started.
    partials: [Partials.GuildMember, Partials.Message, Partials.Channel],
    // Never ping anyone unless a message explicitly allows it.
    allowedMentions: { parse: [], repliedUser: false },
    makeCache: Options.cacheWithLimits({
      ...Options.DefaultMakeCacheSettings,
      // Recent messages per channel kept in memory, so deleted text can be logged.
      MessageManager: 200,
    }),
  });
}
