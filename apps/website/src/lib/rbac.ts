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
    description: 'Chairs the Board of Trustees.',
    permissions: ['portal.access', 'staff.access', 'members.read', 'members.approve', 'governance.read', 'governance.vote', 'meetings.manage', 'finance.read', 'announcements.manage', 'documents.manage', 'audit.read', 'platform.read'],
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
    permissions: ['portal.access', 'staff.access', 'members.read', 'members.update', 'membership.manage', 'governance.read', 'meetings.manage', 'documents.manage', 'announcements.manage'],
  },
  {
    key: 'fixture_event_officer',
    name: 'Fixture & Event Officer',
    category: 'officer',
    description: 'Organises fixtures, events and race days.',
    permissions: ['finance.events.read', 'portal.access', 'staff.access', 'events.create', 'events.update', 'events.publish', 'races.manage', 'results.publish', 'championship.manage', 'announcements.manage'],
  },
  {
    key: 'safeguarding_officer',
    name: 'Safeguarding Officer',
    category: 'officer',
    description: 'Safeguarding lead, including junior members.',
    permissions: ['portal.access', 'staff.access', 'members.read', 'safeguarding.read', 'safeguarding.manage', 'moderation.manage'],
  },
  {
    key: 'deputy_safeguarding_lead',
    name: 'Deputy Safeguarding Lead',
    category: 'officer',
    description: 'Deputises for the Designated Safeguarding Lead (currently the Chairperson).',
    permissions: ['portal.access', 'staff.access', 'members.read', 'safeguarding.read', 'safeguarding.manage'],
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
export const STAFF_SECTIONS = [
  { slug: '', label: 'Overview', permission: 'staff.access', icon: 'LayoutDashboard' },
  { slug: 'applications', label: 'Membership Applications', permission: 'members.approve', icon: 'ClipboardCheck' },
  { slug: 'members', label: 'Member Management', permission: 'members.read', icon: 'Users' },
  { slug: 'staff', label: 'Staff Management', permission: 'staff.manage', icon: 'UserCog' },
  { slug: 'roles', label: 'Roles & Permissions', permission: 'permissions.manage', icon: 'KeyRound' },
  { slug: 'enquiries', label: 'Contact Enquiries', permission: 'members.read', icon: 'Mail' },
  { slug: 'safeguarding', label: 'Safeguarding Reports', permission: 'safeguarding.read', icon: 'Shield' },
  { slug: 'management', label: 'Management Profiles', permission: 'website.manage', icon: 'Contact' },
  { slug: 'board', label: 'Board of Trustees', permission: 'governance.read', icon: 'Landmark' },
  { slug: 'meetings', label: 'Meetings & Minutes', permission: 'meetings.manage', icon: 'NotebookPen' },
  { slug: 'voting', label: 'Voting & Decisions', permission: 'governance.read', icon: 'Vote' },
  { slug: 'events', label: 'Event Management', permission: 'events.update', icon: 'CalendarDays' },
  { slug: 'drivers', label: 'Driver Management', permission: 'races.manage', icon: 'Gauge' },
  { slug: 'teams', label: 'Team Management', permission: 'teams.manage', icon: 'Shield' },
  { slug: 'championship', label: 'Championship Management', permission: 'championship.manage', icon: 'Trophy' },
  { slug: 'finance', label: 'Financial Management', permission: 'finance.read', icon: 'PoundSterling' },
  { slug: 'event-payments', label: 'Event Payments', permission: 'finance.events.read', icon: 'CreditCard' },
  { slug: 'content', label: 'Website Content', permission: 'website.manage', icon: 'Globe' },
  { slug: 'announcements', label: 'Announcements', permission: 'announcements.manage', icon: 'Megaphone' },
  { slug: 'documents', label: 'Document Management', permission: 'documents.manage', icon: 'FileText' },
  { slug: 'guardian', label: 'SDK Guardian', permission: 'moderation.manage', icon: 'ShieldCheck' },
  { slug: 'hub', label: 'SDK HUB', permission: 'platform.read', icon: 'Network' },
  { slug: 'karting', label: 'SDK Karting Management', permission: 'platform.read', icon: 'Flag' },
  { slug: 'platform', label: 'SDK Platform', permission: 'platform.read', icon: 'Server' },
  { slug: 'audit', label: 'Audit Logs', permission: 'audit.read', icon: 'ScrollText' },
  { slug: 'settings', label: 'System Settings', permission: 'system.configure', icon: 'Settings' },
] as const satisfies readonly { slug: string; label: string; permission: Permission; icon: string }[];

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
