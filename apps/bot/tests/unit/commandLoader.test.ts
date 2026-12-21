import { describe, expect, it } from 'vitest';
import { MODULES_DIR } from '../../src/config/paths.js';
import { loadCommands, loadComponents } from '../../src/core/loaders/commandLoader.js';
import { isLoadableFile } from '../../src/core/loaders/fileScan.js';

describe('command loader', () => {
  it('loads every command', async () => {
    const commands = await loadCommands(MODULES_DIR);
    expect([...commands.keys()].sort()).toEqual([
      'Delete & warn',
      'Member card',
      'Report message',
      'Report user',
      'View history',
      'about',
      'ban',
      'case',
      'config',
      'history',
      'kick',
      'nickname',
      'ping',
      'purge',
      'report',
      'rules',
      'setup',
      'timeout',
      'warn',
    ]);
  });

  it('loads every button and form handler', async () => {
    const components = await loadComponents(MODULES_DIR);
    expect([...components.keys()].sort()).toEqual([
      'automod.appeal',
      'automod.raid',
      'automod.untimeout',
      'mod.cardHistory',
      'mod.deleteWarn',
      'report.form',
      'report.panel',
      'report.status',
      'report.ticket',
      'sdkev',
      'welcome.agree',
      'welcome.nameForm',
      'welcome.role',
      'welcome.setName',
    ]);
  });

  it('produces valid Discord command JSON', async () => {
    const commands = await loadCommands(MODULES_DIR);
    for (const command of commands.values()) {
      const json = command.data.toJSON();
      if (!('description' in json)) {
        // Apps (right-click) command: a readable name, max 32 characters.
        expect(json.name.length).toBeLessThanOrEqual(32);
        continue;
      }
      expect(json.name).toMatch(/^[a-z0-9-]{1,32}$/);
      expect(json.description.length).toBeGreaterThan(0);
      expect(json.description.length).toBeLessThanOrEqual(100);
    }
  });

  it('skips modules that are switched off', async () => {
    const commands = await loadCommands(MODULES_DIR, () => false);
    expect(commands.size).toBe(0);
  });

  it('only loads source files, not tests or type definitions', () => {
    expect(isLoadableFile('ping.ts')).toBe(true);
    expect(isLoadableFile('ping.js')).toBe(true);
    expect(isLoadableFile('ping.d.ts')).toBe(false);
    expect(isLoadableFile('ping.test.ts')).toBe(false);
    expect(isLoadableFile('notes.md')).toBe(false);
  });
});
