import Link from 'next/link';
import { isValidObjectId } from 'mongoose';
import { FileText } from 'lucide-react';
import { PageTitle } from '@/components/dashboard';
import { requirePermission } from '@/lib/auth/session';
import { connectDb } from '@/lib/db';
import { CATEGORY_LABEL, DOC_CATEGORIES, PolicyAcceptance, SdkDocument, VISIBILITY_LABEL, latest } from '@/lib/documents';
import { Account } from '@/lib/models';
import { createDocument, saveDocumentSettings, uploadVersion } from './actions';

export const dynamic = 'force-dynamic';

const card = 'rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200';
const h3 = 'font-display text-sm font-bold uppercase tracking-wide text-ink';
const field = 'mt-1 block h-10 w-full rounded-md border px-2 text-sm';
const kb = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const date = (d: Date) => new Date(d).toLocaleDateString('en-GB', { timeZone: 'Europe/London' });

function SettingsFields({ d }: { d?: { title?: string; category?: string; visibility?: string; requiresAcceptance?: boolean; bslVideoUrl?: string | null } }) {
  return (
    <>
      <label className="text-sm font-semibold sm:col-span-2">Title<input name="title" required maxLength={150} defaultValue={d?.title ?? ''} className={field} /></label>
      <label className="text-sm font-semibold">Category<select name="category" defaultValue={d?.category ?? 'policies'} className={field}>{DOC_CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}</select></label>
      <label className="text-sm font-semibold">Visible to<select name="visibility" defaultValue={d?.visibility ?? 'members'} className={field}>{Object.entries(VISIBILITY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      <label className="text-sm font-semibold sm:col-span-2">BSL video link (optional)<input type="url" name="bslVideoUrl" maxLength={300} placeholder="https://…" defaultValue={d?.bslVideoUrl ?? ''} className={field} /></label>
      <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" name="requiresAcceptance" defaultChecked={d?.requiresAcceptance ?? false} className="h-4 w-4" /> Members must read and accept this document</label>
    </>
  );
}

export default async function DocumentsPage({ searchParams }: { searchParams: Promise<{ c?: string; id?: string }> }) {
  await requirePermission('documents.manage');
  const { c = '', id } = await searchParams;
  await connectDb();
  const [docs, memberCount] = await Promise.all([SdkDocument.find().sort({ category: 1, title: 1 }).lean(), Account.countDocuments({ membershipStatus: 'active' })]);
  const acceptCounts = new Map<string, number>();
  for (const d of docs.filter((x) => x.requiresAcceptance)) {
    const v = latest(d);
    if (v) acceptCounts.set(String(d._id), await PolicyAcceptance.countDocuments({ documentId: String(d._id), version: v.v }));
  }
  const list = docs.filter((d) => !c || d.category === c);
  const sel = id && isValidObjectId(id) ? docs.find((d) => String(d._id) === id) : list[0];
  const counts: Record<string, number> = { '': docs.length };
  for (const k of DOC_CATEGORIES) counts[k] = docs.filter((d) => d.category === k).length;

  return (
    <>
      <PageTitle title="Documents" intro="SDK policies, forms and governance papers. Each document has versions, a visibility setting and, for policies, member acceptance." />
      <div className="mb-4 flex flex-wrap gap-2">
        {([['', 'All'], ...DOC_CATEGORIES.map((k) => [k, CATEGORY_LABEL[k]])] as [string, string][]).map(([k, l]) => (
          <Link key={k} href={k ? `/staff/documents?c=${k}` : '/staff/documents'} aria-current={c === k ? 'page' : undefined} className={`rounded-md px-3 py-2 text-sm font-semibold ring-1 ${c === k ? 'bg-saltire text-white ring-saltire' : 'bg-white text-slate-700 ring-slate-200 hover:bg-mist'}`}>{l} <span className="opacity-75">{counts[k]}</span></Link>
        ))}
      </div>
      <div className="flex flex-wrap items-start gap-5">
        <section className={`${card} min-w-0 flex-[999_1_600px]`}>
          {list.length === 0 ? <p className="text-sm text-slate-500">No documents yet. Upload the first one on the right.</p> : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[620px] text-left text-sm">
                <caption className="sr-only">Documents</caption>
                <thead><tr className="border-b border-slate-200 text-xs uppercase text-slate-500"><th scope="col" className="px-2 py-2">Document</th><th scope="col" className="px-2 py-2">Version</th><th scope="col" className="px-2 py-2">Visible to</th><th scope="col" className="px-2 py-2">Status</th><th scope="col" className="px-2 py-2">Accepted</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {list.map((d) => {
                    const v = latest(d);
                    const n = acceptCounts.get(String(d._id)) ?? 0;
                    const pct = memberCount ? Math.round((n / memberCount) * 100) : 0;
                    return (
                      <tr key={String(d._id)} className={sel && String(sel._id) === String(d._id) ? 'bg-blue-50' : ''}>
                        <td className="px-2 py-2.5"><Link href={`/staff/documents?${c ? `c=${c}&` : ''}id=${String(d._id)}`} className="font-semibold text-ink hover:underline">{d.title}</Link><span className="block text-xs text-slate-500">{CATEGORY_LABEL[d.category]}</span></td>
                        <td className="px-2 py-2.5">v{v?.v ?? '—'}</td>
                        <td className="px-2 py-2.5">{VISIBILITY_LABEL[d.visibility]}</td>
                        <td className="px-2 py-2.5"><span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ring-1 ${d.status === 'approved' ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-amber-50 text-amber-700 ring-amber-200'}`}>{d.status === 'approved' ? 'Approved' : 'Draft'}</span></td>
                        <td className="px-2 py-2.5">{d.requiresAcceptance ? (
                          <span className="flex items-center gap-2"><span className="h-2 w-20 overflow-hidden rounded-full bg-mist ring-1 ring-slate-200"><span className="block h-full bg-emerald-500" style={{ width: `${pct}%` }} /></span><span className="text-xs">{n} of {memberCount}</span></span>
                        ) : <span className="text-xs text-slate-500">Not required</span>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <aside className={`${card} w-full max-w-md flex-[1_1_340px]`}>
          {sel ? (
            <>
              <p className="text-xs font-bold uppercase tracking-wide text-saltire">{CATEGORY_LABEL[sel.category]}</p>
              <h2 className="mt-1 text-xl font-bold text-ink">{sel.title}</h2>
              <a href={`/api/documents/${String(sel._id)}`} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex h-10 items-center gap-2 rounded-md bg-saltire px-4 text-sm font-semibold text-white hover:bg-saltire-dark"><FileText className="h-4 w-4" aria-hidden="true" /> Open PDF</a>
              <h3 className={`${h3} mt-5`}>Version history</h3>
              <ul className="mt-2 space-y-1.5 text-sm">
                {[...sel.versions].reverse().map((v) => (
                  <li key={v.v} className="rounded-lg bg-mist px-3 py-2"><a href={`/api/documents/${String(sel._id)}?v=${v.v}`} target="_blank" rel="noopener noreferrer" className="font-semibold text-saltire hover:underline">v{v.v}</a> — {v.note}<span className="block text-xs text-slate-500">{v.uploadedBy} · {date(v.at)} · {kb(v.size)}</span></li>
                ))}
              </ul>
              <details className="mt-4 rounded-lg ring-1 ring-slate-200">
                <summary className="cursor-pointer px-3 py-2 text-sm font-semibold text-saltire">Upload new version</summary>
                <form action={uploadVersion} className="space-y-2 p-3">
                  <input type="hidden" name="id" value={String(sel._id)} />
                  <label className="block text-sm font-semibold">What changed?<input name="note" required maxLength={200} className={field} /></label>
                  <label className="block text-sm font-semibold">PDF (max 2 MB)<input type="file" name="file" accept="application/pdf" required className="mt-1 block w-full text-sm" /></label>
                  <p className="text-xs text-slate-500">A new version goes back to Draft until it is approved{sel.requiresAcceptance ? ', and every member is asked to accept it again' : ''}.</p>
                  <button type="submit" className="h-10 rounded-md bg-saltire px-4 text-sm font-semibold text-white hover:bg-saltire-dark">Upload</button>
                </form>
              </details>
              <h3 className={`${h3} mt-5`}>Settings</h3>
              <form action={saveDocumentSettings} className="mt-2 grid gap-3 sm:grid-cols-2">
                <input type="hidden" name="id" value={String(sel._id)} />
                <SettingsFields d={sel} />
                <label className="text-sm font-semibold sm:col-span-2">Status<select name="status" defaultValue={sel.status} className={field}><option value="draft">Draft (managers only)</option><option value="approved">Approved (visible)</option></select></label>
                <button type="submit" className="h-10 rounded-md bg-saltire px-4 text-sm font-semibold text-white hover:bg-saltire-dark sm:col-span-2">Save settings</button>
              </form>
              <Link href={`/staff/documents${c ? `?c=${c}` : ''}`} className="mt-4 inline-block text-sm font-semibold text-saltire hover:underline">+ Upload a new document instead</Link>
            </>
          ) : null}
          {!sel && (
            <>
              <h2 className={h3}>Upload document</h2>
              <form action={createDocument} className="mt-3 grid gap-3 sm:grid-cols-2">
                <SettingsFields />
                <label className="text-sm font-semibold sm:col-span-2">PDF (max 2 MB)<input type="file" name="file" accept="application/pdf" required className="mt-1 block w-full text-sm" /></label>
                <label className="text-sm font-semibold sm:col-span-2">Version note<input name="note" maxLength={200} placeholder="First version" className={field} /></label>
                <button type="submit" className="h-10 rounded-md bg-saltire px-4 text-sm font-semibold text-white hover:bg-saltire-dark sm:col-span-2">Upload as draft</button>
              </form>
            </>
          )}
          <p className="mt-4 text-xs text-slate-500">Only approved documents are visible outside staff. Old versions are kept for the record. Every change is audited.</p>
        </aside>
      </div>
    </>
  );
}
