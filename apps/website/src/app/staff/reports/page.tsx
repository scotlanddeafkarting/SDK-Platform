import { redirect } from 'next/navigation';
import Link from 'next/link';
import { Eye, Lock, RotateCcw } from 'lucide-react';
import { Card, DataTable, PageTitle, StatusBadge } from '@/components/dashboard';
import { audit } from '@/lib/audit';
import { getCurrentUser, requirePermission } from '@/lib/auth/session';
import { SectionTabs, allowedTabs } from '@/components/SectionTabs';
import { KIND_LABEL, STATUS_LABEL, listReportCases } from '@/lib/discord-reports';
import { namesFor } from '@/lib/guardian';
import { resetNumbering } from './actions';
import { AutoRefresh } from './AutoRefresh';
import { BulkDelete } from './BulkDelete';

export const dynamic = 'force-dynamic';

const fmt = (d: Date | null | undefined) => (d ? new Date(d).toLocaleString('en-GB', { timeZone: 'Europe/London', dateStyle: 'short', timeStyle: 'short' }) : '—');

export default async function DiscordReportsPage({ searchParams }: { searchParams: Promise<{ reset?: string; show?: string }> }) {
  {
    // Menu item is shared with another tab: send people to the tab they are allowed to open.
    const me = await getCurrentUser();
    if (me && !me.permissions.includes('safeguarding.read') && me.permissions.includes('moderation.manage')) redirect('/staff/guardian');
  }
  const user = await requirePermission('safeguarding.read');
  const canManage = user.permissions.includes('safeguarding.manage');
  const { reset, show } = await searchParams;
  let cases: Awaited<ReturnType<typeof listReportCases>> = [];
  let error = false;
  try { cases = await listReportCases(); } catch { error = true; }
  const visible = show === 'closed' ? cases.filter((c) => c.status === 'resolved' || c.status === 'closed') : show === 'all' ? cases : cases.filter((c) => c.status === 'open' || c.status === 'taken');
  const names = await namesFor(cases.flatMap((c) => [c.reporterId, c.reportedId, c.handlerId]));
  const who = (id: string | null) => (id ? names.get(id) ?? <span className="font-mono text-xs">{id}</span> : '—');
  await audit({ actorAccountId: user.accountId, actorDiscordId: user.discordId, action: 'report.list_viewed', after: cases.length });

  const tab = (key: string | undefined, label: string) => (
    <Link href={key ? `/staff/reports?show=${key}` : '/staff/reports'} aria-current={show === key ? 'page' : undefined}
      className={`rounded-md px-3 py-1.5 text-sm font-semibold ${show === key ? 'bg-saltire text-white' : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-mist'}`}>{label}</Link>
  );

  return (
    <>
      <AutoRefresh seconds={15} />
      <PageTitle title="Discord Reports" intro="Reports from SDK Guardian (#report-an-issue, /report and Apps → Report). Open a case to read the conversation, reply, claim or close it." />
      <SectionTabs tabs={allowedTabs(user.permissions, [{ href: '/staff/reports', label: 'Reports', perm: 'safeguarding.read' }, { href: '/staff/guardian', label: 'Moderation cases', perm: 'moderation.manage' }])} current="/staff/reports" />
      <p className="mb-4 flex items-center gap-2 text-sm text-slate-500"><Lock className="h-4 w-4" aria-hidden="true" /> Safeguarding staff only. Every visit and action is recorded in the audit log.</p>
      {reset === 'done' && <p role="status" className="mb-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800 ring-1 ring-emerald-200">Numbering reset. The next report will be <strong>Report Case #1</strong>.</p>}
      {reset === 'blocked' && <p role="alert" className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">Numbering can only be reset when there are <strong>no reports left</strong>. Close and delete the old reports first, so case numbers never repeat.</p>}
      <div className="mb-4 flex flex-wrap gap-2">{tab(undefined, 'Open')}{tab('closed', 'Closed')}{tab('all', 'All')}</div>
      {error ? <Card title="Reports unavailable"><p className="text-slate-600">Could not read Guardian’s database.</p></Card> : (
        <Card title={`${visible.length} report${visible.length === 1 ? '' : 's'}`}>
          {visible.length === 0 ? <p className="text-slate-500">No reports here.</p> : (
            <DataTable caption="Discord report cases" headers={['Case', 'Type', 'Status', 'Reported by', 'About', 'Handler', 'Opened', '']} rows={visible.map((c) => [
              <Link key="l" href={`/staff/reports/${c.caseNumber}`} className="font-semibold text-saltire hover:underline">#{c.caseNumber}</Link>,
              c.kind ? KIND_LABEL[c.kind] : 'Member reported',
              <StatusBadge key="s" status={STATUS_LABEL[c.status]} />,
              who(c.reporterId), c.subject || who(c.reportedId), who(c.handlerId), fmt(c.createdAt),
              <Link key="v" href={`/staff/reports/${c.caseNumber}`} aria-label={`View Report Case #${c.caseNumber}`} className="inline-flex items-center gap-1.5 rounded-md bg-saltire px-3 py-1.5 text-xs font-semibold text-white hover:bg-saltire-dark focus:outline-none focus:ring-2 focus:ring-sky-400">
                <Eye className="h-3.5 w-3.5" aria-hidden="true" /> View
              </Link>,
            ])} />
          )}
        </Card>
      )}
      {canManage && show === 'closed' && (
        <div className="mt-6">
          <Card title="Delete closed reports">
            <BulkDelete rows={visible.map((c) => ({ caseNumber: c.caseNumber, label: `${c.kind ? KIND_LABEL[c.kind] : 'Member reported'} · ${STATUS_LABEL[c.status]}`, closed: fmt(c.closedAt) }))} />
          </Card>
        </div>
      )}
      {canManage && (
        <div className="mt-6">
          <Card title="Reset report numbering">
            <p className="text-sm text-slate-600">Start again from <strong>Report Case #1</strong> (for example after testing). This only works when <strong>all</strong> reports have been closed and deleted, so two cases never share a number. Currently: <strong>{cases.length}</strong> report{cases.length === 1 ? '' : 's'} stored.</p>
            <form action={resetNumbering} className="mt-3">
              <button type="submit" disabled={cases.length > 0} className="inline-flex items-center gap-2 rounded-md border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-mist disabled:cursor-not-allowed disabled:opacity-50">
                <RotateCcw className="h-4 w-4" aria-hidden="true" /> Reset to Report Case #1
              </button>
            </form>
          </Card>
        </div>
      )}
    </>
  );
}
