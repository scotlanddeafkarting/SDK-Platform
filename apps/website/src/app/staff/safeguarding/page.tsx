import Link from 'next/link';
import { isValidObjectId } from 'mongoose';
import { Lock, Mail, StickyNote } from 'lucide-react';
import { PageTitle, StatusBadge } from '@/components/dashboard';
import { audit } from '@/lib/audit';
import { requirePermission } from '@/lib/auth/session';
import { connectDb } from '@/lib/db';
import { AuditLog } from '@/lib/models';
import { REPORTER_ROLES, REPORT_STATUS_LABEL, SafeguardingNote, SafeguardingReport } from '@/lib/safeguarding';
import { addReportNote, setReportStatus } from './actions';

export const dynamic = 'force-dynamic';

const UNDER18 = { yes: 'Yes', no: 'No', unsure: 'Not sure' } as const;
const full = (d: Date) => new Date(d).toLocaleString('en-GB', { timeZone: 'Europe/London', dateStyle: 'medium', timeStyle: 'short' });
const short = (d: Date) => new Date(d).toLocaleDateString('en-GB', { timeZone: 'Europe/London', day: 'numeric', month: 'short' });
const LOG: Record<string, string> = {
  'safeguarding.report_received': 'Report received — Discord alert sent (no details)',
  'safeguarding.status_changed': 'Status changed',
  'safeguarding.note_added': 'Private note added',
};

export default async function SafeguardingReportsPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const user = await requirePermission('safeguarding.read');
  const canManage = user.permissions.includes('safeguarding.manage');
  const { id } = await searchParams;
  await connectDb();
  const list = await SafeguardingReport.find().sort({ createdAt: -1 }).limit(200).lean();
  const sel = (id && isValidObjectId(id) ? list.find((r) => String(r._id) === id) : undefined) ?? list[0];
  const [notes, log] = sel
    ? await Promise.all([
        SafeguardingNote.find({ reportId: String(sel._id) }).sort({ createdAt: 1 }).lean(),
        AuditLog.find({ targetId: String(sel._id), action: { $in: Object.keys(LOG) } }).sort({ createdAt: 1 }).limit(50).lean(),
      ])
    : [[], []];
  await audit({ actorAccountId: user.accountId, actorDiscordId: user.discordId, action: sel ? 'safeguarding.report_viewed' : 'safeguarding.list_viewed', targetId: sel ? String(sel._id) : null, reason: sel?.reference ?? null });

  const year = new Date().getFullYear();
  const tiles = [
    ['New', list.filter((r) => r.status === 'new').length, 'text-saltire'],
    ['In progress', list.filter((r) => r.status === 'in_progress').length, 'text-amber-700'],
    ['Involve under-18s (open)', list.filter((r) => r.status !== 'closed' && r.involvesUnder18 !== 'no').length, 'text-red-700'],
    [`Closed in ${year}`, list.filter((r) => r.status === 'closed' && new Date(r.updatedAt).getFullYear() === year).length, 'text-ink'],
  ] as const;
  const u18 = (r: { involvesUnder18: string }) => r.involvesUnder18 !== 'no';

  return (
    <>
      <PageTitle title="Safeguarding Reports" intro="Concerns from the public Safeguarding page. Only the Safeguarding Lead and Deputy can see this page. Every visit is recorded in the audit log." />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map(([label, n, tone]) => (
          <div key={label} className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
            <p className="text-xs font-bold uppercase text-slate-500">{label}</p>
            <p className={`mt-1 text-3xl font-bold ${tone}`}>{n}</p>
          </div>
        ))}
      </div>

      {list.length === 0 ? (
        <div className="rounded-xl bg-white p-6 shadow-sm ring-1 ring-slate-200"><p className="text-slate-600">No safeguarding reports have been received.</p></div>
      ) : (
        <div className="flex flex-wrap items-start gap-5">
          <section aria-label="Reports" className="w-full max-w-md flex-[1_1_340px] overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-slate-200">
            <ul className="divide-y divide-slate-100">
              {list.map((r) => {
                const active = sel && String(sel._id) === String(r._id);
                return (
                  <li key={String(r._id)}>
                    <Link href={`/staff/safeguarding?id=${String(r._id)}`} aria-current={active ? 'true' : undefined}
                      className={`block px-4 py-3 hover:bg-mist ${active ? `bg-blue-50 ${u18(r) ? 'shadow-[inset_3px_0_#ef4444]' : 'shadow-[inset_3px_0_#58b7ff]'}` : ''}`}>
                      <span className="flex justify-between gap-2"><code className="font-bold text-saltire">{r.reference}</code><span className="text-xs text-slate-500">{short(r.createdAt)}</span></span>
                      <span className="mt-1 block text-sm text-slate-600">{r.reporterName || 'Anonymous'} · {REPORTER_ROLES.find((x) => x.key === r.reporterRole)?.label}</span>
                      <span className="mt-2 flex flex-wrap gap-1.5">
                        <StatusBadge status={REPORT_STATUS_LABEL[r.status]} />
                        {u18(r) && <span className="rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-bold text-red-700 ring-1 ring-red-300">Under 18 {r.involvesUnder18 === 'unsure' ? '(not sure)' : 'involved'}</span>}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>

          {sel && (
            <section aria-label="Report" className={`min-w-0 flex-[999_1_460px] rounded-xl border-t-4 bg-white p-6 shadow-sm ring-1 ring-slate-200 ${u18(sel) ? 'border-t-red-500' : 'border-t-saltire'}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <code className="text-sm font-bold text-saltire">{sel.reference}</code>
                  <h2 className="mt-1 text-2xl font-bold text-ink">From {sel.reporterName || 'Anonymous'}</h2>
                  <p className="mt-1 text-sm text-slate-500">{REPORTER_ROLES.find((x) => x.key === sel.reporterRole)?.label} · received {full(sel.createdAt)}</p>
                </div>
                {canManage ? (
                  <form action={setReportStatus} className="flex items-end gap-2">
                    <input type="hidden" name="id" value={String(sel._id)} />
                    <label className="text-sm font-semibold">Status
                      <select name="status" defaultValue={sel.status} className="mt-1 block h-10 rounded-md border px-2 text-sm">
                        <option value="new">New</option><option value="in_progress">In progress</option><option value="closed">Closed</option>
                      </select>
                    </label>
                    <button type="submit" className="h-10 rounded-md bg-saltire px-3 text-sm font-semibold text-white hover:bg-saltire-dark">Save</button>
                  </form>
                ) : <StatusBadge status={REPORT_STATUS_LABEL[sel.status]} />}
              </div>

              <dl className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
                {([['Under 18', UNDER18[sel.involvesUnder18]], ['About', sel.concernAbout], ['When', sel.whenHappened], ['Where', sel.whereHappened]] as const).map(([k, v]) => (
                  <div key={k} className="rounded-lg bg-mist p-3">
                    <dt className="text-[11px] font-bold uppercase text-slate-500">{k}</dt>
                    <dd className={`mt-1 ${k === 'Under 18' && u18(sel) ? 'font-bold text-red-700' : 'text-ink'}`}>{v || '—'}</dd>
                  </div>
                ))}
              </dl>

              <h3 className="mt-5 font-display text-sm font-bold uppercase tracking-wide text-ink">What happened</h3>
              <p className="mt-2 whitespace-pre-wrap rounded-lg bg-mist p-4 text-[15px] leading-relaxed text-slate-700 ring-1 ring-slate-200">{sel.whatHappened}</p>

              {sel.reporterEmail && (
                <a href={`mailto:${sel.reporterEmail}?subject=${encodeURIComponent(`Your report ${sel.reference}`)}`} className="mt-4 inline-flex h-11 items-center gap-2 rounded-md border px-4 text-sm font-semibold text-slate-700 hover:bg-mist">
                  <Mail className="h-4 w-4" aria-hidden="true" /> Reply by email ({sel.reporterEmail})
                </a>
              )}

              <h3 className="mt-6 font-display text-sm font-bold uppercase tracking-wide text-ink">Case log</h3>
              <ol className="mt-2 space-y-1.5 border-l-2 border-slate-200 pl-4 text-sm text-slate-600">
                {log.length === 0 ? <li>No log entries yet.</li> : log.map((l) => (
                  <li key={String(l._id)}><span className="text-xs text-slate-500">{full(l.createdAt)}</span> — {LOG[l.action] ?? l.action}{l.action === 'safeguarding.status_changed' ? `: ${String(l.before)} → ${String(l.after)}` : ''}</li>
                ))}
              </ol>

              <h3 className="mt-6 font-display text-sm font-bold uppercase tracking-wide text-ink">Private notes</h3>
              <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500"><StickyNote className="h-3.5 w-3.5" aria-hidden="true" /> Actions taken, who was contacted, decisions.</p>
              {notes.length > 0 && (
                <ul className="mt-3 space-y-2">{notes.map((n) => (
                  <li key={String(n._id)} className="rounded-lg bg-amber-50 p-3 text-sm ring-1 ring-amber-200"><p className="text-xs text-slate-500"><strong>{n.authorName}</strong> · {full(n.createdAt)}</p><p className="mt-1 whitespace-pre-wrap">{n.text}</p></li>
                ))}</ul>
              )}
              {canManage && (
                <form action={addReportNote} className="mt-3 space-y-2">
                  <input type="hidden" name="id" value={String(sel._id)} />
                  <label className="sr-only" htmlFor="sg-note">Add a note</label>
                  <textarea id="sg-note" name="text" required maxLength={4000} rows={3} placeholder="Add a private note…" className="w-full rounded-md border p-2 text-sm" />
                  <button type="submit" className="rounded-md bg-saltire px-3 py-1.5 text-sm font-semibold text-white hover:bg-saltire-dark">Save note</button>
                </form>
              )}
              <p className="mt-5 flex items-center gap-1.5 text-xs text-slate-500"><Lock className="h-3.5 w-3.5" aria-hidden="true" /> Do not copy reports into Discord, WhatsApp or personal email. Keep records here.</p>
            </section>
          )}
        </div>
      )}
    </>
  );
}
