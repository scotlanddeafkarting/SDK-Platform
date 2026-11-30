import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  GuildConfigError,
  listConfiguredIds,
  parseGuildConfig,
  findChannel,
  resolveChannelPath,
} from '../../src/config/guild.js';
import { makeGuildConfig } from '../helpers/fixtures.js';

describe('guild config', () => {
  it('accepts a complete config', () => {
    const config = makeGuildConfig();
    expect(config.guildId).toMatch(/^\d{17,20}$/);
  });

  it('rejects a badly formatted ID and names the exact key', () => {
    const config = makeGuildConfig() as unknown as { roles: Record<string, unknown> };
    config.roles.volunteer = '12345';
    expect(() => parseGuildConfig(config)).toThrow(/roles\.volunteer/);
  });

  it('rejects a missing required club role', () => {
    const config = makeGuildConfig() as unknown as { roles: Record<string, unknown> };
    delete config.roles.guest;
    expect(() => parseGuildConfig(config)).toThrow(GuildConfigError);
  });

  it('allows empty channel IDs (not set up yet)', () => {
    const raw = JSON.parse(JSON.stringify(makeGuildConfig())) as {
      channels: { sdkInformation: { posters: string } };
    };
    raw.channels.sdkInformation.posters = '';
    expect(findChannel(parseGuildConfig(raw), 'posters')).toBe('');
  });

  it('rejects a notification that points at an unknown channel', () => {
    const raw = JSON.parse(JSON.stringify(makeGuildConfig())) as {
      notifications: Record<string, string>;
    };
    raw.notifications.sdkNews = 'sdkInformation.doesNotExist';
    expect(() => parseGuildConfig(raw)).toThrow(/notifications\.sdkNews/);
  });

  it('resolves channel paths', () => {
    const config = makeGuildConfig();
    expect(resolveChannelPath(config.channels, 'sdkInformation.announcement')).toBe(
      findChannel(config, 'announcement'),
    );
    expect(resolveChannelPath(config.channels, 'nope.nothing')).toBeUndefined();
  });

  it('finds channels by name in any category', () => {
    const config = makeGuildConfig();
    expect(findChannel(config, 'sdkRules')).toMatch(/^\d{17,20}$/);
    expect(findChannel(config, 'botAuditLogs')).toBe(config.channels.sdkOfficers?.botAuditLogs);
    expect(findChannel(config, 'doesNotExist')).toBe('');
  });

  it('accepts any category names', () => {
    const raw = JSON.parse(JSON.stringify(makeGuildConfig())) as {
      channels: Record<string, Record<string, string>>;
    };
    raw.channels.myNewCategory = { brandNewChannel: '' };
    expect(() => parseGuildConfig(raw)).not.toThrow();
  });

  it('rejects the same channel name in two categories', () => {
    const raw = JSON.parse(JSON.stringify(makeGuildConfig())) as {
      channels: Record<string, Record<string, string>>;
    };
    raw.channels.extra = { welcome: '' };
    expect(() => parseGuildConfig(raw)).toThrow(/channels\.extra\.welcome/);
  });

  it('rejects an unknown private category', () => {
    const raw = JSON.parse(JSON.stringify(makeGuildConfig())) as { privateCategories: string[] };
    raw.privateCategories = ['nope'];
    expect(() => parseGuildConfig(raw)).toThrow(/privateCategories/);
  });

  it('lists every channel and role', () => {
    const { channels, roles } = listConfiguredIds(makeGuildConfig());
    expect(channels.length).toBeGreaterThanOrEqual(30);
    expect(roles.some((role) => role.name === 'selfAssign.sdkNews')).toBe(true);
  });

  // Checks your real config file, when it exists (it is not on GitHub).
  it.runIf(existsSync('config/guild.json'))('the real config/guild.json is valid', () => {
    const raw: unknown = JSON.parse(readFileSync('config/guild.json', 'utf8'));
    expect(() => parseGuildConfig(raw)).not.toThrow();
  });
});
