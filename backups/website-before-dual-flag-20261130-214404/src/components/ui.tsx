import type { LucideIcon } from 'lucide-react';
import { CalendarDays, MapPin } from 'lucide-react';

export function PageHero({ eyebrow, title, intro }: { eyebrow?: string; title: string; intro?: string }) {
  return (
    <section className="angle-bottom relative overflow-hidden bg-navy pb-20 pt-14 text-white">
      <div className="racing-stripes absolute inset-0" aria-hidden="true" />
      <div className="relative mx-auto max-w-7xl px-4">
        {eyebrow && <p className="font-display text-sm font-bold uppercase text-saltire-light">{eyebrow}</p>}
        <h1 className="font-display mt-2 text-4xl font-extrabold uppercase md:text-5xl">{title}</h1>
        {intro && <p className="mt-4 max-w-2xl text-lg text-white/80">{intro}</p>}
      </div>
    </section>
  );
}

export function SectionTitle({ eyebrow, title, light = false }: { eyebrow?: string; title: string; light?: boolean }) {
  return (
    <div className="mb-8">
      {eyebrow && <p className={`font-display text-sm font-bold uppercase ${light ? 'text-saltire-light' : 'text-saltire'}`}>{eyebrow}</p>}
      <h2 className={`font-display mt-1 text-3xl font-extrabold uppercase ${light ? 'text-white' : 'text-ink'}`}>{title}</h2>
      <div className="mt-3 flex h-1 w-24 overflow-hidden rounded" aria-hidden="true">
        <span className="w-2/3 bg-saltire" /><span className="w-1/3 bg-ink" />
      </div>
    </div>
  );
}

export function formatDate(iso: string, opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }) {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-GB', { ...opts, timeZone: 'Europe/London' });
}

export function EventCard({ e }: { e: { title: string; date: string; time: string; venue: string; type: string; spaces: number; booked: number } }) {
  const d = new Date(`${e.date}T12:00:00Z`);
  return (
    <article className="group flex overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg">
      <div className="flex w-24 shrink-0 flex-col items-center justify-center bg-saltire text-white">
        <span className="font-display text-3xl font-extrabold">{d.getUTCDate()}</span>
        <span className="text-xs font-semibold uppercase">{d.toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' })}</span>
      </div>
      <div className="flex-1 p-4">
        <p className="text-xs font-bold uppercase tracking-wide text-saltire">{e.type}</p>
        <h3 className="mt-1 font-semibold text-ink">{e.title}</h3>
        <p className="mt-2 flex items-center gap-1.5 text-sm text-slate-600"><CalendarDays className="h-4 w-4" aria-hidden="true" />{formatDate(e.date)} · {e.time}</p>
        <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-600"><MapPin className="h-4 w-4" aria-hidden="true" />{e.venue}</p>
        {e.spaces > 0 && <p className="mt-2 text-xs font-medium text-slate-500">{e.spaces - e.booked} of {e.spaces} spaces left</p>}
      </div>
    </article>
  );
}

export function Feature({ icon: Icon, title, text }: { icon: LucideIcon; title: string; text: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <span className="inline-flex h-11 w-11 items-center justify-center rounded-lg bg-saltire/10 text-saltire"><Icon className="h-6 w-6" aria-hidden="true" /></span>
      <h3 className="font-display mt-4 text-lg font-bold uppercase">{title}</h3>
      <p className="mt-2 text-slate-600">{text}</p>
    </div>
  );
}
