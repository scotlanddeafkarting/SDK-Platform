import { Mail, MessageSquare } from 'lucide-react';
import { StatusBadge } from '@/components/dashboard';
import { connectDb } from '@/lib/db';
import { ENQUIRY_TOPICS, Enquiry } from '@/lib/enquiries';
import { setEnquiryStatus } from './enquiry-actions';

const LABEL = { new: 'New', replied: 'Replied', closed: 'Closed' } as const;

export async function EnquiryList({ canSeeSafeguarding }: { canSeeSafeguarding: boolean }) {
  await connectDb();
  const filter = canSeeSafeguarding ? {} : { topic: { $ne: 'safeguarding' as const } };
  const list = await Enquiry.find(filter).sort({ createdAt: -1 }).limit(100).lean();
  if (list.length === 0) return <p className="rounded-xl bg-white p-6 text-slate-600 ring-1 ring-slate-200">No messages yet.</p>;
  return (
    <div className="space-y-4">
      {!canSeeSafeguarding && <p className="text-sm text-slate-500">Safeguarding messages are hidden. Only the Safeguarding Officer and authorised staff can see them.</p>}
      {list.map((e) => {
        const topic = ENQUIRY_TOPICS.find((t) => t.key === e.topic);
        return (
          <article key={String(e._id)} className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase text-saltire">{topic?.label} → {topic?.to}</p>
                <h3 className="mt-1 text-lg font-semibold">{e.name}</h3>
                <p className="flex items-center gap-1.5 text-sm text-slate-600">
                  {e.replyMethod === 'email' ? <Mail className="h-4 w-4" aria-hidden="true" /> : <MessageSquare className="h-4 w-4" aria-hidden="true" />}
                  Reply by {e.replyMethod === 'email' ? 'email' : 'Discord'}: <span className="font-mono">{e.replyTo}</span>
                </p>
              </div>
              <div className="text-right text-xs text-slate-500">
                <StatusBadge status={LABEL[e.status]} />
                <p className="mt-1">{new Date(e.createdAt).toLocaleString('en-GB', { timeZone: 'Europe/London' })}</p>
              </div>
            </div>
            <p className="mt-3 whitespace-pre-wrap rounded-lg bg-mist p-3 text-sm text-slate-700">{e.message}</p>
            <form action={setEnquiryStatus} className="mt-3 flex items-center justify-end gap-2">
              <input type="hidden" name="id" value={String(e._id)} />
              <label className="sr-only" htmlFor={`st-${String(e._id)}`}>Status</label>
              <select id={`st-${String(e._id)}`} name="status" defaultValue={e.status} className="rounded border border-slate-300 px-2 py-1 text-sm">
                <option value="new">New</option><option value="replied">Replied</option><option value="closed">Closed</option>
              </select>
              <button type="submit" className="rounded bg-saltire px-3 py-1 text-xs font-semibold text-white hover:bg-saltire-dark">Save</button>
            </form>
          </article>
        );
      })}
    </div>
  );
}
