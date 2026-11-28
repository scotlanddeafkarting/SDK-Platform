/**
 * SDK API settings the Board may want to change.
 */
import { PermissionLevel } from '@sdk/shared/permissions';

export interface ApiSettings {
  /** How long a login lasts (hours). */
  readonly sessionHours: number;
  /** How often a logged-in person's Discord roles are re-checked (minutes). */
  readonly rolesRefreshMinutes: number;
  /** Lowest level that may log in at all (Guest = has agreed to the rules). */
  readonly minLoginLevel: PermissionLevel;
  /** Audit entries are deleted automatically after this many days. Board to confirm. */
  readonly auditRetentionDays: number;
  /** General limit per address per minute. */
  readonly rateLimitPerMinute: number;
  /** Login limit per address per minute. */
  readonly loginRateLimitPerMinute: number;
}

export const settings: ApiSettings = {
  sessionHours: 8,
  rolesRefreshMinutes: 5,
  minLoginLevel: PermissionLevel.Guest,
  auditRetentionDays: 730,
  rateLimitPerMinute: 120,
  loginRateLimitPerMinute: 10,
};
