import { CheckCircle2, FileText, Video } from 'lucide-react';
import { PageTitle } from '@/components/dashboard';
import { requirePermission } from '@/lib/auth/session';
import { connectDb } from '@/lib/db';
import { CATEGORY_LABEL, DOC_CATEGORIES, PolicyAcceptance, SdkDocument, canSee, latest } from '@/lib/documents';
import { acceptDocument } from './actions';

export const dynamic = 'force-dynamic';

export default async function MemberDocumentsPage() {
  const user = await requirePermission('portal.access');
  await connectDb();
  const docs = (await SdkDocument.find({ status: 'approved' }).sort({ title: 1 }).lean()).filter((d) => canSee(d, user) && latest(d));
  const accepted = new Set((await PolicyAcceptance.find({ accountId: user.accountId }).lean()).map((a) => `${a.documentId}:${a.version}`));
  const todo = docs.filter((d) => d.requiresAcceptance && !accepted.has(`${String(d._id)}:${latest(d)?.v}`));

  return (
    <>
      <PageTitle title="Documents & Policies" intro="SDK rules, policies and forms. Some policies ask you to confirm you have read them." />
      {todo.length > 0 && (
        <section className="mb-6 rounded-xl bg-amber-50 p-5 ring-1 ring-amber-200">
          <h2 className="font-semibold text-ink">Please read and accept ({todo.length})</h2>
          <ul className="mt-3 space-y-3">
            {todo.map((d) => (
              <li key={String(d._id)} className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-white p-3 ring-1 ring-slate-200">
                <span><strong className="text-ink">{d.title}</strong> <span className="text-xs text-slate-500">v{latest(d)?.v}</span></span>
                <span className="flex flex-wrap gap-2">
                  <a href={`/api/documents/${String(d._id)}`} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center gap-1.5 rounded-md border px-3 text-sm font-semibold hover:bg-mist"><FileText className="h-4 w-4" aria-hidden="true" /> Read</a>
                  <form action={acceptDocument}><input type="hidden" name="id" value={String(d._id)} /><button type="submit" className="h-10 rounded-md bg-saltire px-4 text-sm font-semibold text-white hover:bg-saltire-dark">I have read and accept</button></form>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {docs.length === 0 ? <div className="rounded-xl bg-white p-6 text-slate-600 shadow-sm ring-1 ring-slate-200">No documents published yet.</div> : (
        <div className="space-y-5">
          {DOC_CATEGORIES.map((cat) => {
            const items = docs.filter((d) => d.category === cat);
            if (!items.length) return null;
            return (
              <section key={cat} className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
                <h2 className="font-display text-sm font-bold uppercase tracking-wide text-ink">{CATEGORY_LABEL[cat]}</h2>
                <ul className="mt-3 divide-y divide-slate-100">
                  {items.map((d) => {
                    const v = latest(d);
                    const ok = d.requiresAcceptance && accepted.has(`${String(d._id)}:${v?.v}`);
                    return (
                      <li key={String(d._id)} className="flex flex-wrap items-center justify-between gap-3 py-3">
                        <span><a href={`/api/documents/${String(d._id)}`} target="_blank" rel="noopener noreferrer" className="font-semibold text-saltire hover:underline">{d.title}</a> <span className="text-xs text-slate-500">v{v?.v}</span>
                          {ok && <span className="ml-2 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700"><CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> Accepted</span>}</span>
                        {d.bslVideoUrl && <a href={d.bslVideoUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-sm font-semibold text-saltire hover:underline"><Video className="h-4 w-4" aria-hidden="true" /> BSL video</a>}
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}
