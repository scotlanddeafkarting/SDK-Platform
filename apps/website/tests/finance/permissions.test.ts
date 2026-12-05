import { describe, expect, it } from 'vitest';
import { resolveFinanceAccess } from '@/lib/finance/access-rules';
import { DEFAULT_ROLES, STAFF_SECTIONS } from '@/lib/rbac';

const perms = (key: string) => DEFAULT_ROLES.find((r) => r.key === key)!.permissions;
const access = (...keys: string[]) => resolveFinanceAccess(keys.flatMap(perms), false);

describe('finance permissions by role (defaults)', () => {
  it('Treasurer: full management', () => expect(access('treasurer')).toEqual({ read: true, manage: true, events: true, devPreview: false }));
  it('Chairperson: read-only oversight', () => expect(access('chairperson')).toEqual({ read: true, manage: false, events: true, devPreview: false }));
  it('Trustee: read-only oversight', () => expect(access('trustee')).toEqual({ read: true, manage: false, events: true, devPreview: false }));
  it('Fixture & Event Officer: event payment status only', () => expect(access('fixture_event_officer')).toEqual({ read: false, manage: false, events: true, devPreview: false }));
  it.each(['secretary', 'safeguarding_officer', 'team_captain', 'sdk_member', 'junior_member', 'guest'])('%s: no finance access', (role) =>
    expect(access(role)).toEqual({ read: false, manage: false, events: false, devPreview: false }));
  it('Platform Administrator: no automatic finance access (technical role)', () => expect(access('platform_admin')).toEqual({ read: false, manage: false, events: false, devPreview: false }));
  it('Platform Administrator + Treasurer roles together: full access', () => expect(access('platform_admin', 'treasurer').manage).toBe(true));
  it('Trustee + Fixture Officer: read + events, still not manage', () => expect(access('trustee', 'fixture_event_officer')).toMatchObject({ read: true, manage: false, events: true }));
});

describe('localhost developer preview', () => {
  it('gives full access only when the preview flag is true', () => {
    expect(resolveFinanceAccess([], true)).toEqual({ read: true, manage: true, events: true, devPreview: true });
    expect(resolveFinanceAccess([], false).read).toBe(false);
  });
  it('a real Treasurer is not marked as preview', () => expect(resolveFinanceAccess(perms('treasurer'), true).devPreview).toBe(false));
});

describe('staff navigation', () => {
  it('finance section needs finance.read; event payments needs finance.events.read', () => {
    expect(STAFF_SECTIONS.find((s) => s.slug === 'finance')?.permission).toBe('finance.read');
    expect(STAFF_SECTIONS.find((s) => s.slug === 'event-payments')?.permission).toBe('finance.events.read');
  });
});
