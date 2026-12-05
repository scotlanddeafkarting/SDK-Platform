import Image from 'next/image';
import { notFound } from 'next/navigation';
import { Lock } from 'lucide-react';
import { Card, ComingSoon, DataTable, PageTitle, StatusBadge } from '@/components/dashboard';
import { DemoBadge } from '@/components/DemoBadge';
import { StandingsTable } from '@/components/Standings';
import { formatDate } from '@/components/ui';
import { requirePermission } from '@/lib/auth/session';
import { avatarUrl } from '@/lib/auth/discord';
import { connectDb } from '@/lib/db';
import { demoAnnouncements, demoApplications, demoAudit, demoDecisions, demoDocuments, demoEvents, demoFinance, demoMeetings, demoMembers, demoStaff, demoTeams } from '@/lib/demo-data';
import { Account, AuditLog } from '@/lib/models';
import { checkPlatform } from '@/lib/platform';
import { MEMBERSHIP_STATUSES, MEMBERSHIP_STATUS_LABELS, STAFF_SECTIONS } from '@/lib/rbac';
import { listRoles } from '@/lib/roles';
import { changeMembershipStatus, changeRole } from '../actions';
import { ManagementEditor } from '../ManagementEditor';
import { EnquiryList } from '../EnquiryList';

const STATUS_TEXT = { connected: 'Connected', not_connected: 'Not connected', not_checked: 'Not checked', in_development: 'In development', planned: 'Planned' } as const;

export default async function StaffSection({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  const meta = STAFF_SECTIONS.find((s) => s.slug === section && s.slug !== '');
  if (!meta) notFound();
  // Server-side permission check for THIS section (not just hidden in the menu).
  const user = await requirePermission(meta.permission);
  const title = meta.label;

  switch (section) {
    case 'applications': {
      await connectDb();
      const accounts = await Account.find({}).sort({ createdAt: -1 }).limit(50).lean();
      return (
        <>
          <PageTitle title={title} intro="Real SDK accounts (from Discord sign-in) and their membership status." />
          <Card title="SDK accounts — live database">
            <DataTable caption="SDK accounts" headers={['Member ID', 'Discord', 'In server', 'Status', 'Change status']} rows={accounts.map((a) => [
              <span key="i" className="font-mono">{a.sdkMemberId}</span>,
              <span key="d" className="flex items-center gap-2"><Image src={avatarUrl(a.discordId, a.discordAvatar ?? null)} alt="" width={28} height={28} className="rounded-full" />{a.discordDisplayName ?? a.discordUsername}</span>,
              a.inGuild ? 'Yes' : 'No',
              <StatusBadge key="s" status={MEMBERSHIP_STATUS_LABELS[a.membershipStatus]} />,
              <form key="f" action={changeMembershipStatus} className="flex gap-2">
                <input type="hidden" name="accountId" value={a.sdkAccountId} />
                <label className="sr-only" htmlFor={`st-${a.sdkAccountId}`}>New status</label>
                <select id={`st-${a.sdkAccountId}`} name="status" defaultValue={a.membershipStatus} className="rounded border border-slate-300 px-2 py-1 text-sm">
                  {MEMBERSHIP_STATUSES.map((s) => <option key={s} value={s}>{MEMBERSHIP_STATUS_LABELS[s]}</option>)}
                </select>
                <button type="submit" className="rounded bg-saltire px-3 py-1 text-xs font-semibold text-white hover:bg-saltire-dark">Save</button>
              </form>,
            ])} />
          </Card>
          <div className="mt-6"><Card title="Application queue" action={<DemoBadge />}>
            <DataTable caption="Applications" headers={['Ref', 'Name', 'Category', 'Submitted', 'Discord', 'Status']} rows={demoApplications.map((a) => [a.id, a.name, a.category, formatDate(a.submitted), <StatusBadge key="d" status={a.discord} />, <StatusBadge key="s" status={a.status} />])} />
          </Card></div>
        </>
      );
    }
    case 'members':
      return (
        <>
          <PageTitle title={title}><DemoBadge /></PageTitle>
          <Card><DataTable caption="Members" headers={['Member ID', 'Name', 'Category', 'Status', 'Payment', 'Expires']} rows={demoMembers.map((m) => [<span key="i" className="font-mono">{m.id}</span>, m.name, m.category, <StatusBadge key="s" status={m.status} />, <StatusBadge key="p" status={m.payment} />, m.expires])} /></Card>
        </>
      );
    case 'staff':
      return (
        <>
          <PageTitle title={title}><DemoBadge /></PageTitle>
          <Card><DataTable caption="Staff" headers={['Name', 'Roles']} rows={demoStaff.map((s) => [s.name, <span key="r" className="flex flex-wrap gap-1">{s.roles.map((r) => <span key={r} className="rounded-full bg-saltire/10 px-2 py-0.5 text-xs font-semibold text-saltire">{r}</span>)}</span>])} /></Card>
        </>
      );
    case 'roles': {
      await connectDb();
      const [roles, accounts] = await Promise.all([listRoles(), Account.find({}).sort({ createdAt: 1 }).limit(100).lean()]);
      return (
        <>
          <PageTitle title={title} intro="Live from the database. Changes are checked on the server and written to the audit log." />
          <Card title="Assign roles to accounts">
            <DataTable caption="Account roles" headers={['Account', 'Roles', 'Add role']} rows={accounts.map((a) => [
              <span key="n"><span className="font-semibold">{a.discordDisplayName ?? a.discordUsername}</span><br /><span className="font-mono text-xs text-slate-500">{a.sdkMemberId}</span></span>,
              <span key="r" className="flex flex-wrap gap-1">{a.roles.map((rk) => (
                <form key={rk} action={changeRole} className="inline-flex items-center gap-1 rounded-full bg-saltire/10 py-0.5 pl-2.5 pr-1 text-xs font-semibold text-saltire">
                  {roles.find((r) => r.key === rk)?.name ?? rk}
                  <input type="hidden" name="accountId" value={a.sdkAccountId} /><input type="hidden" name="roleKey" value={rk} /><input type="hidden" name="op" value="remove" />
                  <button type="submit" aria-label={`Remove role ${rk}`} className="rounded-full px-1.5 hover:bg-red-100 hover:text-red-700">×</button>
                </form>
              ))}</span>,
              <form key="f" action={changeRole} className="flex gap-2">
                <input type="hidden" name="accountId" value={a.sdkAccountId} /><input type="hidden" name="op" value="add" />
                <label className="sr-only" htmlFor={`r-${a.sdkAccountId}`}>Role to add</label>
                <select id={`r-${a.sdkAccountId}`} name="roleKey" className="rounded border border-slate-300 px-2 py-1 text-sm">
                  {roles.filter((r) => !a.roles.includes(r.key)).map((r) => <option key={r.key} value={r.key}>{r.name}</option>)}
                </select>
                <button type="submit" className="rounded bg-saltire px-3 py-1 text-xs font-semibold text-white hover:bg-saltire-dark">Add</button>
              </form>,
            ])} />
          </Card>
          <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {roles.map((r) => (
              <Card key={r.key} title={r.name}>
                <p className="text-xs font-semibold uppercase text-slate-500">{r.category}</p>
                <p className="mt-1 text-sm text-slate-600">{r.description}</p>
                <ul className="mt-3 flex flex-wrap gap-1">{r.permissions.map((p) => <li key={p} className="rounded bg-mist px-1.5 py-0.5 font-mono text-[11px] text-slate-700 ring-1 ring-slate-200">{p}</li>)}</ul>
              </Card>
            ))}
          </div>
        </>
      );
    }
    case 'enquiries':
      return (<><PageTitle title={title} intro="Messages sent from the public Contact page. Reply in writing by the method the person chose." /><EnquiryList canSeeSafeguarding={user.permissions.includes('safeguarding.read')} /></>);
    case 'management':
      return (<><PageTitle title={title} intro="These profiles appear on the public Team page. Name is the main title; Position is shown underneath as the role. Photos: PNG, JPEG or WebP, up to 2 MB. Only publish names and photos with each person's permission." /><ManagementEditor /></>);
    case 'board':
    case 'meetings':
      return (
        <>
          <PageTitle title={title}><DemoBadge /></PageTitle>
          <Card title="Meetings"><DataTable caption="Meetings" headers={['Date', 'Meeting', 'Status', 'Minutes']} rows={demoMeetings.map((m) => [formatDate(m.date), m.title, <StatusBadge key="s" status={m.status} />, <StatusBadge key="m" status={m.minutes} />])} /></Card>
          {section === 'board' && <p className="mt-4 text-sm text-slate-600">Quorum, voting thresholds and eligibility will follow the approved SDK constitution — not assumptions.</p>}
        </>
      );
    case 'voting': {
      const canVote = user.permissions.includes('governance.vote');
      return (
        <>
          <PageTitle title={title}><DemoBadge /></PageTitle>
          {!canVote && <p className="mb-4 flex items-center gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-300"><Lock className="h-4 w-4" aria-hidden="true" />You can view decisions but you do not have trustee voting rights.</p>}
          <Card><DataTable caption="Decisions" headers={['Ref', 'Decision', 'Type', 'Result', 'Votes']} rows={demoDecisions.map((d) => [d.ref, d.title, d.type, <StatusBadge key="r" status={d.result} />, d.votes])} /></Card>
        </>
      );
    }
    case 'events':
      return (<><PageTitle title={title}><DemoBadge /></PageTitle><Card><DataTable caption="Events" headers={['Event', 'Date', 'Venue', 'Type', 'Booked', 'Status']} rows={demoEvents.map((e) => [e.title, formatDate(e.date), e.venue, e.type, e.spaces ? `${e.booked}/${e.spaces}` : '—', <StatusBadge key="s" status={e.status} />])} /></Card></>);
    case 'drivers':
    case 'championship':
      return (<><PageTitle title={title}><DemoBadge /></PageTitle><StandingsTable /><p className="mt-4 text-sm text-slate-600">Points systems, attendance points and tie-break rules will be configurable per season once approved by SDK.</p></>);
    case 'teams':
      return (<><PageTitle title={title}><DemoBadge /></PageTitle><Card><DataTable caption="Teams" headers={['Team', 'Captain', 'Drivers']} rows={demoTeams.map((t) => [t.name, t.captain, t.drivers])} /></Card></>);
    case 'finance':
      return (<><PageTitle title={title}><DemoBadge /></PageTitle><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{demoFinance.map((f) => <Card key={f.label}><p className="text-sm text-slate-600">{f.label}</p><p className="font-display mt-2 text-2xl font-extrabold">{f.value}</p></Card>)}</div><p className="mt-4 text-sm text-slate-600">No card or bank details are stored. Any online payment provider needs approval first.</p></>);
    case 'announcements':
    case 'content':
      return (<><PageTitle title={title}><DemoBadge /></PageTitle><Card><ul className="divide-y divide-slate-100">{demoAnnouncements.map((a) => <li key={a.id} className="flex items-center justify-between gap-3 py-3"><div><p className="font-semibold">{a.title}</p><p className="text-xs text-slate-500">{a.tag} · {formatDate(a.date)}</p></div><StatusBadge status="Published (demo)" /></li>)}</ul></Card></>);
    case 'documents':
      return (<><PageTitle title={title}><DemoBadge /></PageTitle><Card><DataTable caption="Documents" headers={['Document', 'Audience', 'Updated', 'Status']} rows={demoDocuments.map((d) => [d.title, d.audience, formatDate(d.updated), <StatusBadge key="s" status="Draft" />])} /></Card></>);
    case 'guardian':
      return (<><PageTitle title={title} intro="SDK Guardian — existing Discord security and moderation bot." /><ComingSoon text="Moderation records will appear here once SDK API exposes Guardian endpoints. No moderation or safeguarding data is shown in this prototype." /></>);
    case 'hub':
      return (<><PageTitle title={title} /><ComingSoon text="SDK HUB (community, onboarding and Discord role sync) is a planned future phase." /></>);
    case 'karting':
      return (<><PageTitle title={title} /><ComingSoon text="SDK Karting Management (drivers, results, championships, RaceFacer research) is a planned future phase." /></>);
    case 'platform': {
      const systems = await checkPlatform();
      return (
        <>
          <PageTitle title="SDK Platform" intro="Live checks. 'Connected' is shown only after a real connection succeeds." />
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {systems.map((s) => (
              <Card key={s.name}>
                <p className="text-xs font-bold uppercase text-saltire">{s.stage}</p>
                <h2 className="mt-1 text-lg font-semibold">{s.name}</h2>
                <p className="mt-3"><StatusBadge status={STATUS_TEXT[s.status]} /></p>
                <p className="mt-2 text-sm text-slate-600">{s.detail}</p>
              </Card>
            ))}
          </div>
        </>
      );
    }
    case 'audit': {
      await connectDb();
      const logs = await AuditLog.find({}).sort({ createdAt: -1 }).limit(50).lean();
      return (
        <>
          <PageTitle title={title} intro="Live from the database. Entries cannot be edited or deleted." />
          <Card title="Audit log — live">
            {logs.length === 0 ? <p className="text-sm text-slate-600">No entries yet.</p> : (
              <DataTable caption="Audit log" headers={['Time', 'Action', 'Actor', 'Target', 'Change / reason']} rows={logs.map((l) => [
                new Date(l.createdAt as unknown as string).toLocaleString('en-GB', { timeZone: 'Europe/London' }),
                <span key="a" className="font-mono text-xs">{l.action}</span>,
                <span key="c" className="font-mono text-xs">{l.actorDiscordId ?? l.actorAccountId ?? '—'}</span>,
                <span key="t" className="font-mono text-xs">{l.targetId ?? '—'}</span>,
                <span key="d" className="text-xs">{l.reason ?? (l.after != null ? `${JSON.stringify(l.before)} → ${JSON.stringify(l.after)}` : '')}</span>,
              ])} />
            )}
          </Card>
          <div className="mt-6"><Card title="Example entries" action={<DemoBadge />}><DataTable caption="Example audit" headers={['Time', 'Actor', 'Action', 'Target', 'Detail']} rows={demoAudit.map((a) => [a.time, a.actor, a.action, a.target, a.detail])} /></Card></div>
        </>
      );
    }
    case 'settings':
      return (<><PageTitle title={title} /><Card title="Environment"><dl className="space-y-2 text-sm"><div className="flex justify-between"><dt>Mode</dt><dd className="font-mono">{process.env.NODE_ENV}</dd></div><div className="flex justify-between"><dt>Database</dt><dd className="font-mono">{process.env.MONGODB_DB_NAME}</dd></div><div className="flex justify-between"><dt>Guild check required</dt><dd className="font-mono">{process.env.REQUIRE_GUILD_MEMBERSHIP}</dd></div></dl></Card></>);
    default:
      notFound();
  }
}
