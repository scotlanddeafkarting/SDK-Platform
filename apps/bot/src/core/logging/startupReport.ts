/**
 * Readable startup list for the terminal, in the same style as Cortana:
 *
 *   📦 Loading slash commands...
 *   ✅ Loaded: /ping from system/ping.ts
 *
 * Written straight to the terminal from the main thread, so emoji display
 * correctly in Windows PowerShell.
 */
import type { OnCommandLoaded } from '../loaders/commandLoader.js';

function write(line: string): void {
  process.stdout.write(`${line}\n`);
}

export const startupReport = {
  header(): void {
    write('\n📦 Loading slash commands...\n');
  },
  command: ((info) => {
    write(`✅ Loaded: ${info.label} from ${info.moduleName}/${info.file}`);
  }) satisfies OnCommandLoaded,
  /** Result of sending commands to Discord. */
  registered(labels: string[], result: 'updated' | 'unchanged'): void {
    if (result === 'unchanged') {
      write(`\n✅ Discord commands up to date (${labels.length})\n`);
      return;
    }
    write('\n📤 Registering commands with Discord...\n');
    for (const label of labels) write(`✅ Registered: ${label}`);
    write(`\n🔁 ${labels.length} commands registered\n`);
  },
  registerFailed(message: string): void {
    write(`\n❌ Could not register commands with Discord: ${message}\n`);
  },
  summary(commands: number, components: number, events: number): void {
    write(`\n🔁 ${commands} commands, ${components} buttons/forms, ${events} events ready\n`);
  },
};
