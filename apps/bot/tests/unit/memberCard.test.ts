import { describe, expect, it } from 'vitest';
import { COLOURS } from '../../src/config/constants.js';
import {
  buildMemberCard,
  cardColour,
  clubRole,
  officerRoles,
  type MemberCardData,
} from '../../src/modules/moderation/services/memberCard.js';
import { makeGuildConfig } from '../helpers/fixtures.js';

const roles = makeGuildConfig().roles;
const NOW = new Date('2027-12-01T12:00:00Z');

function data(overrides: Partial<MemberCardData> = {}): MemberCardData {
  return {
    displayName: 'Jamie Mackenzie',
    username: 'jamie.mck',
    userId: '1171066505885253632',
    avatarUrl: 'https://cdn.discordapp.com/embed/avatars/0.png',
    roleIds: new Set([roles.sdkMember]),
    joinedAt: new Date('2027-02-02'),
    accountCreatedAt: new Date('2021-06-05'),
    timedOutUntil: null,
    rulesAgreed: { version: 3, at: new Date('2027-02-02') },
    activeWarnings: 0,
    totalCases: 0,
    openReports: 0,
    ...overrides,
  };
}

describe('member card', () => {
  it('names the club role, juniors first', () => {
    expect(clubRole(roles, new Set([roles.sdkMember]))).toBe('SDK Member');
    expect(clubRole(roles, new Set([roles.sdkJuniorMember, roles.sdkMember]))).toContain('Junior');
    expect(clubRole(roles, new Set([roles.guest]))).toBe('Guest');
    expect(clubRole(roles, new Set())).toContain('None yet');
  });

  it('lists officer roles', () => {
    expect(
      officerRoles(roles, new Set([roles.secretary, roles.offices.safeguardingOfficer])),
    ).toEqual(['Secretary', 'Safeguarding Officer']);
  });

  it('picks the colour bar', () => {
    expect(cardColour(data(), roles, NOW)).toBe(COLOURS.brand);
    expect(cardColour(data({ roleIds: new Set([roles.guest]) }), roles, NOW)).toBe(COLOURS.neutral);
    expect(cardColour(data({ activeWarnings: 1 }), roles, NOW)).toBe(COLOURS.warning);
    expect(cardColour(data({ timedOutUntil: new Date('2027-12-02') }), roles, NOW)).toBe(
      COLOURS.error,
    );
  });

  it('shows the Junior notice and never private details', () => {
    const json = JSON.stringify(
      buildMemberCard(data({ roleIds: new Set([roles.sdkJuniorMember]) }), roles, NOW).toJSON(),
    );
    expect(json).toContain('Junior member (14–17)');
    expect(json.toLowerCase()).not.toMatch(/address|email|phone|birth|medical/);
  });
});
