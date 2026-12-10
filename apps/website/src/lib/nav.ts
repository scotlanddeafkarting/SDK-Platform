import { STAFF_SECTIONS, type Permission } from './rbac';

/** Member menu, grouped. `also` = tab routes that highlight the same item. */
export const MEMBER_NAV: { href: string; label: string; icon: string; group: string; also?: string[] }[] = [
  { href: '/portal', label: 'Dashboard', icon: 'LayoutDashboard', group: '' },
  { href: '/portal/profile', label: 'My Profile', icon: 'UserRound', group: 'My SDK' },
  { href: '/portal/membership', label: 'My Membership', icon: 'IdCard', group: 'My SDK', also: ['/portal/card', '/portal/discipline'] },
  { href: '/portal/payments', label: 'Payments', icon: 'CreditCard', group: 'My SDK' },
  { href: '/portal/documents', label: 'Documents & Policies', icon: 'FileText', group: 'My SDK' },
  { href: '/portal/events', label: 'Events & Bookings', icon: 'CalendarDays', group: 'Racing', also: ['/portal/registration'] },
  { href: '/portal/results', label: 'Results & Statistics', icon: 'Timer', group: 'Racing', also: ['/portal/statistics'] },
  { href: '/portal/championship', label: 'Championships', icon: 'Trophy', group: 'Racing' },
  { href: '/portal/team', label: 'My Team', icon: 'Shield', group: 'Racing' },
  { href: '/portal/notifications', label: 'Notifications', icon: 'Bell', group: 'Account' },
  { href: '/portal/settings', label: 'Settings', icon: 'Settings', group: 'Account' },
];
/** Pages a signed-in person without active membership may open. */
export const GUEST_PORTAL = ['/portal', '/portal/profile', '/portal/membership', '/portal/settings'];

export function staffNav(permissions: Permission[]) {
  return STAFF_SECTIONS.filter((s) => permissions.includes(s.permission) && (!('anyOf' in s) || s.anyOf.some((p) => permissions.includes(p)))).map((s) => ({
    href: s.slug ? `/staff/${s.slug}` : '/staff',
    label: s.label,
    icon: s.icon,
    group: s.group as string,
    also: 'also' in s ? [...s.also] : undefined,
  }));
}
