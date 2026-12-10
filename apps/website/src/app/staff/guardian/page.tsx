import Link from 'next/link';
import { Lock } from 'lucide-react';
import { Card, DataTable, PageTitle, StatusBadge } from '@/components/dashboard';
import { audit } from '@/lib/audit';
import { requirePermission } from '@/lib/auth/session';
import { SectionTabs, allowedTabs } from '@/components/SectionTabs';
import { CASE_LABEL, CASE_TYPES, REPORT_LABEL, guardianStatus, listModCases, listReports, monthSummary, namesFor, searchMemberIds, type CaseType } from '@/lib/guardian';

export const dynamic = 'force-dynamic';

const fmt = (d: Date | null | undefined) => (d ? new Date(d).toLocaleDateString('en-GB', { timeZone: 'Europe/London' }) : '—');
const uptime = (d: Date | null) => {
  if (!d) return null;
  const m = Math.floor((Date.now() - new Date(d).getTime()) / 60000);
  return m >= 1440 ? `${Math.floor(m / 1440)} days` : m >= 60 ? `${Math.floor(m / 60)} h` : `${m} min`;
};

export default async function GuardianPage({ searchParams }: { searchParams: Promise<{ type?: string; q?: string }> }) {
  const user = await requirePermission('moderation.manage');
  const canReports = user.permissions.includes('safeguarding.read');
  const { type: rawType, q: rawQ } = await searchParams;
  const type = (CASE_TYPES as readonly string[]).includes(rawType ?? '') ? (rawType as CaseType) : undefined;
  const q = (rawQ ?? '').slice(0, 60).trim();

  const status = await guardianStatus();
  let cases: Awaited<ReturnType<typeof listModCases>> = [];
  let reports: Awaited<ReturnType<typeof listReports>> = [];
  let summary: Awaited<ReturnType<typeof monthSummary>> | null = null;
  let error = false;
  try {
    const targetIds = q ? await searchMemberIds(q) : undefined;
    [cases, summary, reports] = await Promise.all([
      listModCases({ type, targetIds }),
      monthSummary(),
      canReports ? listReports() : Promise.resolve([]),
    ]);
  } catch (err) {
    console.error('[guardian] could not read records:', err instanceof Error ? err.message : 'unknown error');
    error = true;
  }
  const names = await namesFor([...cases.flatMap((c) => [c.targetId, c.moderatorId]), ...reports.flatMap((r) => [r.reporterId, r.reportedId, r.handlerId])]);
  const who = (id: string | null) => (id ? names.get(id) ?? <span className="font-mono text-xs">{id}</span> : '—');

  await audit({ actorAccountId: user.accountId, actorDiscordId: user.discordId, action: 'guardian.records_viewed', after: { cases: cases.length, reports: canReports ? reports.length : 'hidden' } });

  return (
    <>
      <PageTitle title="Discord Reports" intro="Read-only view of Guardian's moderation records. Take moderation actions in Discord with Guardian, not here." />
      <SectionTabs tabs={allowedTabs(user.permissions, [{ href: '/staff/reports', label: 'Reports', perm: 'safeguarding.read' }, { href: '/staff/guardian', label: 'Moderation cases', perm: 'moderation.manage' }])} current="/staff/guardian" />
      <div className="mb-6 flex flex-wrap items-center gap-3 rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
        <StatusBadge status={status.online ? 'Online' : 'Offline'} />
        <span className="text-sm text-slate-600">{status.detail}{status.online && uptime(status.startedAt) ? ` · up ${uptime(status.startedAt)}` : ''}</span>
      </div>

      {error ? (
        <Card title="Records unavailable"><p className="text-slate-600">Could not read Guardian's database. Check that the website's database user can read the <code>{process.env.GUARDIAN_DB_NAME || 'sdk-guardian'}</code> database.</p></Card>
      ) : (
        <>
          {summary && (
            <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-5">
              {([['Warnings', summary.byType.warn], ['Timeouts', summary.byType.timeout], ['Kicks', summary.byType.kick], ['Bans', summary.byType.ban]] as const).map(([l, n]) => (
                <div key={l} className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200"><p className="text-xs font-semibold uppercase text-slate-500">{l} this month</p><p className="mt-1 text-2xl font-bold">{n ?? 0}</p></div>
              ))}
              {canReports && <div className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200"><p className="text-xs font-semibold uppercase text-slate-500">Open reports</p><p className="mt-1 text-2xl font-bold">{summary.openReports}</p></div>}
            </div>
          )}

          <Card title="Moderation Cases">
            <form method="get" className="mb-4 flex flex-wrap items-end gap-2">
              <label className="text-sm font-semibold">Type
                <select name="type" defaultValue={type ?? ''} className="ml-2 rounded border border-slate-300 px-2 py-1 text-sm">
                  <option value="">All types</option>
                  {CASE_TYPES.map((t) => <option key={t} value={t}>{CASE_LABEL[t]}</option>)}
                </select>
              </label>
              <label className="text-sm font-semibold">Member
                <input name="q" defaultValue={q} placeholder="Name or Discord ID" className="ml-2 rounded border border-slate-300 px-2 py-1 text-sm" />
              </label>
              <button type="submit" className="rounded bg-saltire px-3 py-1.5 text-xs font-semibold text-white hover:bg-saltire-dark">Filter</button>
              {(type || q) && <Link href="/staff/guardian" className="text-xs font-semibold text-saltire hover:underline">Clear</Link>}
            </form>
            {cases.length === 0 ? <p className="text-slate-500">No moderation cases{type || q ? ' match this filter' : ' yet'}.</p> : (
              <DataTable caption="Guardian moderation cases" headers={['#', 'Type', 'Member', 'Moderator', 'Reason', 'Date', 'Status']} rows={cases.map((c) => [
                c.caseNumber,
                <>{CASE_LABEL[c.type] ?? c.type}{c.durationMinutes ? ` (${c.durationMinutes} min)` : ''}{c.messageCount ? ` (${c.messageCount} msgs)` : ''}</>,
                who(c.targetId), who(c.moderatorId), c.reason, fmt(c.createdAt),
                <StatusBadge key="s" status={c.status === 'active' ? 'Active' : 'Revoked'} />,
              ])} />
            )}
          </Card>

          {canReports && (
            <div className="mt-6">
              <Card title="Member Reports">
                <p className="mb-3 flex items-center gap-2 text-xs text-slate-500"><Lock className="h-3.5 w-3.5" aria-hidden="true" /> Safeguarding staff only. Report messages and transcripts stay in the private Discord channels.</p>
                {reports.length === 0 ? <p className="text-slate-500">No member reports.</p> : (
                  <DataTable caption="Guardian member reports" headers={['#', 'Status', 'Reported by', 'About', 'Handler', 'Opened', 'Closed']} rows={reports.map((r) => [
                    r.caseNumber, <StatusBadge key="s" status={REPORT_LABEL[r.status] ?? r.status} />, who(r.reporterId), who(r.reportedId), who(r.handlerId), fmt(r.createdAt), fmt(r.closedAt),
                  ])} />
                )}
              </Card>
            </div>
          )}
        </>
      )}
    </>
  );
}
