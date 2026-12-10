'use client';
import { useState, useTransition } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import type { LayoutItem, WidgetSize } from '@/lib/dashboard-widgets';

interface Option { id: string; title: string; permission: string; allowed: boolean }

/** Customise panel: on/off, Small/Wide, move up/down. Buttons (not drag) so it works with a keyboard. */
export function DashboardCustomiser({ options, layout, onDone, saveDashboard, resetDashboard, lockedHint = 'Greyed widgets need a permission you don’t have.' }: { options: Option[]; layout: LayoutItem[]; onDone?: () => void; saveDashboard: (json: string) => Promise<void>; resetDashboard: () => Promise<void>; lockedHint?: string }) {
  const [items, setItems] = useState<LayoutItem[]>(layout);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState('');
  const on = new Map(items.map((i) => [i.id, i.size]));
  const ordered = [...items.map((i) => options.find((o) => o.id === i.id)).filter((o): o is Option => Boolean(o)), ...options.filter((o) => !on.has(o.id))];
  const move = (id: string, d: number) => setItems((l) => { const i = l.findIndex((x) => x.id === id); const j = i + d; if (i < 0 || j < 0 || j >= l.length) return l; const n = [...l]; const a = n[i]!; n[i] = n[j]!; n[j] = a; return n; });
  const size = (id: string, s: WidgetSize) => setItems((l) => on.has(id) ? l.map((x) => (x.id === id ? { ...x, size: s } : x)) : [...l, { id, size: s }]);
  const flip = (id: string) => setItems((l) => (on.has(id) ? l.filter((x) => x.id !== id) : [...l, { id, size: 'small' }]));
  const btn = (active: boolean) => `h-9 rounded-md px-3 text-xs font-semibold ring-1 ${active ? 'bg-saltire text-white ring-saltire' : 'ring-slate-300 hover:bg-mist'}`;

  return (
    <section aria-label="Customise dashboard" className="mb-6 rounded-xl bg-white p-5 shadow-sm ring-2 ring-saltire/40">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-sm font-bold uppercase tracking-wide text-ink">Customise widgets</h2>
        <div className="flex gap-2">
          <button type="button" disabled={pending} onClick={() => start(async () => { await resetDashboard(); setMsg('Reset to default.'); onDone?.(); })} className="h-10 rounded-md px-4 text-sm font-semibold ring-1 ring-slate-300 hover:bg-mist">Reset to default</button>
          <button type="button" disabled={pending} onClick={() => start(async () => { await saveDashboard(JSON.stringify(items)); setMsg('Layout saved.'); onDone?.(); })} className="h-10 rounded-md bg-saltire px-4 text-sm font-semibold text-white hover:bg-saltire-dark">{pending ? 'Saving…' : 'Save layout'}</button>
        </div>
      </div>
      <p className="mt-2 text-sm text-slate-500">Turn widgets on or off, choose Small or Wide, and move them with the arrows. Saved to your account. {lockedHint}</p>
      <p role="status" aria-live="polite" className="mt-1 text-sm font-semibold text-emerald-700">{msg}</p>
      <ol className="mt-3 space-y-2">
        {ordered.map((o) => {
          const isOn = on.has(o.id); const sz = on.get(o.id);
          return <li key={o.id} className={`flex flex-wrap items-center justify-between gap-2 rounded-lg p-3 ring-1 ring-slate-200 ${o.allowed ? '' : 'opacity-50'}`}>
            <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
              <input type="checkbox" className="h-5 w-5" checked={isOn} disabled={!o.allowed} onChange={() => flip(o.id)} />
              <span><span className="block font-semibold text-ink">{o.title}</span><span className="block text-xs text-slate-500">{o.allowed ? o.permission : `Needs: ${o.permission}`}</span></span>
            </label>
            {o.allowed ? <div className="flex items-center gap-1.5">
              <button type="button" aria-pressed={isOn && sz === 'small'} onClick={() => size(o.id, 'small')} className={btn(isOn && sz === 'small')}>Small</button>
              <button type="button" aria-pressed={isOn && sz === 'wide'} onClick={() => size(o.id, 'wide')} className={btn(isOn && sz === 'wide')}>Wide</button>
              <button type="button" disabled={!isOn} aria-label={`Move ${o.title} up`} onClick={() => move(o.id, -1)} className="h-9 w-9 rounded-md ring-1 ring-slate-300 hover:bg-mist disabled:opacity-40"><ArrowUp className="mx-auto h-4 w-4" aria-hidden="true" /></button>
              <button type="button" disabled={!isOn} aria-label={`Move ${o.title} down`} onClick={() => move(o.id, 1)} className="h-9 w-9 rounded-md ring-1 ring-slate-300 hover:bg-mist disabled:opacity-40"><ArrowDown className="mx-auto h-4 w-4" aria-hidden="true" /></button>
            </div> : null}
          </li>;
        })}
      </ol>
    </section>
  );
}
