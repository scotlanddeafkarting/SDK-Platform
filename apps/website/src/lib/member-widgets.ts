/** Member dashboard widgets. Pure data. `members` = Active Members only (checked on the server). */
import type { LayoutItem } from './dashboard-widgets';

export const MEMBER_WIDGETS = [
  { id: 'todo', title: 'To do', members: false },
  { id: 'membership', title: 'My Membership', members: false },
  { id: 'card', title: 'Digital Membership Card', members: true },
  { id: 'events', title: 'Upcoming Events', members: true },
  { id: 'results', title: 'My Recent Results', members: true },
  { id: 'champ', title: 'Championship', members: true },
  { id: 'team', title: 'My Team', members: true },
  { id: 'ann', title: 'Latest News', members: false },
  { id: 'pay', title: 'Payments', members: true },
  { id: 'profile', title: 'My Profile', members: false },
] as const;

export const MEMBER_DEFAULT: LayoutItem[] = [
  { id: 'todo', size: 'wide' }, { id: 'membership', size: 'small' }, { id: 'card', size: 'small' },
  { id: 'events', size: 'wide' }, { id: 'results', size: 'small' }, { id: 'champ', size: 'small' }, { id: 'ann', size: 'wide' },
];

export function cleanMemberLayout(saved: LayoutItem[] | null | undefined, active: boolean): LayoutItem[] {
  const ok = new Set<string>(MEMBER_WIDGETS.filter((w) => active || !w.members).map((w) => w.id));
  const seen = new Set<string>();
  const out: LayoutItem[] = [];
  for (const it of saved && saved.length ? saved : MEMBER_DEFAULT) {
    if (!ok.has(it.id) || seen.has(it.id)) continue;
    seen.add(it.id);
    out.push({ id: it.id, size: it.size === 'wide' ? 'wide' : 'small' });
  }
  return out;
}
