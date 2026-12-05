import Link from 'next/link';
import { CalendarDays, ClipboardCheck, PoundSterling, ShieldCheck, Users, UserRound } from 'lucide-react';
import { BarChart, Card, DataTable, PageTitle, Stat, StatusBadge } from '@/components/dashboard';
import { DemoBadge } from '@/components/DemoBadge';
import { formatDate } from '@/components/ui';
import { requirePermission } from '@/lib/auth/session';
import { demoApplications, demoEvents, demoStats } from '@/lib/demo-data';
import { DEFAULT_ROLES } from '@/lib/rbac';

export default async function StaffOverview() {
  const user = await requirePermission('staff.access');
  const roleNames = user.roles.map((k) => DEFAULT_ROLES.find((r) => r.key === k)?.name ?? k);
  return (
    <>
      <PageTitle title="Staff Overview" intro={`Signed in as ${user.displayName} · ${roleNames.join(', ')}`}><DemoBadge /></PageTitle>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat icon={Users} label="Active members" value={demoStats.activeMembers} note={`${demoStats.juniorMembers} junior members`} tone="green" />
        <Stat icon={ClipboardCheck} label="Pending applications" value={demoStats.pendingApplications} tone="amber" />
        <Stat icon={CalendarDays} label="Upcoming events" value={demoStats.upcomingEvents} />
        <Stat icon={PoundSterling} label="Outstanding payments" value={demoStats.outstandingPayments} tone="red" />
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card title="Membership growth (2026)" className="xl:col-span-2"><BarChart data={demoStats.membershipTrend} label="Active members per month" /></Card>
        <Card title="Your access">
          <p className="text-sm text-slate-600">You can open <strong>{user.permissions.length}</strong> permission areas. Sections you cannot access are hidden and also blocked on the server.</p>
          <ul className="mt-3 flex flex-wrap gap-1.5">{roleNames.map((r) => <li key={r} className="rounded-full bg-saltire/10 px-2.5 py-1 text-xs font-semibold text-saltire">{r}</li>)}</ul>
          <p className="mt-4 flex items-center gap-2 text-xs text-slate-500"><ShieldCheck className="h-4 w-4" aria-hidden="true" />Permissions come from the SDK database, not Discord role names.</p>
        </Card>
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Card title="Membership applications" action={user.permissions.includes('members.approve') ? <Link href="/staff/applications" className="text-sm font-semibold text-saltire hover:underline">Review</Link> : undefined}>
          <DataTable caption="Recent applications" headers={['Ref', 'Name', 'Category', 'Status']} rows={demoApplications.map((a) => [a.id, <span key="n" className="flex items-center gap-2"><UserRound className="h-4 w-4 text-slate-400" aria-hidden="true" />{a.name}</span>, a.category, <StatusBadge key="s" status={a.status} />])} />
        </Card>
        <Card title="Upcoming events">
          <DataTable caption="Upcoming events" headers={['Event', 'Date', 'Booked', 'Status']} rows={demoEvents.map((e) => [e.title, formatDate(e.date, { day: 'numeric', month: 'short' }), e.spaces ? `${e.booked}/${e.spaces}` : '—', <StatusBadge key="s" status={e.status} />])} />
        </Card>
      </div>
    </>
  );
}
