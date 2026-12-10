import Link from 'next/link';
import { PageTitle, StatusBadge } from '@/components/dashboard';
import { requirePermission } from '@/lib/auth/session';
import { checkPlatform, type SystemStatus } from '@/lib/platform';
import { ATLAS_FREE_MB, collLabel, storageReport } from '@/lib/storage';
import { clearJobs } from './actions';

export const dynamic = 'force-dynamic';

const STATUS_TEXT: Record<SystemStatus, string> = { connected: 'Connected', not_connected: 'Not connected', not_checked: 'Not checked', in_development: 'In development', planned: 'Planned' };
const BORDER: Record<SystemStatus, string> = { connected: 'border-t-emerald-500', not_connected: 'border-t-red-500', not_checked: 'border-t-amber-500', in_development: 'border-t-saltire', planned: 'border-t-slate-400' };
const KEEP: Record<string, string> = { audit_logs: '24 months (protected: 6 years)', sessions: 'Auto (expiry)', bot_jobs: '7 days after done', reportcases: 'Closed: clearable · Guardian auto-delete', modcases: 'Guardian auto-delete', enquiries: 'Until deleted by staff', finance_transactions: '6 years (legal)', memberonboardings: 'Kept (rules evidence)' };

export default async function PlatformStatus({ searchParams }: { searchParams: Promise<{ msg?: string; n?: string }> }) {
  const user = await requirePermission('platform.read');
  const canClean = user.permissions.includes('audit.manage');
  const { msg, n } = await searchParams;
  const [systems, storage] = await Promise.all([checkPlatform(), storageReport().catch(() => null)]);
  const pct = storage ? (storage.totalMb / ATLAS_FREE_MB) * 100 : 0;
  const bar = pct > 85 ? 'bg-red-500' : pct > 70 ? 'bg-amber-400' : 'bg-emerald-500';

  return <>
    <PageTitle title="Platform Status" intro="Live health of every SDK system and how much database space is used. 'Connected' is shown only after a real check succeeds." />
    {msg === 'jobs' ? <p role="status" className="mb-4 rounded-lg bg-emerald-50 p-3 text-sm font-semibold text-emerald-700 ring-1 ring-emerald-200">Removed {Number(n) || 0} finished bot jobs. This was logged.</p> : null}
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {systems.map((s) => <section key={s.name} className={`rounded-xl border-t-4 bg-white p-4 shadow-sm ring-1 ring-slate-200 ${BORDER[s.status]}`}>
        <div className="flex items-baseline justify-between gap-2"><h2 className="text-lg font-semibold text-ink">{s.name}</h2><StatusBadge status={STATUS_TEXT[s.status]} /></div>
        <p className="mt-2 text-sm text-slate-600">{s.detail}</p><p className="mt-1 text-xs text-slate-500">{s.stage}</p></section>)}
    </div>

    <div className="mt-6 flex flex-wrap items-start gap-5">
      <section className="min-w-0 flex-[3_1_560px] rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
        <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className="font-display text-sm font-bold uppercase tracking-wide text-ink">Database storage</h2><span className="text-xs text-slate-500">MongoDB Atlas free tier · limit {ATLAS_FREE_MB} MB · website + SDK Guardian</span></div>
        {!storage ? <p className="mt-3 text-sm text-red-700">Could not read database sizes.</p> : <>
          <p className="mt-3 font-display text-4xl font-bold text-ink">{storage.totalMb.toFixed(1)} MB <span className="text-lg font-normal text-slate-500">of {ATLAS_FREE_MB} MB ({pct.toFixed(1)}%)</span></p>
          <div role="img" aria-label={`${pct.toFixed(1)}% of ${ATLAS_FREE_MB} MB used`} className="mt-2 h-3.5 overflow-hidden rounded-full bg-mist ring-1 ring-slate-200"><div className={`h-full ${bar}`} style={{ width: `${Math.min(100, pct)}%` }} /></div>
          <p className="mt-1 text-xs text-slate-500">Amber at 70%, red at 85%.{storage.complete ? '' : ' Some sizes could not be measured (shown as —).'}</p>
          <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[560px] text-left text-sm"><caption className="sr-only">Database collections by size</caption>
            <thead><tr className="border-b border-slate-200 text-xs uppercase text-slate-500"><th scope="col" className="px-2 py-2">Collection</th><th scope="col" className="px-2 py-2">Records</th><th scope="col" className="px-2 py-2">Size</th><th scope="col" className="px-2 py-2">Kept for</th><th scope="col" className="px-2 py-2"><span className="sr-only">Action</span></th></tr></thead>
            <tbody className="divide-y divide-slate-100">{storage.cols.map((c) => <tr key={`${c.db}-${c.name}`}>
              <td className="px-2 py-2"><span className="font-semibold text-ink">{collLabel(c.name)}</span><span className="block text-[11px] text-slate-500">{c.db} · {c.name}</span></td>
              <td className="px-2 py-2">{c.count.toLocaleString('en-GB')}</td><td className="px-2 py-2">{c.mb === null ? '—' : `${c.mb.toFixed(2)} MB`}</td><td className="px-2 py-2 text-xs text-slate-600">{KEEP[c.name] ?? '—'}</td>
              <td className="px-2 py-2 text-right">{canClean && c.name === 'bot_jobs' ? <form action={clearJobs}><button type="submit" className="h-8 rounded-md px-3 text-xs font-semibold ring-1 ring-slate-300 hover:bg-mist">Clear finished</button></form>
                : canClean && c.name === 'audit_logs' ? <Link href="/staff/audit?tab=web&clear=1" className="inline-flex h-8 items-center rounded-md px-3 text-xs font-semibold ring-1 ring-slate-300 hover:bg-mist">Run retention</Link>
                : canClean && c.name === 'reportcases' ? <Link href="/staff/audit?tab=discord&clear=1" className="inline-flex h-8 items-center rounded-md px-3 text-xs font-semibold ring-1 ring-slate-300 hover:bg-mist">Run retention</Link> : null}</td></tr>)}</tbody></table></div>
        </>}
      </section>
      <section className="flex-[1_1_280px] rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
        <h2 className="font-display text-sm font-bold uppercase tracking-wide text-ink">Space-saving rules</h2>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-slate-600">
          <li>Expired sign-in sessions delete themselves.</li>
          <li>Finished bot jobs: clear after 7 days.</li>
          <li>Moderation cases and reports: SDK Guardian deletes them on its own schedule.</li>
          <li>Audit log: clear after 24 months; protected entries after 6 years.</li>
          <li>Photos are stored small (WebP, 480×600).</li>
        </ul>
        <p className="mt-3 text-xs text-amber-700">These times are suggestions until the Board agrees a retention policy.</p>
      </section>
    </div>
  </>;
}
