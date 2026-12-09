import Link from 'next/link';
import { CalendarDays, ClipboardCheck, PoundSterling, ShieldCheck, Users } from 'lucide-react';
import { Card, PageTitle, Stat } from '@/components/dashboard';
import { requirePermission } from '@/lib/auth/session';
import { getRoster, getRulesState, hasRole } from '@/lib/discord-roster';
import { Account } from '@/lib/models';
import { paymentState } from '@/lib/membership';
import { MEMBERSHIP_STATUS_LABELS, type MembershipStatus } from '@/lib/rbac';
import { StatusBadge } from '@/components/dashboard';
import { CheckCircle2, XCircle, AlertCircle } from 'lucide-react';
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
  const ids = accounts.map(a => a.discordId);
  const rules = canSee ? await getRulesState(ids) : { currentVersion: null, accepted: new Map<string, { version: number; acceptedAt: Date }>() };
  const siteAccounts = canSee && ids.length ? await Account.find({ discordId: { $in: ids } }, { discordId: 1, membershipStatus: 1, membershipPaidAt: 1, membershipExpiresAt: 1 }).lean() : [];
  const statusOf = new Map(siteAccounts.map(a => [a.discordId, a.membershipStatus as MembershipStatus]));
  const payOf = new Map(siteAccounts.map(a => [a.discordId, paymentState(a.membershipStatus as MembershipStatus, a.membershipPaidAt, a.membershipExpiresAt)]));
  const PAY_TONE = { green: 'text-emerald-700', amber: 'text-amber-700', red: 'text-red-700', grey: 'text-slate-500' } as const;
  const fmt = (d: Date) => new Date(d).toLocaleString('en-GB', { timeZone: 'Europe/London', dateStyle: 'short', timeStyle: 'short' });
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
      {shown.length === 0 ? <p className="text-sm text-slate-500">No accounts in this list.</p> : <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">{shown.map(a => {
        const acc = rules.accepted.get(a.discordId);
        const current = acc && (rules.currentVersion === null || acc.version >= rules.currentVersion);
        const status = statusOf.get(a.discordId);
        const kind = hasRole(a, 'SDK Member') ? 'SDK Member' : hasRole(a, 'Guest') ? 'Guest' : null;
        return <li key={a.discordId} className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0"><p className="truncate font-semibold text-ink">{a.displayName}</p><p className="truncate text-xs text-slate-500">@{a.username}</p></div>
            {kind ? <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold ring-1 ${kind === 'SDK Member' ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-blue-50 text-saltire ring-blue-200'}`}>{kind}</span> : null}
          </div>
          <dl className="mt-3 space-y-2 text-xs">
            <div className="flex justify-between gap-2"><dt className="text-slate-500">Joined Discord</dt><dd className="text-ink">{a.joinedAt ? fmt(a.joinedAt) : '—'}</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-slate-500">Rules</dt><dd className={`flex items-center gap-1 font-semibold ${current ? 'text-emerald-700' : acc ? 'text-amber-700' : 'text-red-700'}`}>
              {current ? <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> : acc ? <AlertCircle className="h-4 w-4" aria-hidden="true" /> : <XCircle className="h-4 w-4" aria-hidden="true" />}
              {acc ? `${current ? 'Accepted' : `Old version (v${acc.version})`} · ${fmt(acc.acceptedAt)}` : 'Not accepted'}</dd></div>
            <div className="flex items-center justify-between gap-2"><dt className="text-slate-500">Membership</dt><dd>{status ? <StatusBadge status={MEMBERSHIP_STATUS_LABELS[status] ?? status} /> : <span className="text-slate-500">No website account</span>}</dd></div>
            {(() => { const pay = payOf.get(a.discordId); return pay ? <div className="flex justify-between gap-2"><dt className="text-slate-500">Payment</dt><dd className={`flex items-center gap-1 text-right font-semibold ${PAY_TONE[pay.tone]}`}>{pay.tone === 'green' ? <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" /> : pay.tone === 'red' ? <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" /> : <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />}{pay.label}</dd></div> : null; })()}
          </dl>
          <ul className="mt-3 flex flex-wrap gap-1 border-t border-slate-200 pt-3">{a.roles.map(r => <li key={r} className="rounded-full bg-saltire/10 px-2 py-0.5 text-[11px] font-semibold text-saltire">{r}</li>)}</ul>
        </li>;
      })}</ul>}
    </Card></div> : null}
    <div className="mt-6 grid gap-6 xl:grid-cols-2">
      <Card title="Membership applications" action={user.permissions.includes('members.approve') ? <Link href="/staff/applications" className="text-sm font-semibold text-saltire hover:underline">Review accounts</Link> : undefined}><p className="text-sm text-slate-500">No application queue connected yet.</p></Card>
      <Card title="Upcoming events"><p className="text-sm text-slate-500">No confirmed events connected yet.</p></Card>
    </div>
  </>;
}
