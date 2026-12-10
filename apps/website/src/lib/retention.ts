import 'server-only';
import { connectDb } from './db';
import { AuditLog } from './models';

/**
 * Retention rules for the audit logs. Suggestions until the Board agrees a policy.
 * Protected entries are never removed by "Clear old entries" until they are older than 6 years.
 */
export const PROTECTED_PREFIXES = ['safeguarding.', 'membership.', 'role.', 'finance.', 'leadership.appointed', 'leadership.stepped_down', 'decision.', 'vote.', 'meeting.minutes_approved', 'audit.'];
export const PROTECTED_YEARS = 6;
export const WEBSITE_AGES = [24, 12, 6] as const; // months
export const DISCORD_AGES = [3, 12, 24] as const;

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const PROTECTED_RE = new RegExp(`^(${PROTECTED_PREFIXES.map(escape).join('|')})`);

export const monthsAgo = (m: number) => { const d = new Date(); d.setMonth(d.getMonth() - m); return d; };

/** Website audit entries that "Clear older than N months" would remove. */
export function websiteClearFilter(months: number) {
  const protectedCut = monthsAgo(PROTECTED_YEARS * 12);
  return { $or: [{ createdAt: { $lt: monthsAgo(months) }, action: { $not: PROTECTED_RE } }, { createdAt: { $lt: protectedCut } }] };
}

export async function countWebsiteClear(months: number): Promise<number> {
  await connectDb();
  return AuditLog.countDocuments(websiteClearFilter(months));
}

/** Kept-until label for one entry. */
export function keptUntil(action: string, createdAt: Date, defaultMonths = 24): { text: string; due: boolean } {
  const months = PROTECTED_RE.test(action) ? PROTECTED_YEARS * 12 : defaultMonths;
  const until = new Date(createdAt); until.setMonth(until.getMonth() + months);
  const label = until.toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'Europe/London' });
  return { text: PROTECTED_RE.test(action) ? `${label} (protected)` : label, due: until.getTime() < Date.now() };
}
