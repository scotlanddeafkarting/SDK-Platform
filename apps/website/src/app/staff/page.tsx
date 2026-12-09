import Link from 'next/link';
import { CalendarDays, ClipboardCheck, PoundSterling, ShieldCheck, Users } from 'lucide-react';
import { Card, PageTitle, Stat } from '@/components/dashboard';
import { requirePermission } from '@/lib/auth/session';
import { getRoster, hasRole } from '@/lib/discord-roster';
import { DEFAULT_ROLES } from '@/lib/rbac';

export const dynamic = 'force-dynamic';

const roleName = (k: string) => DEFAULT_ROLES.find(r => r.key === k)?.name ?? k;
const TABS = [['', 'All'], ['members', 'SDK Members'], ['guests', 'Guests']] as const;

export default async function StaffOverview({ searchParams }: { searchParams: Promise<{ who?: string }> }) {
  const user = await requirePermission('staff.access');
  const roleNames = user.roles.map(roleName);
  const canSee = user.permissions.includes('members.read');
  const { who = '' } = await searchParams;
  const roster = canSee ? await getRoster() : null;
  const accounts = roster?.members ?? [];
  const members = accounts.filter(a => hasRole(a, 'SDK Member'));
  const guests = accounts.filter(a => hasRole(a, 'Guest'));
  const shown = who === 'members' ? members : who === 'guests' ? guests : accounts;
  return <>
    <PageTitle title="Staff Overview" intro={`Signed in as ${user.displayName} · ${roleNames.join(', ')}`} />
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Stat icon={Users} label="SDK Members" value={canSee ? String(members.length) : '—'} note={!canSee ? 'Needs members.read' : roster ? `${roster.total} on Discord · ${guests.length} guests` : 'No SDK Guardian snapshot yet'} />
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
    {canSee ? <div className="mt-6"><Card title={`Discord members (${shown.length})`} action={<nav className="flex gap-1" aria-label="Filter accounts">{TABS.map(([k, l]) => <Link key={k} href={k ? `/staff?who=${k}` : '/staff'} aria-current={who === k ? 'page' : undefined} className={`rounded-full px-3 py-1 text-xs font-semibold ${who === k ? 'bg-saltire text-white' : 'text-saltire hover:underline'}`}>{l} ({k === 'members' ? members.length : k === 'guests' ? guests.length : accounts.length})</Link>)}</nav>}>
      {roster ? <p className="mb-3 text-xs text-slate-500">From SDK Guardian · updated {roster.updatedAt.toLocaleString('en-GB', { timeZone: 'Europe/London', dateStyle: 'short', timeStyle: 'short' })} · refreshes every 5 min</p> : null}
      {shown.length === 0 ? <p className="text-sm text-slate-500">No accounts in this list.</p> : <div className="overflow-x-auto"><table className="w-full text-left text-sm">
        <thead className="text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2 pr-4">Name</th><th className="py-2 pr-4">Discord</th><th className="py-2 pr-4">Roles</th><th className="py-2">Joined</th></tr></thead>
        <tbody>{shown.map(a => <tr key={a.discordId} className="border-t border-slate-200">
          <td className="py-2 pr-4 font-semibold text-ink">{a.displayName}</td>
          <td className="py-2 pr-4 text-slate-500">@{a.username}</td>
          <td className="py-2 pr-4"><ul className="flex flex-wrap gap-1">{a.roles.map(r => <li key={r} className="rounded-full bg-saltire/10 px-2 py-0.5 text-[11px] font-semibold text-saltire">{r}</li>)}</ul></td>
          <td className="py-2 text-slate-500">{a.joinedAt ? new Date(a.joinedAt).toLocaleDateString('en-GB') : '—'}</td>
        </tr>)}</tbody></table></div>}
    </Card></div> : null}
    <div className="mt-6 grid gap-6 xl:grid-cols-2">
      <Card title="Membership applications" action={user.permissions.includes('members.approve') ? <Link href="/staff/applications" className="text-sm font-semibold text-saltire hover:underline">Review accounts</Link> : undefined}><p className="text-sm text-slate-500">No application queue connected yet.</p></Card>
      <Card title="Upcoming events"><p className="text-sm text-slate-500">No confirmed events connected yet.</p></Card>
    </div>
  </>;
}
