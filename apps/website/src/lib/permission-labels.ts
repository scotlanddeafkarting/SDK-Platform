import { PERMISSIONS, type Permission } from './rbac';

/** Plain-English names, grouped by area. `sensitive` = personal, safeguarding, financial or access-control data. */
export const PERMISSION_AREAS: { area: string; perms: { key: Permission; label: string; sensitive?: boolean }[] }[] = [
  { area: 'Access', perms: [{ key: 'portal.access', label: 'Member portal' }, { key: 'staff.access', label: 'Staff portal' }] },
  { area: 'Members', perms: [
    { key: 'members.read', label: 'See members', sensitive: true }, { key: 'members.create', label: 'Add members', sensitive: true },
    { key: 'members.update', label: 'Edit member details & photos', sensitive: true }, { key: 'members.approve', label: 'Approve applications', sensitive: true },
    { key: 'members.suspend', label: 'Suspend members', sensitive: true }, { key: 'membership.manage', label: 'Membership settings', sensitive: true }] },
  { area: 'Safeguarding', perms: [
    { key: 'safeguarding.read', label: 'Read safeguarding & Discord reports', sensitive: true }, { key: 'safeguarding.manage', label: 'Manage safeguarding cases', sensitive: true },
    { key: 'moderation.manage', label: 'Discord moderation records', sensitive: true }] },
  { area: 'Governance', perms: [
    { key: 'governance.read', label: 'See Board, meetings & votes' }, { key: 'governance.vote', label: 'Vote as trustee' }, { key: 'meetings.manage', label: 'Manage meetings & minutes' },
    { key: 'staff.manage', label: 'Manage staff & checks', sensitive: true }, { key: 'documents.manage', label: 'Documents & policies' }] },
  { area: 'Racing', perms: [
    { key: 'events.create', label: 'Create events' }, { key: 'events.update', label: 'Manage events' }, { key: 'events.publish', label: 'Publish events' },
    { key: 'races.manage', label: 'Drivers' }, { key: 'teams.manage', label: 'Teams' }, { key: 'championship.manage', label: 'Championships' }, { key: 'results.publish', label: 'Publish results' }] },
  { area: 'Finance', perms: [
    { key: 'finance.read', label: 'See finance', sensitive: true }, { key: 'finance.manage', label: 'Edit finance', sensitive: true }, { key: 'finance.events.read', label: 'Event payment status', sensitive: true }] },
  { area: 'Communications', perms: [{ key: 'announcements.manage', label: 'Announcements' }, { key: 'website.manage', label: 'Website & public profiles' }] },
  { area: 'System', perms: [
    { key: 'permissions.manage', label: 'Give roles & edit permissions', sensitive: true }, { key: 'platform.read', label: 'Platform status' },
    { key: 'audit.read', label: 'Read audit log', sensitive: true }, { key: 'audit.manage', label: 'Clear old audit entries', sensitive: true }, { key: 'system.configure', label: 'Settings', sensitive: true }] },
];

const flat = PERMISSION_AREAS.flatMap((a) => a.perms);
export const PERM_LABEL = Object.fromEntries(flat.map((p) => [p.key, p.label])) as Record<Permission, string>;
export const SENSITIVE = new Set<string>(flat.filter((p) => p.sensitive).map((p) => p.key));
/** Any permission missing from the areas above still shows (under "Other") so nothing is hidden. */
export const UNGROUPED = PERMISSIONS.filter((p) => !flat.some((x) => x.key === p));

/** Built-in roles: permissions fixed in code, not editable here. */
export const LOCKED_ROLES = new Set(['platform_admin', 'sdk_member', 'junior_member', 'guest']);
export const CATEGORY_LABEL: Record<string, string> = { technical: 'Technical', governance: 'Governance', officer: 'Officer', racing: 'Racing', membership: 'Membership' };
export const CATEGORY_PILL: Record<string, string> = {
  technical: 'bg-blue-50 text-saltire ring-blue-200', governance: 'bg-violet-50 text-violet-700 ring-violet-200', officer: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  racing: 'bg-amber-50 text-amber-700 ring-amber-200', membership: 'text-slate-500 ring-slate-300',
};
