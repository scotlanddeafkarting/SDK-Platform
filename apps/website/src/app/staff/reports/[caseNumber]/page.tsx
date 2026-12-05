import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, Lock, StickyNote } from 'lucide-react';
import { Card, PageTitle, StatusBadge } from '@/components/dashboard';
import { audit } from '@/lib/audit';
import { requirePermission } from '@/lib/auth/session';
import { connectDb } from '@/lib/db';
import { KIND_LABEL, ReportNote, STATUS_LABEL, getReportCase, recentJobs } from '@/lib/discord-reports';
import { namesFor } from '@/lib/guardian';
import { addNote, claimFromWebsite, closeFromWebsite, replyToReport } from '../actions';
import { AutoRefresh } from '../AutoRefresh';
import { DeleteReportButton } from '../DeleteReportButton';

export const dynamic = 'force-dynamic';

const fmt = (d: Date | null | undefined) => (d ? new Date(d).toLocaleString('en-GB', { timeZone: 'Europe/London', dateStyle: 'short', timeStyle: 'short' }) : '—');
const JOB_LABEL: Record<string, string> = { 'report.reply': 'Reply', 'report.claim': 'Claim', 'report.close': 'Close', 'report.delete': 'Delete' };

export default async function ReportCasePage({ params }: { params: Promise<{ caseNumber: string }> }) {
  const user = await requirePermission('safeguarding.read');
  const canManage = user.permissions.includes('safeguarding.manage');
  const caseNumber = Number.parseInt((await params).caseNumber, 10);
  if (!Number.isInteger(caseNumber) || caseNumber < 1) notFound();
  const report = await getReportCase(caseNumber);
  if (!report) notFound();
  await connectDb();
  const lines = report.transcript ?? [];
  const mentioned = lines.flatMap((l) => [...l.text.matchAll(/<@!?(\d{15,25})>/g)].map((m) => m[1] ?? ''));
  const [notes, jobs, names] = await Promise.all([
    ReportNote.find({ caseNumber }).sort({ createdAt: 1 }).lean(),
    recentJobs(caseNumber),
    namesFor([report.reporterId, report.reportedId, report.handlerId, ...lines.map((l) => l.authorId), ...mentioned]),
  ]);
  // Discord formatting → readable text: mentions become names, ** bold markers removed.
  const readable = (t: string) => t
    .replace(/<@!?(\d{15,25})>/g, (_, id: string) => `@${names.get(id) ?? 'member'}`)
    .replace(/<@&\d{15,25}>/g, '@Safeguarding Officer')
    .replace(/<#\d{15,25}>/g, '#report channel')
    .replace(/\*\*(.+?)\*\*/g, '$1');
  const who = (id: string | null) => (id ? names.get(id) ?? <span className="font-mono text-xs">{id}</span> : '—');
  await audit({ actorAccountId: user.accountId, actorDiscordId: user.discordId, action: 'report.case_viewed', targetId: `report-${caseNumber}` });

  const isOpen = report.status === 'open' || report.status === 'taken';

  return (
    <>
      <AutoRefresh seconds={8} />
      <Link href="/staff/reports" className="mb-4 inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-mist focus:outline-none focus:ring-2 focus:ring-sky-400"><ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to all reports</Link>
      <PageTitle title={`Report Case #${caseNumber}`} intro={report.kind ? KIND_LABEL[report.kind] : 'Member reported'} />

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <Card title="Conversation">
            <p className="mb-3 text-xs text-slate-500">Copied live from the Discord channel. Updates every few seconds.</p>
            {lines.length === 0 ? <p className="text-slate-500">No messages copied yet. (Reports opened before 5 Dec 2026 have no copy.)</p> : (
              <ol className="max-h-[60vh] space-y-3 overflow-y-auto pr-1" aria-label="Conversation">
                {lines.map((l, i) => (
                  <li key={i} className={`rounded-lg border-l-4 p-3 text-sm ring-1 ${l.staff ? 'border-l-sky-400 bg-blue-50 ring-blue-200' : 'border-l-slate-400 bg-mist ring-slate-200'}`}>
                    <p className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="font-semibold text-ink">{names.get(l.authorId) ?? l.authorName}{l.staff && <span className="ml-1.5 rounded bg-saltire px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">Staff</span>}</span>
                      <span className="text-xs text-slate-500">{fmt(l.at)}</span>
                    </p>
                    {l.text && <p className="mt-1 whitespace-pre-wrap text-slate-700">{readable(l.text)}</p>}
                    {l.attachments?.length > 0 && <p className="mt-1 text-xs text-slate-500">📎 {l.attachments.join(', ')} (open in Discord)</p>}
                  </li>
                ))}
              </ol>
            )}
          </Card>

          {canManage && isOpen && (
            <Card title="Reply in Discord">
              <form action={replyToReport} className="space-y-3">
                <input type="hidden" name="caseNumber" value={caseNumber} />
                <label className="block text-sm font-semibold">Your reply
                  <textarea name="text" required maxLength={4000} rows={4} className="mt-1 w-full rounded-md border border-slate-300 p-2 text-sm" placeholder="Shown in the report channel as Guardian, with your name." />
                </label>
                <button type="submit" className="rounded-md bg-saltire px-4 py-2 text-sm font-semibold text-white hover:bg-saltire-dark">Send reply</button>
              </form>
            </Card>
          )}

          <Card title="Private staff notes">
            <p className="mb-3 flex items-center gap-1.5 text-xs text-slate-500"><StickyNote className="h-3.5 w-3.5" aria-hidden="true" /> Website only — never shown in Discord or to the reporter.</p>
            {notes.length === 0 ? <p className="text-sm text-slate-500">No notes yet.</p> : (
              <ul className="space-y-2">{notes.map((n) => <li key={String(n._id)} className="rounded-lg bg-amber-50 p-3 text-sm ring-1 ring-amber-200"><p className="text-xs text-slate-500"><strong>{n.authorName}</strong> · {fmt(n.createdAt)}</p><p className="mt-1 whitespace-pre-wrap">{n.text}</p></li>)}</ul>
            )}
            {canManage && (
              <form action={addNote} className="mt-3 space-y-2">
                <input type="hidden" name="caseNumber" value={caseNumber} />
                <label className="sr-only" htmlFor="note">New note</label>
                <textarea id="note" name="text" required maxLength={2000} rows={3} className="w-full rounded-md border border-slate-300 p-2 text-sm" placeholder="Add a private note…" />
                <button type="submit" className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-semibold hover:bg-mist">Add note</button>
              </form>
            )}
          </Card>
        </div>

        <aside className="space-y-6">
          <Card title="Case details">
            <dl className="space-y-2 text-sm">
              <div><dt className="text-xs font-semibold uppercase text-slate-500">Status</dt><dd><StatusBadge status={STATUS_LABEL[report.status]} /></dd></div>
              <div><dt className="text-xs font-semibold uppercase text-slate-500">Reported by</dt><dd>{who(report.reporterId)}</dd></div>
              <div><dt className="text-xs font-semibold uppercase text-slate-500">About</dt><dd>{report.subject || who(report.reportedId)}</dd></div>
              <div><dt className="text-xs font-semibold uppercase text-slate-500">Handler</dt><dd>{who(report.handlerId)}</dd></div>
              <div><dt className="text-xs font-semibold uppercase text-slate-500">Opened</dt><dd>{fmt(report.createdAt)}</dd></div>
              {report.closedAt && <div><dt className="text-xs font-semibold uppercase text-slate-500">Closed</dt><dd>{fmt(report.closedAt)}{report.closeReason ? ` — ${report.closeReason}` : ''}</dd></div>}
              {report.details && <div><dt className="text-xs font-semibold uppercase text-slate-500">Report text</dt><dd className="whitespace-pre-wrap rounded bg-mist p-2">{report.details}</dd></div>}
            </dl>
          </Card>

          {canManage && (
            <Card title="Actions">
              <div className="space-y-4">
                {report.status === 'open' && (
                  <form action={claimFromWebsite}><input type="hidden" name="caseNumber" value={caseNumber} />
                    <button type="submit" className="w-full rounded-md bg-saltire px-4 py-2 text-sm font-semibold text-white hover:bg-saltire-dark">✋ Claim this case</button>
                  </form>
                )}
                {isOpen && (
                  <form action={closeFromWebsite} className="space-y-2">
                    <input type="hidden" name="caseNumber" value={caseNumber} />
                    <label className="block text-sm font-semibold">Close as
                      <select name="outcome" defaultValue="resolved" className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5 text-sm">
                        <option value="resolved">✅ Resolved</option><option value="closed">🔒 Closed without action</option>
                      </select>
                    </label>
                    <label className="block text-sm font-semibold">Reason <span className="font-normal text-slate-500">(optional)</span>
                      <input name="reason" maxLength={500} className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5 text-sm" />
                    </label>
                    <button type="submit" className="w-full rounded-md border border-red-300 px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-50">Close case (saves transcript)</button>
                  </form>
                )}
                {!isOpen && <DeleteReportButton caseNumber={caseNumber} />}
              </div>
            </Card>
          )}

          {jobs.length > 0 && (
            <Card title="Recent website actions">
              <ul className="space-y-1.5 text-xs">{jobs.map((j, i) => (
                <li key={i} className="flex justify-between gap-2"><span>{JOB_LABEL[j.type] ?? j.type} · {j.actorName}</span>
                  <span className={j.status === 'failed' ? 'font-semibold text-red-700' : j.status === 'done' ? 'text-emerald-700' : 'text-amber-700'} title={j.error}>{j.status === 'failed' ? `Failed: ${j.error ?? ''}` : j.status === 'done' ? 'Done' : 'Waiting for Guardian…'}</span></li>
              ))}</ul>
            </Card>
          )}
          <p className="flex items-center gap-1.5 text-xs text-slate-500"><Lock className="h-3.5 w-3.5" aria-hidden="true" /> Actions run in Discord through Guardian within a few seconds.</p>
        </aside>
      </div>
    </>
  );
}
