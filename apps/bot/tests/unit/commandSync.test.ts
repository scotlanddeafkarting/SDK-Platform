import { describe, expect, it, vi } from 'vitest';
import { MODULES_DIR } from '../../src/config/paths.js';
import {
  commandBody,
  commandLabel,
  commandsHash,
  syncCommands,
} from '../../src/core/commands/commandSync.js';
import { loadCommands } from '../../src/core/loaders/commandLoader.js';

describe('command sync', () => {
  it('labels slash and Apps commands', async () => {
    const commands = await loadCommands(MODULES_DIR);
    const labels = [...commands.values()].map(commandLabel);
    expect(labels).toContain('/warn');
    expect(labels).toContain('Apps → Member card');
  });

  it('gives the same fingerprint for the same commands', async () => {
    const commands = await loadCommands(MODULES_DIR);
    expect(commandsHash(commandBody(commands))).toBe(commandsHash(commandBody(commands)));
  });

  it('does nothing when commands have not changed', async () => {
    const commands = await loadCommands(MODULES_DIR);
    const saveHash = vi.fn(() => Promise.resolve());
    const result = await syncCommands({
      token: 'x',
      clientId: '1',
      guildId: '2',
      commands,
      storedHash: commandsHash(commandBody(commands)),
      saveHash,
    });
    expect(result).toBe('unchanged');
    expect(saveHash).not.toHaveBeenCalled();
  });
});
