import Link from 'next/link';
import { isValidObjectId } from 'mongoose';
import { PageTitle } from '@/components/dashboard';
import { can, requirePermission } from '@/lib/auth/session';
import { connectDb } from '@/lib/db';
import { AUDIENCE_LABEL, Announcement, type AnnouncementDoc } from '@/lib/announcements';
import { syncDiscordStates } from '@/lib/announcement-sync';
import { unpublishAnnouncement } from './actions';
import { AnnouncementForm, type AnnFormValues } from './AnnouncementForm';
import { DeleteAnnouncementButton } from './DeleteAnnouncementButton';

export const dynamic = 'force-dynamic';

const when = (d: Date) =>
  new Date(d).toLocaleString('en-GB', {
    timeZone: 'Europe/London',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
/** datetime-local value in UK time. */
const local = (d?: Date | null) => {
  if (!d) return '';
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/London',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(new Date(d))
      .map((x) => [x.type, x.value]),
  );
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
};

type State = 'Draft' | 'Scheduled' | 'Published';
function stateOf(a: Pick<AnnouncementDoc, 'status' | 'publishAt'>): State {
  if (a.status === 'draft') return 'Draft';
  if (a.publishAt && new Date(a.publishAt).getTime() > Date.now()) return 'Scheduled';
  return 'Published';
}
const TONE: Record<State, string> = {
  Draft: 'text-slate-600 ring-slate-300',
  Scheduled: 'bg-amber-50 text-amber-700 ring-amber-200',
  Published: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
};
const FILTERS = ['All', 'Published', 'Scheduled', 'Draft'] as const;

function discordLabel(a: AnnouncementDoc) {
  if (!a.toDiscord || a.status === 'draft') return null;
  if (a.discordState === 'failed')
    return (
      <span className="font-semibold text-red-600" title={a.discordError ?? ''}>
        Discord failed
      </span>
    );
  if (a.discordState === 'pending') return <span className="text-amber-700">Discord waiting</span>;
  if (a.discordState === 'posted') return <span className="text-emerald-700">Discord ✔</span>;
  return null;
}

const SAVED: Record<string, string> = {
  publish: 'Published. Discord posts within a few seconds if ticked.',
  schedule: 'Scheduled.',
  draft: 'Draft saved.',
};

export default async function AnnouncementsPage({ searchParams }: { searchParams: Promise<{ id?: string; f?: string; saved?: string }> }) {
  const user = await requirePermission('announcements.manage');
  const { id, f, saved } = await searchParams;
  const filter = (FILTERS as readonly string[]).includes(f ?? '') ? (f as (typeof FILTERS)[number]) : 'All';
  await connectDb();
  await syncDiscordStates().catch(() => undefined); // Guardian's results; never blocks the page
  const all = await Announcement.find().sort({ updatedAt: -1 }).limit(100).lean();
  const list = filter === 'All' ? all : all.filter((a) => stateOf(a) === filter);
  const sel = id && isValidObjectId(id) ? all.find((a) => String(a._id) === id) : undefined;
  const initial: AnnFormValues = {
    id: sel ? String(sel._id) : undefined,
    title: sel?.title ?? '',
    body: sel?.body ?? '',
    category: sel?.category ?? 'Announcements',
    audience: sel?.audience ?? 'everyone',
    bslVideoName: sel?.bslVideoName ?? '',
    bslVideoState: sel?.bslVideoState ?? 'none',
    toWebsite: sel?.toWebsite ?? true,
    toPortal: sel?.toPortal ?? true,
    toDiscord: sel?.toDiscord ?? true,
    featured: sel?.featured ?? false,
    publishAt: local(sel?.publishAt),
    discordStyle: sel?.discordStyle ?? 'embed',
    discordPing: sel?.discordPing ?? 'none',
    discordButton: sel?.discordButton ?? true,
  };

  return (
    <>
      <PageTitle title="Announcements" intro="Write once — send to the website News page, the Member Portal and Discord. Always in writing, never audio-only.">
        <div className="flex gap-2">
          {sel && (
            <Link
              href="/staff/announcements"
              className="inline-flex h-10 items-center rounded-md bg-saltire px-4 text-sm font-semibold text-white hover:bg-saltire-dark"
            >
              + New announcement
            </Link>
          )}
          <Link href="/news" className="inline-flex h-10 items-center rounded-md border px-4 text-sm font-semibold hover:bg-mist">
            View News page ↗
          </Link>
        </div>
      </PageTitle>
      {saved && SAVED[saved] && (
        <p role="status" className="mb-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900 ring-1 ring-emerald-300">
          {SAVED[saved]}
        </p>
      )}
      {sel?.discordState === 'failed' && (
        <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700 ring-1 ring-red-300">
          Discord post failed: {sel.discordError ?? 'unknown reason'}. Fix it, then Publish again to retry.
        </p>
      )}

      <AnnouncementForm key={sel ? String(sel._id) : 'new'} initial={initial} canEveryone={can(user, 'governance.vote')} />

      {sel && (
        <div className="mt-4 flex flex-wrap gap-2">
          {sel.status === 'published' && (
            <form action={unpublishAnnouncement}>
              <input type="hidden" name="id" value={String(sel._id)} />
              <button type="submit" className="h-10 rounded-md border px-3 text-sm font-semibold hover:bg-mist">
                Unpublish (back to draft
                {sel.discordMessageId ? ', removes the Discord post' : ''})
              </button>
            </form>
          )}
          <DeleteAnnouncementButton id={String(sel._id)} title={sel.title} />
        </div>
      )}

      <section className="mt-6 rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="mr-auto font-display text-sm font-bold uppercase tracking-wide text-ink">All announcements</h2>
          {FILTERS.map((k) => (
            <Link
              key={k}
              href={k === 'All' ? '/staff/announcements' : `/staff/announcements?f=${k}`}
              aria-current={filter === k ? 'true' : undefined}
              className={`rounded-full px-3 py-1 text-xs font-semibold ring-1 ${filter === k ? 'bg-saltire text-white ring-saltire' : 'ring-slate-300 hover:bg-mist'}`}
            >
              {k === 'Draft' ? 'Drafts' : k}
            </Link>
          ))}
        </div>
        {list.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">None yet.</p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-100">
            {list.map((a) => {
              const st = stateOf(a);
              const active = sel && String(sel._id) === String(a._id);
              return (
                <li key={String(a._id)}>
                  <Link
                    href={`/staff/announcements?id=${String(a._id)}`}
                    aria-current={active ? 'true' : undefined}
                    className={`flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg px-3 py-2.5 ${active ? 'bg-blue-50 ring-1 ring-[#58b7ff]' : 'hover:bg-mist'}`}
                  >
                    <strong className="min-w-0 flex-1 text-sm text-ink">{a.title}</strong>
                    <span className="text-xs text-slate-500">{AUDIENCE_LABEL[a.audience]}</span>
                    <span className="text-xs text-slate-500">
                      {[a.toWebsite && a.audience === 'everyone' && 'Website', a.toPortal && 'Portal'].filter(Boolean).join(' · ')}
                    </span>
                    <span className="text-xs">{discordLabel(a)}</span>
                    <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold ring-1 ${TONE[st]}`}>{st}</span>
                    <span className="w-36 text-right text-xs text-slate-500">{when(a.publishAt ?? a.updatedAt)}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
