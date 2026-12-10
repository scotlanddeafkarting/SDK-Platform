import Link from 'next/link';

/** Tabs for merged staff pages. Only tabs the person may open are passed in (checked by the caller). */
export function SectionTabs({ tabs, current }: { tabs: { href: string; label: string; badge?: number }[]; current: string }) {
  if (tabs.length < 2) return null;
  return (
    <nav aria-label="Sections" className="mb-6 flex flex-wrap gap-1 border-b border-slate-200">
      {tabs.map((t) => (
        <Link key={t.href} href={t.href} aria-current={t.href === current ? 'page' : undefined} className={`-mb-px inline-flex items-center gap-2 border-b-[3px] px-4 py-2.5 text-sm font-bold ${t.href === current ? 'border-saltire text-ink' : 'border-transparent text-slate-500 hover:text-ink'}`}>
          {t.label}
          {t.badge ? <span className="rounded-full bg-red-600 px-2 py-0.5 text-[11px] font-bold text-white">{t.badge}</span> : null}
        </Link>
      ))}
    </nav>
  );
}

/** Keep only the tabs this person has permission for. */
export function allowedTabs(perms: readonly string[], tabs: { href: string; label: string; perm: string; badge?: number }[]) {
  return tabs.filter((t) => perms.includes(t.perm)).map(({ href, label, badge }) => ({ href, label, badge }));
}
