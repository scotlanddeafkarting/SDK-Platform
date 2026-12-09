import Link from 'next/link';
import { isValidObjectId } from 'mongoose';
import { PageTitle } from '@/components/dashboard';
import { requirePermission } from '@/lib/auth/session';
import { connectDb } from '@/lib/db';
import { ANN_CATEGORIES, AUDIENCE_LABEL, Announcement, type AnnouncementDoc } from '@/lib/announcements';
import { saveAnnouncement, unpublishAnnouncement } from './actions';
import { DeleteAnnouncementButton } from './DeleteAnnouncementButton';

export const dynamic = 'force-dynamic';

const card = 'rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200';
const h2 = 'font-display text-sm font-bold uppercase tracking-wide text-ink';
const field = 'mt-1 block w-full rounded-md border px-3 text-sm';
const when = (d: Date) => new Date(d).toLocaleString('en-GB', { timeZone: 'Europe/London', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const local = (d?: Date | null) => (d ? new Date(new Date(d).getTime() - new Date(d).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '');

function stateOf(a: Pick<AnnouncementDoc, 'status' | 'publishAt'>): ['Draft' | 'Scheduled' | 'Published', string] {
  if (a.status === 'draft') return ['Draft', 'text-slate-500 ring-slate-200'];
  if (a.publishAt && new Date(a.publishAt).getTime() > Date.now()) return ['Scheduled', 'bg-amber-50 text-amber-700 ring-amber-200'];
  return ['Published', 'bg-emerald-50 text-emerald-700 ring-emerald-200'];
}

export default async function AnnouncementsPage({ searchParams }: { searchParams: Promise<{ id?: string; discord?: string }> }) {
  await requirePermission('announcements.manage');
  const { id, discord } = await searchParams;
  await connectDb();
  const list = await Announcement.find().sort({ updatedAt: -1 }).limit(100).lean();
  const sel = id && isValidObjectId(id) ? list.find((a) => String(a._id) === id) : undefined;
  const hasHook = /^https:\/\//.test(process.env.ANNOUNCE_WEBHOOK_URL ?? '');

  return (
    <>
      <PageTitle title="Announcements" intro="Write news once and send it to the website News page, the Member Portal and Discord. Always in writing — never audio-only." />
      {discord === 'failed' && <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700 ring-1 ring-red-300">Saved and published, but the Discord post failed. Check ANNOUNCE_WEBHOOK_URL in .env.</p>}
      <div className="flex flex-wrap items-start gap-5">
        <section className={`${card} min-w-0 flex-[999_1_560px]`}>
          <div className="flex items-center justify-between gap-2"><h2 className={h2}>{sel ? 'Edit announcement' : 'New announcement'}</h2>{sel && <Link href="/staff/announcements" className="text-sm font-semibold text-saltire hover:underline">+ New instead</Link>}</div>
          <form action={saveAnnouncement} className="mt-4 space-y-4">
            {sel && <input type="hidden" name="id" value={String(sel._id)} />}
            <label className="block text-sm font-semibold">Title<input name="title" required maxLength={150} defaultValue={sel?.title ?? ''} className={`${field} h-11 text-base font-semibold`} /></label>
            <label className="block text-sm font-semibold">Message<textarea name="body" required maxLength={8000} rows={7} defaultValue={sel?.body ?? ''} className={`${field} py-2 leading-relaxed`} /></label>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="text-sm font-semibold">Category<select name="category" defaultValue={sel?.category ?? 'Announcements'} className={`${field} h-10`}>{ANN_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></label>
              <label className="text-sm font-semibold">Who can see it<select name="audience" defaultValue={sel?.audience ?? 'everyone'} className={`${field} h-10`}>{Object.entries(AUDIENCE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
              <label className="text-sm font-semibold">BSL video (optional)<input type="url" name="bslVideoUrl" maxLength={300} placeholder="https://…" defaultValue={sel?.bslVideoUrl ?? ''} className={`${field} h-10`} /></label>
            </div>
            <fieldset>
              <legend className="text-sm font-semibold">Send to</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {([['toWebsite', 'Website News page', 'Public announcements only', sel?.toWebsite ?? true], ['toPortal', 'Member Portal', 'Dashboard and Notifications', sel?.toPortal ?? true], ['toDiscord', 'Discord', hasHook ? '#announcements' : 'Not set up (ANNOUNCE_WEBHOOK_URL)', sel?.toDiscord ?? false]] as const).map(([name, label, hint, on]) => (
                  <label key={name} className="flex min-w-[180px] cursor-pointer items-start gap-2 rounded-lg px-3 py-2 ring-1 ring-slate-300 has-[:checked]:bg-[#0c2747] has-[:checked]:ring-2 has-[:checked]:ring-[#58b7ff]">
                    <input type="checkbox" name={name} defaultChecked={on} disabled={name === 'toDiscord' && !hasHook} className="mt-0.5 h-4 w-4" />
                    <span><span className="block text-sm font-semibold text-ink">{label}</span><span className="block text-xs text-slate-500">{hint}</span></span>
                  </label>
                ))}
              </div>
              <p className="mt-2 text-xs text-slate-500">Members-only and staff announcements never go on the public website. On Discord they only post a link to the Member Portal, not the message.</p>
            </fieldset>
            <div className="flex flex-wrap items-end gap-3">
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="featured" defaultChecked={sel?.featured ?? false} className="h-4 w-4" /> Feature at the top of the News page</label>
              <label className="ml-auto text-sm font-semibold">Schedule for (optional)<input type="datetime-local" name="publishAt" defaultValue={local(sel?.publishAt)} className={`${field} h-10`} /></label>
            </div>
            <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-4">
              <button type="submit" name="intent" value="publish" className="h-11 rounded-md bg-saltire px-5 text-sm font-semibold text-white hover:bg-saltire-dark">Publish now</button>
              <button type="submit" name="intent" value="schedule" className="h-11 rounded-md border px-4 text-sm font-semibold hover:bg-mist">Schedule</button>
              <button type="submit" name="intent" value="draft" className="h-11 rounded-md border px-4 text-sm font-semibold hover:bg-mist">Save draft</button>
            </div>
          </form>
          {sel && (
            <div className="mt-4 flex flex-wrap gap-2">
              {sel.status === 'published' && <form action={unpublishAnnouncement}><input type="hidden" name="id" value={String(sel._id)} /><button type="submit" className="h-10 rounded-md border px-3 text-sm font-semibold hover:bg-mist">Unpublish (back to draft)</button></form>}
              <DeleteAnnouncementButton id={String(sel._id)} title={sel.title} />
            </div>
          )}
        </section>

        <section className={`${card} w-full max-w-md flex-[1_1_340px]`}>
          <h2 className={h2}>All announcements</h2>
          {list.length === 0 ? <p className="mt-3 text-sm text-slate-500">None yet.</p> : (
            <ul className="mt-3 space-y-2">
              {list.map((a) => {
                const [label, tone] = stateOf(a);
                const active = sel && String(sel._id) === String(a._id);
                return (
                  <li key={String(a._id)}>
                    <Link href={`/staff/announcements?id=${String(a._id)}`} aria-current={active ? 'true' : undefined} className={`block rounded-lg px-3 py-2.5 ring-1 ${active ? 'bg-blue-50 ring-[#58b7ff]' : 'bg-mist ring-slate-200 hover:ring-[#58b7ff]'}`}>
                      <span className="flex items-start justify-between gap-2"><strong className="text-sm text-ink">{a.title}</strong><span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold ring-1 ${tone}`}>{label}</span></span>
                      <span className="mt-1 block text-xs text-slate-500">{AUDIENCE_LABEL[a.audience]} · {[a.toWebsite && 'Website', a.toPortal && 'Portal', a.toDiscord && 'Discord'].filter(Boolean).join(', ')} · {when(a.publishAt ?? a.updatedAt)}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
