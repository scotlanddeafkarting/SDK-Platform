/** Staff dashboard widgets. Pure data: safe for client and server. Permissions are re-checked on the server. */
import type { Permission } from './rbac';

export type WidgetSize = 'small' | 'wide';
export interface WidgetDef { id: string; title: string; permission: Permission }
export interface LayoutItem { id: string; size: WidgetSize }

export const WIDGETS = [
  { id: 'action', title: 'Action Centre', permission: 'members.read' },
  { id: 'members', title: 'Membership Overview', permission: 'members.read' },
  { id: 'apps', title: 'Pending applications', permission: 'members.approve' },
  { id: 'renew', title: 'Renewals', permission: 'members.read' },
  { id: 'enq', title: 'Contact enquiries', permission: 'members.read' },
  { id: 'sg', title: 'Safeguarding', permission: 'safeguarding.read' },
  { id: 'reports', title: 'Discord reports', permission: 'safeguarding.read' },
  { id: 'guardian', title: 'SDK Guardian', permission: 'platform.read' },
  { id: 'events', title: 'Race Control', permission: 'events.update' },
  { id: 'ann', title: 'Latest announcement', permission: 'staff.access' },
  { id: 'finance', title: 'Finance summary', permission: 'finance.read' },
  { id: 'board', title: 'Board', permission: 'governance.read' },
  { id: 'championships', title: 'Championship Overview', permission: 'championship.manage' },
  { id: 'calendar', title: 'Board Calendar', permission: 'governance.read' },
  { id: 'access', title: 'Your access', permission: 'staff.access' },
] as const satisfies readonly WidgetDef[];

export type WidgetId = (typeof WIDGETS)[number]['id'];
export const WIDGET_IDS = WIDGETS.map((w) => w.id) as string[];

export const DEFAULT_LAYOUT: LayoutItem[] = [
  { id: 'action', size: 'wide' }, { id: 'members', size: 'small' }, { id: 'apps', size: 'small' }, { id: 'enq', size: 'small' },
  { id: 'sg', size: 'small' }, { id: 'events', size: 'wide' }, { id: 'guardian', size: 'small' }, { id: 'board', size: 'small' },
  { id: 'finance', size: 'small' }, { id: 'access', size: 'small' },
  { id: 'championships', size: 'wide' }, { id: 'calendar', size: 'wide' },
];

const allowedIds = (perms: readonly string[]) => new Set<string>(WIDGETS.filter((w) => perms.includes(w.permission)).map((w) => w.id));

/** Saved layout (or default), with unknown/forbidden widgets and duplicates removed. */
export function cleanLayout(saved: LayoutItem[] | null | undefined, perms: readonly string[]): LayoutItem[] {
  const ok = allowedIds(perms);
  const seen = new Set<string>();
  const out: LayoutItem[] = [];
  for (const it of saved && saved.length ? saved : DEFAULT_LAYOUT) {
    if (!ok.has(it.id) || seen.has(it.id)) continue;
    seen.add(it.id);
    out.push({ id: it.id, size: it.size === 'wide' ? 'wide' : 'small' });
  }
  return out;
}