import { Megaphone, Video } from 'lucide-react';
import { PageTitle } from '@/components/dashboard';
import { requireUser } from '@/lib/auth/session';
import { connectDb } from '@/lib/db';
import { AUDIENCE_LABEL, portalAnnouncements, shownAt } from '@/lib/announcements';
import { PUSH_TYPE_LABEL, vapidPublicKey } from '@/lib/push';
import { PushSettings } from '@/components/PushSettings';

export const dynamic = 'force-dynamic';

export default async function NotificationsPage() {
  const user = await requireUser();
  await connectDb();
  const list = await portalAnnouncements(user, 50);
  return (
    <>
      <PageTitle title="Notifications" intro="Announcements from SDK. Everything is written — there are no audio-only messages." />
      <PushSettings
        publicKey={vapidPublicKey()}
        labels={{
          membership: PUSH_TYPE_LABEL.membership,
          events: PUSH_TYPE_LABEL.events,
          announcements: PUSH_TYPE_LABEL.announcements,
          ...(user.isStaff ? { staff: PUSH_TYPE_LABEL.staff } : {}),
        }}
      />
      {list.length === 0 ? (
        <div className="rounded-xl bg-white p-6 text-slate-600 shadow-sm ring-1 ring-slate-200">No announcements yet.</div>
      ) : (
        <ul className="space-y-4">
          {list.map((a) => (
            <li key={String(a._id)} className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
              <p className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-wide text-saltire">
                <Megaphone className="h-4 w-4" aria-hidden="true" /> {a.category}
                {a.audience !== 'everyone' && (
                  <span className="rounded-full px-2 py-0.5 text-[10px] text-slate-500 ring-1 ring-slate-200">{AUDIENCE_LABEL[a.audience]}</span>
                )}
              </p>
              <h2 className="mt-1 text-lg font-bold text-ink">{a.title}</h2>
              <p className="text-xs text-slate-500">
                {new Date(shownAt(a)).toLocaleString('en-GB', { timeZone: 'Europe/London', dateStyle: 'medium', timeStyle: 'short' })} · {a.author}
              </p>
              <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">{a.body}</p>
              {a.bslVideoUrl && (
                <a
                  href={a.bslVideoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-saltire hover:underline"
                >
                  <Video className="h-4 w-4" aria-hidden="true" /> Watch in BSL
                </a>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
