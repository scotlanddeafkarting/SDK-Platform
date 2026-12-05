import Image from 'next/image';
import { notFound, redirect } from 'next/navigation';
import { PersonalPractice } from '@/components/PersonalPractice';
import { CheckCircle2, FileText, Gauge, Medal, Timer, Trophy } from 'lucide-react';
import { Card, ComingSoon, DataTable, PageTitle, Stat, StatusBadge } from '@/components/dashboard';
import { DemoBadge } from '@/components/DemoBadge';
import { StandingsTable, TeamTable } from '@/components/Standings';
import { formatDate } from '@/components/ui';
import { requireUser } from '@/lib/auth/session';
import { hasMemberAccess, isDeveloperPreview } from '@/lib/member-access';
import { demoDocuments, demoEvents, demoMyResults, demoMyStats, demoNotifications, demoTeams } from '@/lib/demo-data';
import { MEMBERSHIP_STATUS_LABELS } from '@/lib/rbac';

export default async function PortalSection({ params, searchParams }: { params: Promise<{ section: string }>; searchParams: Promise<{practice?:string}> }) {
  const { section } = await params;
  const user = await requireUser();
  const status = MEMBERSHIP_STATUS_LABELS[user.membershipStatus];
  const active = hasMemberAccess(user);
  if (!active && !['profile','membership','settings'].includes(section)) redirect('/portal?denied=1');

  switch (section) {
    case 'profile':
      return (
        <>
          <PageTitle title="My Profile" />
          <div className="grid gap-6 lg:grid-cols-3">
            <Card title="Linked Discord account">
              <div className="flex items-center gap-4">
                <Image src={user.avatar} alt="Your Discord profile picture" width={72} height={72} className="rounded-full ring-2 ring-saltire" />
                <div><p className="text-lg font-semibold">{user.displayName}</p><p className="text-sm text-slate-500">@{user.username}</p></div>
              </div>
              <dl className="mt-4 space-y-2 text-sm">
                <div className="flex justify-between"><dt className="text-slate-500">Discord User ID</dt><dd className="font-mono">{user.discordId}</dd></div>
                <div className="flex justify-between"><dt className="text-slate-500">SDK Member ID</dt><dd className="font-mono">{user.sdkMemberId}</dd></div>
                <div className="flex justify-between"><dt className="text-slate-500">SDK Discord server</dt><dd>{user.inGuild ? 'Member ✓' : 'Not a member'}</dd></div>
              </dl>
            </Card>
            <Card title="Personal & contact details" className="lg:col-span-2">
              <ComingSoon text="Personal details, contact details, emergency contact and communication preferences will be collected through the membership application (next development phase). Nothing is stored yet." />
            </Card>
          </div>
        </>
      );
    case 'membership':
      return (
        <>
          <PageTitle title="My Membership" />
          <div className="grid gap-6 lg:grid-cols-2">
            <Card title="Status">
              <p className="mb-4"><StatusBadge status={status} /></p>
              <ol className="space-y-3">
                {['SDK account created (Discord sign-in)', 'Membership application', 'Board review', 'Payment', 'Membership active'].map((s, i) => (
                  <li key={s} className="flex items-center gap-3">
                    {i === 0 ? <CheckCircle2 className="h-5 w-5 text-emerald-600" aria-hidden="true" /> : <span className="flex h-5 w-5 items-center justify-center rounded-full border-2 border-slate-300 text-[10px] font-bold text-slate-400">{i + 1}</span>}
                    <span className={i === 0 ? 'font-semibold' : 'text-slate-600'}>{s}{i === 0 && ' — done'}</span>
                  </li>
                ))}
              </ol>
            </Card>
            <Card title="Membership application">
              <ComingSoon text="The online application form (personal details, emergency contact, guardian consent for juniors, Code of Conduct and privacy acknowledgements) is the next development phase. Fees will be set by the Board, not hard-coded." />
            </Card>
          </div>
        </>
      );
    case 'card':
      return (
        <>
          <PageTitle title="Digital Membership Card" />
          <div className="max-w-md overflow-hidden rounded-2xl bg-gradient-to-br from-navy via-navy-2 to-saltire-dark text-white shadow-2xl">
            <div className="tartan h-2" aria-hidden="true" />
            <div className="p-6">
              <div className="flex items-center justify-between">
                <Image src="/brand/sdk-logo-secondary.png" alt="SDK" width={72} height={52} className="h-12 w-auto" />
                <span className="font-display text-xs font-bold uppercase tracking-widest">Membership Card</span>
              </div>
              <div className="mt-6 flex items-center gap-4">
                <Image src={user.avatar} alt="" width={64} height={64} className="rounded-full ring-2 ring-white" />
                <div><p className="text-xl font-bold">{user.displayName}</p><p className="font-mono text-sm text-white/80">{user.sdkMemberId}</p></div>
              </div>
              <div className="mt-6 flex items-end justify-between">
                <div><p className="text-xs text-white/60">Status</p><p className="font-semibold">{status}</p></div>
                <p className="font-display text-xs font-bold uppercase">Drive • Communicate • Belong.</p>
              </div>
            </div>
            <div className="chequer h-3" aria-hidden="true" />
          </div>
          {user.membershipStatus !== 'active' && <p className="mt-4 text-sm text-slate-600">This card becomes valid once your membership is active.</p>}
        </>
      );
    case 'events':
    case 'registration':
      return (
        <>
          <PageTitle title={section === 'events' ? 'Upcoming Events' : 'Race Registration'}><DemoBadge /></PageTitle>
          <Card>
            <DataTable caption="Upcoming events" headers={['Event', 'Date', 'Venue', 'Spaces', 'Status', '']} rows={demoEvents.map((e) => [
              <span key="t" className="font-semibold">{e.title}</span>, formatDate(e.date), e.venue, e.spaces ? `${e.spaces - e.booked} left` : '—', <StatusBadge key="s" status={e.status} />,
              e.status === 'Open' ? <button key="b" type="button" disabled title="Available when membership is active" className="cursor-not-allowed rounded-md bg-slate-200 px-3 py-1 text-xs font-semibold text-slate-500">Register</button> : null,
            ])} />
          </Card>
          <p className="mt-3 text-sm text-slate-600">Registration opens when your membership is active and the event registration system is connected.</p>
        </>
      );
    case 'results':
      return (
        <>
          <PageTitle title="My Race Results"><DemoBadge /></PageTitle>
          <Card><DataTable caption="My race results" headers={['Event', 'Date', 'Qualified', 'Finished', 'Best lap', 'Points']} rows={demoMyResults.map((r) => [r.event, formatDate(r.date), `P${r.qualified}`, <span key="f" className="font-bold">P{r.finished}</span>, <span key="l" className="font-mono">{r.bestLap}s</span>, r.points])} /></Card>
        </>
      );
    case 'discipline':
      return <><PageTitle title="Discipline & Status"/><Card title="Personal disciplinary records"><ComingSoon text="Disciplinary records are not connected. Your status cannot yet be confirmed."/></Card></>;
    case 'statistics':
      return (
        <>
          <PageTitle title="My Statistics"><DemoBadge /></PageTitle>
          <PersonalPractice user={user} message={(await searchParams).practice}/>
          <h2 className="mb-3 text-lg font-bold">Official race statistics (demonstration)</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Stat icon={Gauge} label="Races" value={demoMyStats.races} />
            <Stat icon={Trophy} label="Wins" value={demoMyStats.wins} tone="green" />
            <Stat icon={Medal} label="Podiums" value={demoMyStats.podiums} />
            <Stat icon={Timer} label="Personal best lap" value={`${demoMyStats.bestLap}s`} note="Larkhall Circuit" />
            <Stat icon={CheckCircle2} label="Attendance" value={demoMyStats.attendance} tone="green" />
            <Stat icon={Trophy} label="Championship" value={`P${demoMyStats.championshipPos}`} />
          </div>
        </>
      );
    case 'championship':
      return (
        <>
          <PageTitle title="Championship Standings"><DemoBadge /></PageTitle>
          <StandingsTable />
          <div className="mt-6"><TeamTable /></div>
        </>
      );
    case 'team':
      return (
        <>
          <PageTitle title="My Team"><DemoBadge /></PageTitle>
          <div className="grid gap-4 md:grid-cols-2">{demoTeams.map((t) => <Card key={t.name} title={t.name}><p className="text-sm text-slate-600">Captain: {t.captain} · {t.drivers} drivers</p></Card>)}</div>
        </>
      );
    case 'documents':
      return (
        <>
          <PageTitle title="Documents & Policies" />
          <Card><ul className="divide-y divide-slate-100">{demoDocuments.map((d) => <li key={d.title} className="flex items-center gap-3 py-3"><FileText className="h-5 w-5 text-saltire" aria-hidden="true" /><div className="flex-1"><p className="font-semibold">{d.title}</p><p className="text-xs text-slate-500">{d.audience} · updated {formatDate(d.updated)}</p></div><StatusBadge status="Draft" /></li>)}</ul></Card>
          <p className="mt-3 text-sm text-slate-600">Approved documents will be published here by the Secretary.</p>
        </>
      );
    case 'notifications':
      return (
        <>
          <PageTitle title="Notifications"><DemoBadge /></PageTitle>
          <Card><ul className="divide-y divide-slate-100">{demoNotifications.map((n) => <li key={n.id} className="py-3"><p className="font-semibold">{n.title}</p><p className="text-sm text-slate-600">{n.body}</p><p className="text-xs text-slate-400">{n.time}</p></li>)}</ul></Card>
        </>
      );
    case 'settings':
      return (
        <>
          <PageTitle title="Settings" />
          <Card title="Accessibility">
            <ul className="space-y-2 text-sm text-slate-700">
              <li>• All notifications are visual and written — never sound only.</li>
              <li>• Reduced motion follows your device setting (the waving flag stops).</li>
              <li>• Full keyboard navigation with a visible focus outline.</li>
            </ul>
          </Card>
          <Card title="Communication preferences" className="mt-6"><ComingSoon text="Discord DM and email preferences — next development phase." /></Card>
        </>
      );
    default:
      notFound();
  }
}
