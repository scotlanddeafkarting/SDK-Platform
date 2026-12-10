import Link from 'next/link';
import { CalendarDays, Eye, MapPin, Video } from 'lucide-react';
import { PageTitle } from '@/components/dashboard';
import { requirePermission } from '@/lib/auth/session';
import { SectionTabs, allowedTabs } from '@/components/SectionTabs';
import { connectDb } from '@/lib/db';
import { MEETING_TYPE_LABEL, Meeting, quorumOf } from '@/lib/meetings';
import { scheduleMeeting } from './actions';

export const dynamic = 'force-dynamic';

const when = (d: Date) => new Date(d).toLocaleString('en-GB', { timeZone: 'Europe/London', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const MIN = { none: ['Not written', 'text-slate-500 ring-slate-200'], draft: ['Draft', 'bg-amber-50 text-amber-700 ring-amber-200'], approved: ['Approved', 'bg-emerald-50 text-emerald-700 ring-emerald-200'] } as const;
const field = 'mt-1 block h-10 w-full rounded-md border px-2 text-sm';

export default async function MeetingsPage() {
  const user = await requirePermission('governance.read');
  const canEdit = user.permissions.includes('meetings.manage');
  await connectDb();
  const now = new Date(Date.now() - 6 * 3600_000); // a meeting stays "upcoming" until 6 h after it starts
  const [upcoming, past] = await Promise.all([
    Meeting.find({ startsAt: { $gte: now } }).sort({ startsAt: 1 }).limit(20).lean(),
    Meeting.find({ startsAt: { $lt: now } }).sort({ startsAt: -1 }).limit(50).lean(),
  ]);
  const next = upcoming[0];

  return (
    <>
      <PageTitle title="Meetings & Decisions" intro="Plan board meetings, record attendance and approve minutes. Online meetings should use video so everyone can see signing clearly." />
      <SectionTabs tabs={allowedTabs(user.permissions, [{ href: '/staff/meetings', label: 'Meetings', perm: 'governance.read' }, { href: '/staff/voting', label: 'Votes & Decisions', perm: 'governance.read' }])} current="/staff/meetings" />
      <div className="flex flex-wrap items-start gap-5">
        <div className="min-w-0 flex-[999_1_560px] space-y-5">
          <section className="rounded-xl border-t-4 border-t-saltire bg-white p-6 shadow-sm ring-1 ring-slate-200">
            <p className="text-xs font-bold uppercase tracking-wide text-saltire">Next meeting</p>
            {!next ? <p className="mt-2 text-slate-600">No meeting scheduled.{canEdit ? ' Use “Schedule a meeting” below.' : ''}</p> : (() => {
              const q = quorumOf(next);
              return (
                <div className="mt-1 flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <h2 className="text-2xl font-bold text-ink">{next.title}</h2>
                    <p className="mt-2 flex items-center gap-2 text-sm text-slate-600"><CalendarDays className="h-4 w-4" aria-hidden="true" /> {when(next.startsAt)}</p>
                    {next.location && <p className="mt-1 flex items-center gap-2 text-sm text-slate-600"><MapPin className="h-4 w-4" aria-hidden="true" /> {next.location}</p>}
                    {next.videoLink && <p className="mt-1 flex items-center gap-2 text-sm"><Video className="h-4 w-4" aria-hidden="true" /> <a href={next.videoLink} target="_blank" rel="noopener noreferrer" className="font-semibold text-saltire hover:underline">Video call link</a></p>}
                    <p className={`mt-3 text-sm font-semibold ${q.met ? 'text-emerald-700' : 'text-amber-700'}`}>{q.met ? '✓ Quorum expected' : '! No quorum yet'}: {q.present} of {q.needed} trustees attending</p>
                  </div>
                  <Link href={`/staff/meetings/${String(next._id)}`} className="inline-flex h-11 items-center gap-2 rounded-md bg-saltire px-4 text-sm font-semibold text-white hover:bg-saltire-dark"><Eye className="h-4 w-4" aria-hidden="true" /> Open meeting</Link>
                </div>
              );
            })()}
          </section>

          {upcoming.length > 1 && (
            <section className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
              <h2 className="font-display text-sm font-bold uppercase tracking-wide text-ink">Also coming up</h2>
              <ul className="mt-3 divide-y divide-slate-100">
                {upcoming.slice(1).map((m) => (
                  <li key={String(m._id)} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <span><strong className="text-ink">{m.title}</strong> <span className="text-slate-500">· {when(m.startsAt)}</span></span>
                    <Link href={`/staff/meetings/${String(m._id)}`} className="font-semibold text-saltire hover:underline">View</Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {canEdit && (
            <section className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
              <h2 className="font-display text-sm font-bold uppercase tracking-wide text-ink">Schedule a meeting</h2>
              <form action={scheduleMeeting} className="mt-3 grid gap-3 sm:grid-cols-2">
                <label className="text-sm font-semibold">Title<input name="title" required maxLength={150} placeholder="e.g. Board meeting" className={field} /></label>
                <label className="text-sm font-semibold">Type<select name="type" defaultValue="board" className={field}>{Object.entries(MEETING_TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
                <label className="text-sm font-semibold">Date and time<input type="datetime-local" name="startsAt" required className={field} /></label>
                <label className="text-sm font-semibold">Place<input name="location" maxLength={200} placeholder="e.g. Lanarkshire Deaf Hub" className={field} /></label>
                <label className="text-sm font-semibold sm:col-span-2">Video call link (optional)<input type="url" name="videoLink" maxLength={300} placeholder="https://…" className={field} /></label>
                <p className="text-xs text-slate-500 sm:col-span-2">All trustees and officers from Management Profiles are added to the attendance list. A starter agenda is added — you can change it.</p>
                <button type="submit" className="h-11 rounded-md bg-saltire px-4 text-sm font-semibold text-white hover:bg-saltire-dark sm:col-span-2 sm:w-fit">Schedule meeting</button>
              </form>
            </section>
          )}
        </div>

        <section className="w-full max-w-md flex-[1_1_320px] rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
          <h2 className="font-display text-sm font-bold uppercase tracking-wide text-ink">Past meetings</h2>
          {past.length === 0 ? <p className="mt-3 text-sm text-slate-500">No past meetings recorded.</p> : (
            <ul className="mt-3 divide-y divide-slate-100">
              {past.map((m) => {
                const [label, tone] = MIN[m.minutesStatus];
                return (
                  <li key={String(m._id)}>
                    <Link href={`/staff/meetings/${String(m._id)}`} className="flex items-center justify-between gap-3 py-2.5 text-sm hover:bg-mist">
                      <span><strong className="block text-ink">{m.title}</strong><span className="text-xs text-slate-500">{MEETING_TYPE_LABEL[m.type]} · {new Date(m.startsAt).toLocaleDateString('en-GB', { timeZone: 'Europe/London' })}</span></span>
                      <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold ring-1 ${tone}`}>{label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="mt-4 text-xs text-slate-500">Approved minutes are locked. Changes after approval need a new Board decision.</p>
        </section>
      </div>
    </>
  );
}
