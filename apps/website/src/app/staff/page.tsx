import Link from 'next/link';
import { CalendarDays, ClipboardCheck, PoundSterling, ShieldCheck, Users } from 'lucide-react';
import { Card, PageTitle, Stat } from '@/components/dashboard';
import { requirePermission } from '@/lib/auth/session';
import { DEFAULT_ROLES } from '@/lib/rbac';

export default async function StaffOverview() {
  const user = await requirePermission('staff.access');
  const roleNames = user.roles.map(k => DEFAULT_ROLES.find(r => r.key === k)?.name ?? k);
  return <>
    <PageTitle title="Staff Overview" intro={`Signed in as ${user.displayName} · ${roleNames.join(', ')}`} />
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Stat icon={Users} label="Active members" value="—" note="Awaiting confirmed records" />
      <Stat icon={ClipboardCheck} label="Pending applications" value="—" />
      <Stat icon={CalendarDays} label="Upcoming events" value="—" />
      <Stat icon={PoundSterling} label="Outstanding payments" value="—" />
    </div>
    <div className="mt-6 grid gap-6 xl:grid-cols-3">
      <Card title="Membership growth" className="xl:col-span-2"><p className="text-sm text-slate-500">Membership history will appear when connected.</p></Card>
      <Card title="Your access">
        <p className="text-sm text-slate-600">You have <strong>{user.permissions.length}</strong> permissions. Restricted sections are hidden and blocked on the server.</p>
        <ul className="mt-3 flex flex-wrap gap-1.5">{roleNames.map(r => <li key={r} className="rounded-full bg-saltire/10 px-2.5 py-1 text-xs font-semibold text-saltire">{r}</li>)}</ul>
        <p className="mt-4 flex items-center gap-2 text-xs text-slate-500"><ShieldCheck className="h-4 w-4" aria-hidden="true"/>Permissions come from the SDK database, not Discord role names.</p>
      </Card>
    </div>
    <div className="mt-6 grid gap-6 xl:grid-cols-2">
      <Card title="Membership applications" action={user.permissions.includes('members.approve') ? <Link href="/staff/applications" className="text-sm font-semibold text-saltire hover:underline">Review accounts</Link> : undefined}><p className="text-sm text-slate-500">No application queue connected yet.</p></Card>
      <Card title="Upcoming events"><p className="text-sm text-slate-500">No confirmed events connected yet.</p></Card>
    </div>
  </>;
}
