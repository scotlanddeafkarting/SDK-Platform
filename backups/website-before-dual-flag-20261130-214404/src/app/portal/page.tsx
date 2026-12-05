import Link from 'next/link';
import { AlertTriangle, CalendarDays, ClipboardList, Megaphone, Trophy } from 'lucide-react';
import { Card, PageTitle, Stat, StatusBadge } from '@/components/dashboard';
import { DemoBadge } from '@/components/DemoBadge';
import { formatDate } from '@/components/ui';
import { requireUser } from '@/lib/auth/session';
import { demoAnnouncements, demoEvents, demoMyStats } from '@/lib/demo-data';
import { MEMBERSHIP_STATUS_LABELS } from '@/lib/rbac';

export default async function PortalHome({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const user = await requireUser();
  const { denied } = await searchParams;
  const status = MEMBERSHIP_STATUS_LABELS[user.membershipStatus];
  return (
    <>
      <PageTitle title={`Welcome, ${user.displayName}`} intro="Your SDK Member Portal." />
      {denied && <p role="alert" className="mb-6 flex items-center gap-2 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800"><AlertTriangle className="h-4 w-4" aria-hidden="true" />You do not have permission to open that page.</p>}

      <div className="mb-6 grid gap-4 md:grid-cols-3">
        <div className="sdk-member-card rounded-xl p-5 text-white shadow md:col-span-1">
          <div className="mb-4 flex items-center justify-between gap-3"><p className="text-xs font-bold uppercase tracking-widest text-white/85">SDK Membership</p><img src="/brand/sdk-logo-secondary.png" alt="" className="h-10 w-auto object-contain" /></div>
          <p className="text-sm text-white/80">SDK Member ID</p>
          <p className="font-display text-3xl font-extrabold">{user.sdkMemberId}</p>
          <p className="mt-3 text-sm text-white/70">Membership status</p>
          <p className="mt-1"><StatusBadge status={status} /></p>
          <p className="mt-3 text-xs text-white/70">Discord: @{user.username} · {user.inGuild ? 'In SDK server ✓' : 'Not in SDK server'}</p>
        </div>
        <Card title="Outstanding actions" className="md:col-span-2">
          {user.membershipStatus === 'guest' ? (
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg bg-amber-50 p-4 ring-1 ring-amber-300">
              <div><p className="font-semibold text-amber-900">Complete your membership application</p><p className="text-sm text-amber-900/80">Signing in with Discord created your SDK account. It does not make you a member yet.</p></div>
              <Link href="/portal/membership" className="rounded-md bg-saltire px-4 py-2 text-sm font-semibold text-white hover:bg-saltire-dark">Start application</Link>
            </div>
          ) : <p className="text-slate-600">No outstanding actions.</p>}
        </Card>
      </div>

      <div className="mb-4 flex justify-end"><DemoBadge /></div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat icon={CalendarDays} label="Upcoming events" value={demoEvents.length} />
        <Stat icon={Trophy} label="Championship position" value={`P${demoMyStats.championshipPos}`} />
        <Stat icon={ClipboardList} label="Races this season" value={demoMyStats.races} />
        <Stat icon={Megaphone} label="Attendance" value={demoMyStats.attendance} tone="green" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card title="Upcoming events" action={<Link href="/portal/events" className="text-sm font-semibold text-saltire hover:underline">View all</Link>}>
          <ul className="divide-y divide-slate-100">
            {demoEvents.slice(0, 4).map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-3 py-3">
                <div><p className="font-semibold">{e.title}</p><p className="text-sm text-slate-500">{formatDate(e.date)} · {e.venue}</p></div>
                <StatusBadge status={e.status} />
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Latest announcements">
          <ul className="space-y-4">
            {demoAnnouncements.map((a) => (
              <li key={a.id} className="border-l-4 border-saltire pl-3"><p className="font-semibold">{a.title}</p><p className="text-sm text-slate-600">{a.body}</p></li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
