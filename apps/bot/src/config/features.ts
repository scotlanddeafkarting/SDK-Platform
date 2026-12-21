/**
 * Feature switches.
 *
 * Each module in src/modules/<name> is loaded only when it is switched on here.
 * Later phases add their modules to this list (switched off until ready).
 */
export const features = {
  /** Bot health and information commands (Phase 1). */
  system: true,
  /** Welcome message, set-your-name, rules agreement, notification roles (Phase 3, built early). */
  welcome: true,
  /** Warnings, timeouts, kick, ban, purge, case records (Phase 2A). */
  moderation: true,
  /** Log deleted and edited messages to #bot-audit-logs. */
  messageLog: true,
  /** Anti-spam, suspicious links, raid alerts (Phase 2B). */
  automod: true,
  /** Private reports from members: /report and Apps → Report message / Report user (Phase 2C). */
  reports: true,
  /** Event sign-up posts, Discord Events, reminders (website ↔ Guardian). */
  events: true,
} as const satisfies Record<string, boolean>;

export type FeatureName = keyof typeof features;

export function isFeatureEnabled(name: string): boolean {
  return (features as Record<string, boolean | undefined>)[name] === true;
}
