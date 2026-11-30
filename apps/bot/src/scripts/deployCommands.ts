/**
 * Registers SDK Guardian's slash and Apps commands with Discord — SDK's server only.
 *
 *   npm run deploy:commands            register / update all commands now
 *   npm run deploy:commands -- --clear remove all of the bot's server commands
 *
 * You normally do NOT need this: the bot registers changed commands itself
 * when it starts. Use it to force an update, or to clear the commands.
 */
import { loadEnv } from '../config/env.js';
import { loadGuildConfig } from '../config/guild.js';
import { MODULES_DIR } from '../config/paths.js';
import { commandBody, commandLabel, putGuildCommands } from '../core/commands/commandSync.js';
import { loadCommands } from '../core/loaders/commandLoader.js';

function write(line: string): void {
  process.stdout.write(`${line}\n`);
}

async function deploy(): Promise<void> {
  const env = loadEnv();
  const guild = loadGuildConfig(env.GUILD_CONFIG_PATH);
  const clear = process.argv.includes('--clear');

  const commands = await loadCommands(MODULES_DIR);
  const body = clear ? [] : commandBody(commands);
  await putGuildCommands({
    token: env.DISCORD_TOKEN,
    clientId: env.DISCORD_CLIENT_ID,
    guildId: guild.guildId,
    body,
  });

  if (clear) {
    write(`🧹 Removed all SDK Guardian commands from server ${guild.guildId}.`);
    return;
  }
  write('\n📤 Registering commands with Discord...\n');
  for (const command of commands.values()) write(`✅ Registered: ${commandLabel(command)}`);
  write(`\n🔁 ${body.length} commands registered in server ${guild.guildId}\n`);
}

deploy().catch((error: unknown) => {
  process.stderr.write(
    `❌ Command deployment failed:\n${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exit(1);
});
