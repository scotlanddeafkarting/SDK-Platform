/**
 * Role-based access control (RBAC) — definitions.
 *
 * - PERMISSIONS are small, specific rights ("members.approve").
 * - ROLES are named bundles of permissions. One account can hold many roles.
 * - Default roles are written to MongoDB the first time the site runs.
 *   After that, MongoDB is the source of truth, so roles are configurable
 *   without changing code. Discord role names NEVER grant website rights.
 */
export const PERMISSIONS = [
  'portal.access',
  'staff.access',
  'members.read',
  'members.create',
  'members.update',
  'members.approve',
  'members.suspend',
  'membership.manage',
  'staff.manage',
  'permissions.manage',
  'governance.read',
  'governance.vote',
  'meetings.manage',
  'finance.read',
  'finance.manage',
  'finance.events.read',
  'events.create',
  'events.update',
  'events.publish',
  'races.manage',
  'results.publish',
  'teams.manage',
  'championship.manage',
  'documents.manage',
  'announcements.manage',
  'website.manage',
  'safeguarding.read',
  'safeguarding.manage',
  'moderation.manage',
  'platform.read',
  'audit.read',
  'audit.manage',
  'system.configure',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export type RoleCategory = 'technical' | 'governance' | 'officer' | 'racing' | 'membership';

export interface RoleDefinition {
  key: string;
  name: string;
  category: RoleCategory;
  description: string;
  permissions: Permission[];
}

const ALL = [...PERMISSIONS];

export const DEFAULT_ROLES: RoleDefinition[] = [
  {
    key: 'platform_admin',
    name: 'Platform Administrator',
    category: 'technical',
    description: 'Technical administration of the SDK Platform. Not a governance role.',
    permissions: ALL.filter((p) => !['governance.vote', 'finance.read', 'finance.manage', 'finance.events.read'].includes(p)),
  },
  {
    key: 'chairperson',
    name: 'Chairperson',
    category: 'governance',
    description: 'Chairs the Board of Trustees. Also Deputy Safeguarding Lead.',
    permissions: [
      'portal.access',
      'staff.access',
      'members.read',
      'members.approve',
      'safeguarding.read',
      'safeguarding.manage',
      'governance.read',
      'governance.vote',
      'meetings.manage',
      'finance.read',
      'announcements.manage',
      'documents.manage',
      'audit.read',
      'platform.read',
    ],
  },
  {
    key: 'trustee',
    name: 'Board of Trustees',
    category: 'governance',
    description: 'Voting member of the Board of Trustees.',
    permissions: ['portal.access', 'staff.access', 'members.read', 'governance.read', 'governance.vote', 'finance.read'],
  },
  {
    key: 'treasurer',
    name: 'Treasurer',
    category: 'governance',
    description: 'Trustee responsible for finances.',
    permissions: ['portal.access', 'staff.access', 'members.read', 'governance.read', 'governance.vote', 'finance.read', 'finance.manage', 'membership.manage'],
  },
  {
    key: 'secretary',
    name: 'Secretary',
    category: 'officer',
    description: 'Non-trustee officer. Minutes, records and membership administration. No voting rights.',
    permissions: [
      'portal.access',
      'staff.access',
      'members.read',
      'members.update',
      'membership.manage',
      'governance.read',
      'meetings.manage',
      'documents.manage',
      'announcements.manage',
    ],
  },
  {
    key: 'fixture_event_officer',
    name: 'Fixture & Event Officer',
    category: 'officer',
    description: 'Organises fixtures, events and race days.',
    permissions: [
      'finance.events.read',
      'portal.access',
      'staff.access',
      'events.create',
      'events.update',
      'events.publish',
      'races.manage',
      'results.publish',
      'championship.manage',
      'announcements.manage',
    ],
  },
  {
    key: 'safeguarding_officer',
    name: 'Safeguarding Officer',
    category: 'officer',
    description: 'Safeguarding lead, including junior members.',
    permissions: ['portal.access', 'staff.access', 'members.read', 'safeguarding.read', 'safeguarding.manage', 'moderation.manage'],
  },
  {
    key: 'team_captain',
    name: 'Team Captain',
    category: 'racing',
    description: 'Captains a racing team.',
    permissions: ['portal.access', 'staff.access', 'teams.manage'],
  },
  {
    key: 'sdk_member',
    name: 'SDK Member',
    category: 'membership',
    description: 'Approved adult member (18+).',
    permissions: ['portal.access'],
  },
  {
    key: 'junior_member',
    name: 'Junior SDK Member',
    category: 'membership',
    description: 'Approved junior member (14–17). Extra safeguards apply.',
    permissions: ['portal.access'],
  },
  {
    key: 'guest',
    name: 'Guest',
    category: 'membership',
    description: 'Signed in with Discord. Not yet an approved member.',
    permissions: ['portal.access'],
  },
];

/** Staff dashboard sections and the permission each one needs. */
export const STAFF_GROUPS = ['', 'Members', 'Support & Safeguarding', 'Governance', 'Racing', 'Finance', 'Communications', 'System'] as const;
export type StaffGroup = (typeof STAFF_GROUPS)[number];

/**
 * Staff menu. `permission` must be held; `anyOf` (if set) needs at least one more.
 * `also` = other routes that belong to this item (tabs), so the menu highlights correctly.
 * Every page still checks its own permission on the server.
 */
export const STAFF_SECTIONS = [
  { slug: '', label: 'Dashboard', group: '', permission: 'staff.access', icon: 'LayoutDashboard' },
  {
    slug: 'members',
    label: 'Members List',
    group: 'Members',
    permission: 'staff.access',
    anyOf: ['members.read', 'members.approve'],
    also: ['/staff/applications'],
    icon: 'Users',
  },
  { slug: 'enquiries', label: 'Tickets', group: 'Support & Safeguarding', permission: 'members.read', icon: 'Mail' },
  {
    slug: 'reports',
    label: 'Discord Reports',
    group: 'Support & Safeguarding',
    permission: 'staff.access',
    anyOf: ['safeguarding.read', 'moderation.manage'],
    also: ['/staff/guardian'],
    icon: 'Flag',
  },
  { slug: 'safeguarding', label: 'Safeguarding Reports', group: 'Support & Safeguarding', permission: 'safeguarding.read', icon: 'Shield' },
  {
    slug: 'leadership',
    label: 'Leadership & Governance',
    group: 'Governance',
    permission: 'staff.access',
    anyOf: ['staff.manage', 'governance.read', 'website.manage'],
    also: ['/staff/board', '/staff/management', '/staff/staff'],
    icon: 'Landmark',
  },
  { slug: 'meetings', label: 'Meetings & Decisions', group: 'Governance', permission: 'governance.read', also: ['/staff/voting'], icon: 'NotebookPen' },
  { slug: 'documents', label: 'Documents & Policies', group: 'Governance', permission: 'documents.manage', icon: 'FileText' },
  // The Safeguarding Officer sees Events too, to confirm junior places.
  { slug: 'events', label: 'Events', group: 'Racing', permission: 'staff.access', anyOf: ['events.update', 'safeguarding.manage'], icon: 'CalendarDays' },
  {
    slug: 'drivers',
    label: 'Drivers & Teams',
    group: 'Racing',
    permission: 'staff.access',
    anyOf: ['races.manage', 'teams.manage'],
    also: ['/staff/teams'],
    icon: 'Gauge',
  },
  { slug: 'championship', label: 'Championships', group: 'Racing', permission: 'championship.manage', icon: 'Trophy' },
  { slug: 'finance', label: 'Finance Management', group: 'Finance', permission: 'finance.read', icon: 'PoundSterling' },
  { slug: 'event-payments', label: 'Event Payments', group: 'Finance', permission: 'finance.events.read', icon: 'CreditCard' },
  { slug: 'announcements', label: 'Announcements', group: 'Communications', permission: 'announcements.manage', icon: 'Megaphone' },
  { slug: 'content', label: 'Website Content', group: 'Communications', permission: 'website.manage', icon: 'Globe' },
  { slug: 'roles', label: 'Roles & Permissions', group: 'System', permission: 'permissions.manage', icon: 'KeyRound' },
  { slug: 'platform', label: 'Platform Status', group: 'System', permission: 'platform.read', icon: 'Server' },
  { slug: 'audit', label: 'Audit Log', group: 'System', permission: 'audit.read', icon: 'ScrollText' },
  { slug: 'settings', label: 'Settings', group: 'System', permission: 'system.configure', icon: 'Settings' },
] as const satisfies readonly {
  slug: string;
  label: string;
  group: StaffGroup;
  permission: Permission;
  anyOf?: readonly Permission[];
  also?: readonly string[];
  icon: string;
}[];

export type StaffSlug = (typeof STAFF_SECTIONS)[number]['slug'];

export const MEMBERSHIP_STATUSES = [
  'guest',
  'application_incomplete',
  'application_submitted',
  'under_review',
  'awaiting_payment',
  'active',
  'expired',
  'suspended',
  'rejected',
  'cancelled',
] as const;
export type MembershipStatus = (typeof MEMBERSHIP_STATUSES)[number];

export const MEMBERSHIP_STATUS_LABELS: Record<MembershipStatus, string> = {
  guest: 'Guest',
  application_incomplete: 'Application Incomplete',
  application_submitted: 'Application Submitted',
  under_review: 'Under Review',
  awaiting_payment: 'Awaiting Payment',
  active: 'Active Member',
  expired: 'Expired',
  suspended: 'Suspended',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
};
