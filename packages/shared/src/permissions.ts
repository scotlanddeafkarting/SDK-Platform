/**
 * Permission levels and officer roles — shared by SDK Guardian and SDK API.
 *
 * A person's LEVEL comes from their Discord roles. Higher levels include
 * everything below them. OFFICES are extra responsibilities (Secretary,
 * Treasurer, Safeguarding Officer …) that unlock specific data, e.g. only the
 * Secretary and Chairperson can see addresses.
 *
 * Matches the SDK Organisational Structure:
 *  - Board of Trustees (5, voting): Chairperson, Treasurer and other Trustees
 *  - Non-trustee officers (no voting): Secretary, Social Media Officer, Team Managers …
 *
 * Junior membership is NOT a lower level: Junior Members are Members, with
 * extra safeguards checked separately using `isJunior`.
 */
import type { GuildConfig } from './guild.js';

export enum PermissionLevel {
  /** Anyone in the server, including people who have not agreed to the rules. */
  Everyone = 0,
  /** Agreed to the rules (Guest role). */
  Guest = 1,
  /** SDK Member or SDK Junior Member. */
  Member = 2,
  /** Volunteer — SDK's moderators. */
  Volunteer = 3,
  /** Non-trustee officers, e.g. Secretary. No access to Trustee-only areas. */
  Officer = 4,
  /** Board of Trustees (includes Chairperson and Treasurer). */
  Trustee = 5,
  /** Admins and SDK Founder (and the server owner). */
  Admin = 6,
}

export const PERMISSION_LEVEL_NAMES: Record<PermissionLevel, string> = {
  [PermissionLevel.Everyone]: 'Everyone',
  [PermissionLevel.Guest]: 'Guest',
  [PermissionLevel.Member]: 'SDK Member',
  [PermissionLevel.Volunteer]: 'Volunteer',
  [PermissionLevel.Officer]: 'Officer',
  [PermissionLevel.Trustee]: 'Trustee',
  [PermissionLevel.Admin]: 'Admin',
};

export const OFFICES = [
  'chairperson',
  'secretary',
  'treasurer',
  'fixturesEventsOfficer',
  'safeguardingOfficer',
  'mensTeamCaptain',
  'womensTeamCaptain',
  'mensTeamManager',
  'womensTeamManager',
  'socialMediaOfficer',
] as const;

export type Office = (typeof OFFICES)[number];

export interface MemberIdentity {
  /** IDs of every role the person has. */
  roleIds: ReadonlySet<string>;
  /** True if the person owns the Discord server. */
  isServerOwner: boolean;
}

export interface MemberAccess {
  level: PermissionLevel;
  offices: Office[];
  isJunior: boolean;
}

type Roles = GuildConfig['roles'];

function roleIdForOffice(office: Office, roles: Roles): string {
  switch (office) {
    case 'chairperson':
    case 'secretary':
    case 'treasurer':
      return roles[office];
    default:
      return roles.offices[office];
  }
}

/** Which officer roles a person holds. Empty role IDs never match. */
export function getOffices(member: MemberIdentity, roles: Roles): Office[] {
  return OFFICES.filter((office) => {
    const roleId = roleIdForOffice(office, roles);
    return roleId !== '' && member.roleIds.has(roleId);
  });
}

/** Work out a person's permission level. Pure function, easy to test. */
export function getPermissionLevel(member: MemberIdentity, roles: Roles): PermissionLevel {
  const has = (roleId: string): boolean => roleId !== '' && member.roleIds.has(roleId);

  if (member.isServerOwner || has(roles.admins) || has(roles.sdkFounder)) {
    return PermissionLevel.Admin;
  }
  // Trustees vote. Chairperson and Treasurer are Trustees; the Secretary is not.
  if (has(roles.trustees) || has(roles.chairperson) || has(roles.treasurer)) {
    return PermissionLevel.Trustee;
  }
  if (getOffices(member, roles).length > 0) return PermissionLevel.Officer;
  if (has(roles.volunteer)) return PermissionLevel.Volunteer;
  if (has(roles.sdkMember) || has(roles.sdkJuniorMember)) return PermissionLevel.Member;
  if (has(roles.guest)) return PermissionLevel.Guest;
  return PermissionLevel.Everyone;
}

export function isJuniorMember(member: MemberIdentity, roles: Roles): boolean {
  return member.roleIds.has(roles.sdkJuniorMember);
}

/** Everything about what a person may do. */
export function getMemberAccess(member: MemberIdentity, roles: Roles): MemberAccess {
  return {
    level: getPermissionLevel(member, roles),
    offices: getOffices(member, roles),
    isJunior: isJuniorMember(member, roles),
  };
}

/** True if the person holds at least one of the given offices. */
export function hasOffice(access: Pick<MemberAccess, 'offices'>, ...offices: Office[]): boolean {
  return offices.some((office) => access.offices.includes(office));
}
