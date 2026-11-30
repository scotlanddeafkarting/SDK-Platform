/**
 * Opt-in notification roles offered in #choose-your-roles.
 */
import type { GuildConfig } from '../../config/guild.js';
import { PermissionLevel } from '../../core/permissions/levels.js';

export type SelfAssignKey = keyof GuildConfig['roles']['selfAssign'];

export interface SelfAssignRole {
  key: SelfAssignKey;
  label: string;
  emoji: string;
  description: string;
  /** Who may pick this role. */
  minLevel: PermissionLevel;
}

export const SELF_ASSIGN_ROLES: readonly SelfAssignRole[] = [
  {
    key: 'sdkNews',
    label: 'SDK News',
    emoji: '📢',
    description: 'Club news and updates in {channel:announcement}',
    minLevel: PermissionLevel.Guest,
  },
  {
    key: 'agmMeetings',
    label: 'AGM / General Meeting',
    emoji: '🗳️',
    description: 'AGM and General Meeting dates, agendas and reminders in {channel:announcement}',
    minLevel: PermissionLevel.Guest,
  },
  {
    key: 'practiceSessions',
    label: 'Practice Sessions',
    emoji: '⏱️',
    description: 'Practice session dates, to see who is up for it (members and non-members)',
    minLevel: PermissionLevel.Guest,
  },
];

export function findSelfAssignRole(key: string): SelfAssignRole | undefined {
  return SELF_ASSIGN_ROLES.find((role) => role.key === key);
}
