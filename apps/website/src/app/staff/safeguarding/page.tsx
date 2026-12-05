import { Lock } from 'lucide-react';
import { Card, PageTitle, StatusBadge } from '@/components/dashboard';
import { audit } from '@/lib/audit';
import { requirePermission } from '@/lib/auth/session';
import { connectDb } from '@/lib/db';
import { REPORTER_ROLES, REPORT_STATUS_LABEL, SafeguardingReport } from '@/lib/safeguarding';
import { setReportStatus } from './actions';

export const dynamic = 'force-dynamic';

const UNDER18 = { yes: 'Yes', no: 'No', unsure: 'Not sure' } as const;

export default async function SafeguardingReportsPage() {
  const user = await requirePermission('safeguarding.read');
  const canManage = user.permissions.includes('safeguarding.manage');
  await connectDb();
  const list = await SafeguardingReport.find().sort({ createdAt: -1 }).limit(200).lean();
  // Record who opened the safeguarding list (no content).
  await audit({ actorAccountId: user.accountId, actorDiscordId: user.discordId, action: 'safeguarding.list_viewed', after: list.length });

  return (
    <>
      <PageTitle title="Safeguarding Reports" intro="Concerns sent from the public Safeguarding page. Only the Designated Safeguarding Lead and Deputy can see this page. Every visit is recorded in the audit log." />
      <p className="mb-4 flex items-center gap-2 text-sm text-slate-500"><Lock className="h-4 w-4" aria-hidden="true" /> Do not copy these reports into Discord, WhatsApp or email. Keep records here.</p>
      {list.length === 0 ? (
        <Card title="No reports"><p className="text-slate-600">No safeguarding reports have been received.</p></Card>
      ) : (
        <div className="space-y-4">
          {list.map((r) => (
            <article key={String(r._id)} className={`rounded-xl bg-white p-5 shadow-sm ring-1 ${r.involvesUnder18 !== 'no' ? 'ring-red-300' : 'ring-slate-200'}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-sm font-bold text-saltire">{r.reference}</p>
                  <p className="mt-1 text-sm text-slate-600">
                    From: <strong>{r.reporterName || 'Anonymous'}</strong> · {REPORTER_ROLES.find((x) => x.key === r.reporterRole)?.label}
                    {r.reporterEmail && <> · <a href={`mailto:${r.reporterEmail}`} className="text-saltire hover:underline">{r.reporterEmail}</a></>}
                  </p>
                  <p className={`mt-1 text-sm font-semibold ${r.involvesUnder18 !== 'no' ? 'text-red-700' : 'text-slate-600'}`}>Under 18 involved: {UNDER18[r.involvesUnder18]}</p>
                </div>
                <div className="text-right text-xs text-slate-500">
                  <StatusBadge status={REPORT_STATUS_LABEL[r.status]} />
                  <p className="mt-1">{new Date(r.createdAt).toLocaleString('en-GB', { timeZone: 'Europe/London' })}</p>
                </div>
              </div>
              <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-3">
                <div><dt className="text-xs font-semibold uppercase text-slate-500">About</dt><dd>{r.concernAbout || '—'}</dd></div>
                <div><dt className="text-xs font-semibold uppercase text-slate-500">When</dt><dd>{r.whenHappened || '—'}</dd></div>
                <div><dt className="text-xs font-semibold uppercase text-slate-500">Where</dt><dd>{r.whereHappened || '—'}</dd></div>
              </dl>
              <p className="mt-3 whitespace-pre-wrap rounded-lg bg-mist p-3 text-sm text-slate-700">{r.whatHappened}</p>
              {canManage && (
                <form action={setReportStatus} className="mt-3 flex items-center justify-end gap-2">
                  <input type="hidden" name="id" value={String(r._id)} />
                  <label className="sr-only" htmlFor={`sg-${String(r._id)}`}>Status</label>
                  <select id={`sg-${String(r._id)}`} name="status" defaultValue={r.status} className="rounded border border-slate-300 px-2 py-1 text-sm">
                    <option value="new">New</option><option value="in_progress">In progress</option><option value="closed">Closed</option>
                  </select>
                  <button type="submit" className="rounded bg-saltire px-3 py-1 text-xs font-semibold text-white hover:bg-saltire-dark">Save</button>
                </form>
              )}
            </article>
          ))}
        </div>
      )}
    </>
  );
}
