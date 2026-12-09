import Link from 'next/link';
import { Globe } from 'lucide-react';
import { requirePermission } from '@/lib/auth/session';

export const metadata = { title: 'Website Content' };

const FEATURES = ['Edit page text', 'Change pictures (with alt text)', 'Draft, preview, publish', 'History and rollback'];

/** Website Content editor — not built yet (approved "Coming soon" design, 8 Dec 2026). */
export default async function WebsiteContentPage() {
  const user = await requirePermission('website.manage');
  const canAnnounce = user.permissions.includes('announcements.manage');
  return (
    <div className="flex min-h-[70vh] items-center justify-center py-6">
      <section className="relative w-full max-w-3xl overflow-hidden rounded-xl bg-white px-6 py-14 text-center shadow-sm ring-1 ring-slate-200 sm:px-12">
        <div aria-hidden="true" className="absolute inset-x-0 top-0 h-1.5" style={{ background: 'repeating-linear-gradient(90deg,#0065BD 0 24px,#0B1628 24px 30px,#ffffff 30px 33px,#0B1628 33px 39px)' }} />
        <div aria-hidden="true" className="mx-auto flex h-24 w-24 items-center justify-center rounded-3xl bg-blue-50 ring-1 ring-blue-200"><Globe className="h-12 w-12 text-saltire" strokeWidth={1.6} /></div>
        <p className="mt-6 inline-block rounded-full bg-amber-50 px-3.5 py-1 text-xs font-extrabold uppercase tracking-[0.14em] text-amber-700 ring-1 ring-amber-200">Coming soon</p>
        <h1 className="mt-3 font-display text-5xl font-extrabold uppercase italic text-ink">Website Content</h1>
        <p className="mx-auto mt-3 max-w-xl text-base leading-relaxed text-slate-600">Soon you will be able to edit the text and pictures on the public SDK website from here — with drafts, previews and history.</p>
        <ul className="mx-auto mt-7 grid max-w-lg gap-2.5 text-left text-sm sm:grid-cols-2">
          {FEATURES.map((f) => <li key={f} className="rounded-lg bg-mist px-3.5 py-3 text-ink ring-1 ring-slate-200">{f}</li>)}
        </ul>
        <p className="mt-7 text-sm text-slate-500">Until then, website changes are made by the SDK developer.</p>
        <div className="mt-5 flex flex-wrap justify-center gap-2.5">
          {canAnnounce && <Link href="/staff/announcements" className="inline-flex h-11 items-center rounded-md bg-saltire px-5 text-sm font-semibold text-white hover:bg-saltire-dark">Write an announcement instead</Link>}
          <Link href="/staff" className="inline-flex h-11 items-center rounded-md border px-5 text-sm font-semibold text-ink hover:bg-mist">Back to overview</Link>
        </div>
      </section>
    </div>
  );
}
