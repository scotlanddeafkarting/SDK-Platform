import type { LucideIcon } from 'lucide-react';

export function PageTitle({ title, intro, children }: { title: string; intro?: string; children?: React.ReactNode }) {
  return (
    <div className="sdk-page-title mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-display text-2xl font-extrabold uppercase text-ink md:text-3xl">{title}</h1>
        {intro && <p className="mt-1 text-slate-600">{intro}</p>}
      </div>
      {children}
    </div>
  );
}

export function Card({ title, action, children, className = '' }: { title?: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200 ${className}`}>
      {title && (
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 className="font-display text-sm font-bold uppercase tracking-wide text-ink">{title}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Stat({ icon: Icon, label, value, note, tone = 'blue' }: { icon: LucideIcon; label: string; value: string | number; note?: string; tone?: 'blue' | 'green' | 'amber' | 'red' }) {
  const tones = { blue: 'bg-saltire/10 text-saltire', green: 'bg-emerald-100 text-emerald-700', amber: 'bg-amber-100 text-amber-800', red: 'bg-red-100 text-red-700' };
  return (
    <div className="sdk-stat rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-slate-600">{label}</p>
        <span className={`rounded-lg p-2 ${tones[tone]}`}><Icon className="h-5 w-5" aria-hidden="true" /></span>
      </div>
      <p className="font-display mt-3 text-3xl font-extrabold text-ink">{value}</p>
      {note && <p className="mt-1 text-xs text-slate-500">{note}</p>}
    </div>
  );
}

const STATUS_TONE: Record<string, string> = {
  green: 'bg-emerald-100 text-emerald-800 ring-emerald-300',
  amber: 'bg-amber-100 text-amber-900 ring-amber-300',
  red: 'bg-red-100 text-red-800 ring-red-300',
  blue: 'bg-blue-100 text-blue-800 ring-blue-300',
  grey: 'bg-slate-100 text-slate-700 ring-slate-300',
};

export function toneFor(status: string): keyof typeof STATUS_TONE {
  const s = status.toLowerCase();
  // Negative words first: "not connected" must not match "connected".
  if (/(expired|lapsed|suspend|reject|unpaid|inactive|not in|not connected|offline)/.test(s)) return 'red';
  if (/(await|review|pending|outstanding|submitted|today|draft|not checked)/.test(s)) return 'amber';
  if (/(active|paid|open|carried|approved|verified|held|connected|online)/.test(s)) return 'green';
  if (/(planned|development|existing)/.test(s)) return 'blue';
  return 'grey';
}

/** Status pill: colour AND text, so meaning never depends on colour alone. */
export function StatusBadge({ status }: { status: string }) {
  return <span className={`sdk-status-badge sdk-status-${toneFor(status)} inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${STATUS_TONE[toneFor(status)]}`}><span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />{status}</span>;
}

export function DataTable({ caption, headers, rows }: { caption: string; headers: string[]; rows: React.ReactNode[][] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[600px] text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead><tr className="border-b border-slate-200 text-xs uppercase text-slate-500">{headers.map((h) => <th key={h} scope="col" className="px-3 py-2 font-semibold">{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((r, i) => <tr key={i} className="hover:bg-mist">{r.map((c, j) => <td key={j} className="px-3 py-2.5">{c}</td>)}</tr>)}
        </tbody>
      </table>
    </div>
  );
}

export function BarChart({ data, label }: { data: { label: string; value: number }[]; label: string }) {
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <figure>
      <div className="flex h-40 items-end gap-3" role="img" aria-label={`${label}: ${data.map((d) => `${d.label} ${d.value}`).join(', ')}`}>
        {data.map((d) => (
          <div key={d.label} className="flex flex-1 flex-col items-center gap-1">
            <span className="text-xs font-semibold text-slate-700">{d.value}</span>
            <div className="w-full rounded-t-md bg-gradient-to-t from-saltire-dark to-saltire-light" style={{ height: `${(d.value / max) * 100}%` }} />
            <span className="text-xs text-slate-500">{d.label}</span>
          </div>
        ))}
      </div>
      <figcaption className="sr-only">{label}</figcaption>
    </figure>
  );
}

export function ComingSoon({ text }: { text: string }) {
  return <p className="rounded-lg border border-dashed border-slate-300 bg-mist p-4 text-sm text-slate-600">{text}</p>;
}
