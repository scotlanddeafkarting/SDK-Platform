import { describe, expect, it } from 'vitest';
import { customId, parseCustomId } from '../../src/core/types/Component.js';
import { CooldownManager } from '../../src/core/utils/cooldowns.js';
import { SELF_ASSIGN_ROLES } from '../../src/modules/welcome/roles.js';
import { PermissionLevel } from '../../src/core/permissions/levels.js';
import { makeGuildConfig } from '../helpers/fixtures.js';

describe('custom IDs', () => {
  it('round-trips prefix and arguments', () => {
    expect(parseCustomId(customId('welcome.role', 'sdkNews'))).toEqual({
      prefix: 'welcome.role',
      args: ['sdkNews'],
    });
  });

  it('refuses IDs over 100 characters', () => {
    expect(() => customId('x', 'y'.repeat(100))).toThrow();
  });
});

describe('notification roles', () => {
  it('match the role keys in guild.json', () => {
    const keys = Object.keys(makeGuildConfig().roles.selfAssign).sort();
    expect(SELF_ASSIGN_ROLES.map((r) => r.key).sort()).toEqual(keys);
  });

  it('are open to everyone who has agreed to the rules (Guest and above)', () => {
    expect(SELF_ASSIGN_ROLES.every((r) => r.minLevel === PermissionLevel.Guest)).toBe(true);
  });
});

describe('CooldownManager.remaining / record', () => {
  it('only starts the cooldown when recorded', () => {
    let now = 0;
    const cooldowns = new CooldownManager(() => now);
    expect(cooldowns.remaining('u', 'name', 600)).toBe(0);
    cooldowns.record('u', 'name');
    now = 60_000;
    expect(cooldowns.remaining('u', 'name', 600)).toBe(540);
    now = 600_000;
    expect(cooldowns.remaining('u', 'name', 600)).toBe(0);
  });
});
