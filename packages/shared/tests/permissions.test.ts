import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseGuildConfig, type GuildConfig } from '../src/guild.js';
import {
  getMemberAccess,
  getPermissionLevel,
  hasOffice,
  PermissionLevel,
} from '../src/permissions.js';

const id = (n: number): string => `1000000000000000${String(n).padStart(3, '0')}`;

/** Valid config built from the bot's guild.example.json, blanks filled with fake IDs. */
function makeRoles(): GuildConfig['roles'] {
  const example = JSON.parse(
    readFileSync(new URL('../../../apps/bot/config/guild.example.json', import.meta.url), 'utf8'),
  ) as { roles: Record<string, unknown> } & Record<string, unknown>;
  let n = 1;
  const fill = (value: unknown): unknown => {
    if (typeof value === 'string') return value === '' ? id(n++) : value;
    if (Array.isArray(value)) return value;
    if (typeof value === 'object' && value !== null) {
      return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, fill(v)]));
    }
    return value;
  };
  const filled = fill({ ...example, notifications: {} }) as Record<string, unknown> & {
    roles: Record<string, unknown>;
  };
  // Only two officer roles exist; the others are "not set up yet".
  filled.roles.offices = { fixturesEventsOfficer: id(500), safeguardingOfficer: id(501) };
  return parseGuildConfig(filled).roles;
}

const roles = makeRoles();
const who = (ids: string[], isServerOwner = false) => ({ roleIds: new Set(ids), isServerOwner });

describe('permission levels (SDK organisational structure)', () => {
  it('treats the Secretary as an Officer, NOT a Trustee', () => {
    expect(getPermissionLevel(who([roles.secretary]), roles)).toBe(PermissionLevel.Officer);
  });

  it('treats Chairperson, Treasurer and Trustees as Trustees', () => {
    for (const r of [roles.chairperson, roles.treasurer, roles.trustees]) {
      expect(getPermissionLevel(who([r]), roles)).toBe(PermissionLevel.Trustee);
    }
  });

  it('gives officer roles Officer level', () => {
    expect(getPermissionLevel(who([roles.offices.fixturesEventsOfficer]), roles)).toBe(
      PermissionLevel.Officer,
    );
  });

  it('keeps Trustee level for a Trustee who is also an officer', () => {
    const access = getMemberAccess(who([roles.trustees, roles.offices.safeguardingOfficer]), roles);
    expect(access.level).toBe(PermissionLevel.Trustee);
    expect(hasOffice(access, 'safeguardingOfficer')).toBe(true);
  });

  it('never matches an office whose role is not set up yet', () => {
    expect(getMemberAccess(who(['']), roles).offices).toEqual([]);
    expect(roles.offices.socialMediaOfficer).toBe('');
  });

  it('marks junior members', () => {
    const access = getMemberAccess(who([roles.sdkJuniorMember]), roles);
    expect(access).toMatchObject({ level: PermissionLevel.Member, isJunior: true });
  });

  it('treats the server owner as Admin', () => {
    expect(getPermissionLevel(who([], true), roles)).toBe(PermissionLevel.Admin);
  });
});
