import Link from 'next/link';
import { isValidObjectId } from 'mongoose';
import { Mail, MessageCircle, Search, StickyNote } from 'lucide-react';
import { PageTitle } from '@/components/dashboard';
import { requirePermission } from '@/lib/auth/session';
import { connectDb } from '@/lib/db';
import { ENQUIRY_TOPICS, Enquiry, EnquiryNote } from '@/lib/enquiries';
import { DeleteEnquiryButton } from '../DeleteEnquiryButton';
import { addEnquiryNote, setEnquiryStatus } from '../enquiry-actions';
import { InboxList, type InboxRow } from './InboxList';

export const dynamic = 'force-dynamic';

const STATUS = { new: 'New', replied: 'Replied', closed: 'Closed' } as const;
const METHOD = { email: 'Email', whatsapp: 'WhatsApp', text: 'Text', discord: 'Discord' } as const;
const TABS = [['', 'All'], ['new', 'New'], ['replied', 'Replied'], ['closed', 'Closed']] as const;
const short = (d: Date) => {
  const day = new Date(d).toLocaleDateString('en-GB', { timeZone: 'Europe/London' });
  return day === new Date().toLocaleDateString('en-GB', { timeZone: 'Europe/London' })
    ? `Today ${new Date(d).toLocaleTimeString('en-GB', { timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit' })}`
    : new Date(d).toLocaleDateString('en-GB', { timeZone: 'Europe/London', day: 'numeric', month: 'short' });
};
const full = (d: Date) => new Date(d).toLocaleString('en-GB', { timeZone: 'Europe/London', dateStyle: 'medium', timeStyle: 'short' });
const waLink = (phone: string) => `https://wa.me/${phone.replace(/\s/g, '').replace(/^0/, '44').replace(/^\+/, '')}`;

export default async function EnquiriesPage({ searchParams }: { searchParams: Promise<{ status?: string; q?: string; id?: string }> }) {
  const user = await requirePermission('members.read');
  const canSg = user.permissions.includes('safeguarding.read');
  const canDelete = user.permissions.includes('members.update');
  const canDeleteSg = user.permissions.includes('safeguarding.manage');
  const { status: rawStatus = '', q: rawQ = '', id } = await searchParams;
  const status = (['new', 'replied', 'closed'] as const).find((s) => s === rawStatus);
  const q = rawQ.trim().slice(0, 60);

  await connectDb();
  const base: Record<string, unknown> = canSg ? {} : { topic: { $ne: 'safeguarding' } };
  const all = await Enquiry.find(base).sort({ createdAt: -1 }).limit(300).lean();
  const counts = { '': all.length, new: 0, replied: 0, closed: 0 } as Record<string, number>;
  for (const e of all) counts[e.status] = (counts[e.status] ?? 0) + 1;
  const term = q.toLowerCase();
  const list = all.filter((e) => (!status || e.status === status) && (!term || [e.name, e.replyTo, e.phone ?? ''].some((v) => v.toLowerCase().includes(term))));
  const sel = (id && isValidObjectId(id) ? list.find((e) => String(e._id) === id) ?? all.find((e) => String(e._id) === id) : undefined) ?? list[0];
  const notes = sel ? await EnquiryNote.find({ enquiryId: String(sel._id) }).sort({ createdAt: 1 }).lean() : [];

  const qs = (extra: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const v = { status: status ?? '', q, ...extra };
    for (const [k, val] of Object.entries(v)) if (val) p.set(k, val);
    const s = p.toString();
    return s ? `/staff/enquiries?${s}` : '/staff/enquiries';
  };
  const topicOf = (k: string) => ENQUIRY_TOPICS.find((t) => t.key === k)?.label ?? k;
  const rows: InboxRow[] = list.map((e) => ({
    id: String(e._id), name: e.name, topic: topicOf(e.topic), when: short(e.createdAt), preview: e.message,
    status: STATUS[e.status], method: METHOD[e.replyMethod] ?? e.replyMethod, href: qs({ id: String(e._id) }),
    selected: sel ? String(sel._id) === String(e._id) : false, canDelete: e.topic !== 'safeguarding' || canDeleteSg,
  }));

  return (
    <>
      <PageTitle title="Contact Enquiries" intro="Messages from the public Contact page. Reply in writing by the method the person chose." />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {TABS.map(([key, label]) => (
          <Link key={key} href={qs({ status: key, id: undefined })} aria-current={(status ?? '') === key ? 'page' : undefined}
            className={`rounded-md px-3 py-2 text-sm font-semibold ring-1 ${(status ?? '') === key ? 'bg-saltire text-white ring-saltire' : 'bg-white text-slate-700 ring-slate-200 hover:bg-mist'}`}>
            {label} <span className="opacity-75">{counts[key] ?? 0}</span>
          </Link>
        ))}
        <form method="get" className="ml-auto flex items-center gap-2">
          {status && <input type="hidden" name="status" value={status} />}
          <label className="flex items-center gap-2 text-sm text-slate-600"><Search className="h-4 w-4" aria-hidden="true" /><span className="sr-only">Search</span>
            <input type="search" name="q" defaultValue={q} placeholder="Name, email or phone" className="h-10 w-56 rounded-md border px-3 text-sm" />
          </label>
        </form>
      </div>
      {!canSg && <p className="mb-3 text-sm text-slate-500">Safeguarding messages are hidden. Only the Safeguarding Lead and Deputy can see them.</p>}

      <div className="flex flex-wrap items-start gap-5">
        <section aria-label="Messages" className="w-full max-w-md flex-[1_1_340px] overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-slate-200">
          <InboxList rows={rows} canDelete={canDelete} />
        </section>

        <section aria-label="Message" className="min-w-0 flex-[999_1_460px] rounded-xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
          {!sel ? <p className="text-slate-500">Choose a message to read it.</p> : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wide text-saltire">{topicOf(sel.topic)}</p>
                  <h2 className="mt-1 text-2xl font-bold text-ink">{sel.name}</h2>
                  <p className="mt-1 text-sm text-slate-500">Received {full(sel.createdAt)} · Reply by <strong className="text-ink">{METHOD[sel.replyMethod] ?? sel.replyMethod}</strong></p>
                </div>
                <form action={setEnquiryStatus} className="flex items-end gap-2">
                  <input type="hidden" name="id" value={String(sel._id)} />
                  <label className="text-sm font-semibold">Status
                    <select name="status" defaultValue={sel.status} className="mt-1 block h-10 rounded-md border px-2 text-sm">
                      <option value="new">New</option><option value="replied">Replied</option><option value="closed">Closed</option>
                    </select>
                  </label>
                  <button type="submit" className="h-10 rounded-md bg-saltire px-3 text-sm font-semibold text-white hover:bg-saltire-dark">Save</button>
                </form>
              </div>

              <p className="mt-5 whitespace-pre-wrap rounded-lg bg-mist p-4 text-[15px] leading-relaxed text-slate-700 ring-1 ring-slate-200">{sel.message}</p>

              <div className="mt-5 flex flex-wrap items-center gap-2">
                {sel.replyMethod === 'whatsapp' && sel.phone ? (
                  <a href={waLink(sel.phone)} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 items-center gap-2 rounded-md bg-saltire px-4 text-sm font-semibold text-white hover:bg-saltire-dark">
                    <MessageCircle className="h-4 w-4" aria-hidden="true" /> Reply on WhatsApp ({sel.phone})
                  </a>
                ) : null}
                <a href={`mailto:${sel.replyTo}?subject=${encodeURIComponent('Your message to Scotland Deaf Karting')}`}
                  className={`inline-flex h-11 items-center gap-2 rounded-md px-4 text-sm font-semibold ${sel.replyMethod === 'whatsapp' ? 'border text-slate-700 hover:bg-mist' : 'bg-saltire text-white hover:bg-saltire-dark'}`}>
                  <Mail className="h-4 w-4" aria-hidden="true" /> Reply by email ({sel.replyTo})
                </a>
                {canDelete && (sel.topic !== 'safeguarding' || canDeleteSg) && <span className="ml-auto"><DeleteEnquiryButton id={String(sel._id)} from={sel.name} /></span>}
              </div>
              <p className="mt-2 text-xs text-slate-500">After replying, set the status to <strong>Replied</strong>.</p>

              <div className="mt-6">
                <h3 className="font-display text-sm font-bold uppercase tracking-wide text-ink">Staff notes</h3>
                <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500"><StickyNote className="h-3.5 w-3.5" aria-hidden="true" /> Private — the sender never sees these.</p>
                {notes.length > 0 && (
                  <ul className="mt-3 space-y-2">{notes.map((n) => (
                    <li key={String(n._id)} className="rounded-lg bg-amber-50 p-3 text-sm ring-1 ring-amber-200"><p className="text-xs text-slate-500"><strong>{n.authorName}</strong> · {full(n.createdAt)}</p><p className="mt-1 whitespace-pre-wrap">{n.text}</p></li>
                  ))}</ul>
                )}
                <form action={addEnquiryNote} className="mt-3 space-y-2">
                  <input type="hidden" name="id" value={String(sel._id)} />
                  <label className="sr-only" htmlFor="enq-note">Add a note</label>
                  <textarea id="enq-note" name="text" required maxLength={2000} rows={3} placeholder="Add a private note…" className="w-full rounded-md border p-2 text-sm" />
                  <button type="submit" className="rounded-md border px-3 py-1.5 text-sm font-semibold hover:bg-mist">Add note</button>
                </form>
              </div>
            </>
          )}
        </section>
      </div>
    </>
  );
}
