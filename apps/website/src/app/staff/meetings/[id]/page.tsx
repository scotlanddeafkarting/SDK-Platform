import Link from 'next/link';
import { notFound } from 'next/navigation';
import { isValidObjectId } from 'mongoose';
import { ArrowLeft, CalendarDays, Lock, MapPin, Trash2, Video } from 'lucide-react';
import { PageTitle } from '@/components/dashboard';
import { requirePermission } from '@/lib/auth/session';
import { connectDb } from '@/lib/db';
import { ATTENDANCE_LABEL, MEETING_TYPE_LABEL, Meeting, quorumOf } from '@/lib/meetings';
import { addAgendaItem, approveMinutes, removeAgendaItem, saveMinutes, setAttendance } from '../actions';

export const dynamic = 'force-dynamic';

const TONE = { attending: 'bg-emerald-50 text-emerald-700 ring-emerald-200', apologies: 'bg-amber-50 text-amber-700 ring-amber-200', absent: 'bg-red-50 text-red-700 ring-red-300', no_reply: 'text-slate-500 ring-slate-200' } as const;
const when = (d: Date) => new Date(d).toLocaleString('en-GB', { timeZone: 'Europe/London', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const card = 'rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200';
const h2 = 'font-display text-sm font-bold uppercase tracking-wide text-ink';

export default async function MeetingPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission('governance.read');
  const canEdit = user.permissions.includes('meetings.manage');
  const { id } = await params;
  if (!isValidObjectId(id)) notFound();
  await connectDb();
  const m = await Meeting.findById(id).lean();
  if (!m) notFound();
  const q = quorumOf(m);
  const locked = m.minutesStatus === 'approved';

  return (
    <>
      <Link href="/staff/meetings" className="mb-4 inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-mist"><ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to meetings</Link>
      <PageTitle title={m.title} intro={MEETING_TYPE_LABEL[m.type]} />
      <div className="mb-5 flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-600">
        <span className="flex items-center gap-2"><CalendarDays className="h-4 w-4" aria-hidden="true" /> {when(m.startsAt)}</span>
        {m.location && <span className="flex items-center gap-2"><MapPin className="h-4 w-4" aria-hidden="true" /> {m.location}</span>}
        {m.videoLink && <a href={m.videoLink} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 font-semibold text-saltire hover:underline"><Video className="h-4 w-4" aria-hidden="true" /> Video call link</a>}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className={card}>
          <h2 className={h2}>Agenda</h2>
          <ol className="mt-3 space-y-2 text-sm">
            {m.agenda.map((a, i) => (
              <li key={`${i}-${a}`} className="flex items-start justify-between gap-2 rounded-lg bg-mist px-3 py-2">
                <span><strong className="mr-2 text-saltire">{i + 1}.</strong>{a}</span>
                {canEdit && (
                  <form action={removeAgendaItem}><input type="hidden" name="id" value={id} /><input type="hidden" name="index" value={i} />
                    <button type="submit" aria-label={`Remove agenda item: ${a}`} className="rounded p-1 text-red-700 hover:bg-red-50"><Trash2 className="h-4 w-4" aria-hidden="true" /></button>
                  </form>
                )}
              </li>
            ))}
          </ol>
          {canEdit && (
            <form action={addAgendaItem} className="mt-3 flex gap-2">
              <input type="hidden" name="id" value={id} />
              <label className="sr-only" htmlFor="agenda-item">New agenda item</label>
              <input id="agenda-item" name="item" required maxLength={300} placeholder="New agenda item" className="h-10 flex-1 rounded-md border px-3 text-sm" />
              <button type="submit" className="h-10 rounded-md bg-saltire px-3 text-sm font-semibold text-white hover:bg-saltire-dark">Add</button>
            </form>
          )}
        </section>

        <section className={card}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className={h2}>Attendance</h2>
            <span className={`text-sm font-semibold ${q.met ? 'text-emerald-700' : 'text-amber-700'}`}>{q.met ? '✓ Quorum met' : '! No quorum'} — {q.present} of {q.needed} trustees attending</span>
          </div>
          <ul className="mt-3 divide-y divide-slate-100 text-sm">
            {m.attendees.map((a) => (
              <li key={a.profileId} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span><strong className="text-ink">{a.name}</strong> <span className="text-xs text-slate-500">{a.role}{a.isTrustee ? ' · trustee' : ''}</span></span>
                {canEdit ? (
                  <form action={setAttendance} className="flex gap-1.5">
                    <input type="hidden" name="id" value={id} /><input type="hidden" name="profileId" value={a.profileId} />
                    <label className="sr-only" htmlFor={`att-${a.profileId}`}>Attendance for {a.name}</label>
                    <select id={`att-${a.profileId}`} name="status" defaultValue={a.status} className="h-8 rounded border px-1 text-xs">
                      {Object.entries(ATTENDANCE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                    <button type="submit" className="h-8 rounded bg-saltire px-2 text-xs font-semibold text-white">Save</button>
                  </form>
                ) : <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ring-1 ${TONE[a.status]}`}>{ATTENDANCE_LABEL[a.status]}</span>}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-slate-500">Quorum: at least {q.needed} trustees. Officers can attend but do not count towards quorum.</p>
        </section>
      </div>

      <section className={`${card} mt-5`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className={h2}>Minutes</h2>
          {locked
            ? <span className="flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700 ring-1 ring-emerald-200"><Lock className="h-3.5 w-3.5" aria-hidden="true" /> Approved {m.minutesApprovedAt ? new Date(m.minutesApprovedAt).toLocaleDateString('en-GB', { timeZone: 'Europe/London' }) : ''}{m.minutesApprovedBy ? ` by ${m.minutesApprovedBy}` : ''}</span>
            : <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ring-1 ${m.minutesStatus === 'draft' ? 'bg-amber-50 text-amber-700 ring-amber-200' : 'text-slate-500 ring-slate-200'}`}>{m.minutesStatus === 'draft' ? 'Draft' : 'Not written'}</span>}
        </div>
        {locked || !canEdit ? (
          <div className="mt-3 whitespace-pre-wrap rounded-lg bg-mist p-4 text-sm leading-relaxed text-slate-700 ring-1 ring-slate-200">{m.minutesText || 'No minutes yet.'}</div>
        ) : (
          <>
            <form action={saveMinutes} className="mt-3 space-y-2">
              <input type="hidden" name="id" value={id} />
              <label className="sr-only" htmlFor="minutes">Minutes</label>
              <textarea id="minutes" name="text" rows={12} maxLength={50000} defaultValue={m.minutesText ?? ''} placeholder="Write the minutes here: who attended, apologies, each agenda item and what was decided." className="w-full rounded-md border p-3 text-sm leading-relaxed" />
              <button type="submit" className="h-10 rounded-md border px-4 text-sm font-semibold hover:bg-mist">Save draft</button>
            </form>
            {m.minutesStatus === 'draft' && (
              <form action={approveMinutes} className="mt-4 rounded-lg bg-blue-50 p-4 ring-1 ring-blue-200">
                <input type="hidden" name="id" value={id} />
                <p className="text-sm">Only approve once the Board has agreed these minutes (usually at the next meeting). <strong>Approved minutes are locked and cannot be edited.</strong></p>
                <button type="submit" className="mt-3 h-10 rounded-md bg-saltire px-4 text-sm font-semibold text-white hover:bg-saltire-dark">Mark minutes as approved</button>
              </form>
            )}
          </>
        )}
      </section>
    </>
  );
}
