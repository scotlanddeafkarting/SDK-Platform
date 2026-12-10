import Link from 'next/link';
import { AlertCircle, CheckCircle2, Circle, XCircle } from 'lucide-react';
import type { Tone, WidgetView } from '@/lib/dashboard-data';
import type { LayoutItem } from '@/lib/dashboard-widgets';

const TONE: Record<Tone, string> = { green: 'text-emerald-700', amber: 'text-amber-700', red: 'text-red-700', blue: 'text-saltire', grey: 'text-slate-500' };
const ICON: Record<Tone, typeof CheckCircle2> = { green: CheckCircle2, amber: AlertCircle, red: XCircle, blue: Circle, grey: Circle };

/** Same widget cards as the staff dashboard. Icons and text carry meaning, not colour alone. */
export function WidgetGrid({ layout, titles, views }: { layout: LayoutItem[]; titles: Record<string, string>; views: Map<string, WidgetView> }) {
  if (layout.length === 0) return <p className="text-sm text-slate-500">No widgets turned on. Press Customise to add some.</p>;
  return <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
    {layout.map(({ id, size }) => { const v = views.get(id); return <section key={id} aria-labelledby={`w-${id}`} className={`rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200 ${size === 'wide' ? 'sm:col-span-2' : ''}`}>
      <div className="flex items-baseline justify-between gap-2"><h2 id={`w-${id}`} className="font-display text-sm font-bold uppercase tracking-wide text-ink">{titles[id] ?? id}</h2>{v?.href ? <Link href={v.href} className="text-sm font-semibold text-saltire hover:underline">{v.linkLabel ?? 'Open'}</Link> : null}</div>
      {v?.value ? <p className="mt-2 font-display text-4xl font-bold text-ink">{v.value}</p> : null}
      <ul className="mt-2 space-y-1.5 text-sm">{(v?.lines ?? []).map((l, i) => { const I = ICON[l.tone]; return <li key={i} className={`flex items-start gap-2 ${TONE[l.tone]}`}><I className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />{l.text}</li>; })}</ul>
    </section>; })}
  </div>;
}
