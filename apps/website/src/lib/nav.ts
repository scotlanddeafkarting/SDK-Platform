import { STAFF_SECTIONS, type Permission } from './rbac';

export const MEMBER_NAV = [
  { href: '/portal', label: 'Dashboard Overview', icon: 'LayoutDashboard' },
  { href: '/portal/profile', label: 'My Profile', icon: 'UserRound' },
  { href: '/portal/membership', label: 'My Membership', icon: 'ClipboardList' },
  { href: '/portal/card', label: 'Digital Membership Card', icon: 'IdCard' },
  { href: '/portal/events', label: 'Upcoming Events', icon: 'CalendarDays' },
  { href: '/portal/registration', label: 'Race Registration', icon: 'Flag' },
  { href: '/portal/results', label: 'My Race Results', icon: 'Timer' },
  { href: '/portal/statistics', label: 'My Statistics', icon: 'BarChart3' },
  { href: '/portal/championship', label: 'Championship Standings', icon: 'Trophy' },
  { href: '/portal/team', label: 'My Team', icon: 'Shield' },
  { href: '/portal/discipline', label: 'Discipline', icon: 'ShieldCheck' },
  { href: '/portal/payments', label: 'My Payments', icon: 'CreditCard' },
  { href: '/portal/documents', label: 'Documents & Policies', icon: 'FileText' },
  { href: '/portal/notifications', label: 'Notifications', icon: 'Bell' },
  { href: '/portal/settings', label: 'Settings', icon: 'Settings' },
];

export function staffNav(permissions: Permission[]) {
  return STAFF_SECTIONS.filter((s) => permissions.includes(s.permission) && (!('anyOf' in s) || s.anyOf.some((p) => permissions.includes(p)))).map((s) => ({
    href: s.slug ? `/staff/${s.slug}` : '/staff',
    label: s.label,
    icon: s.icon,
    group: s.group as string,
    also: 'also' in s ? [...s.also] : undefined,
  }));
}
