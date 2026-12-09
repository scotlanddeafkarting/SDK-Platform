import Link from 'next/link';
import { AlertCircle, CheckCircle2, Circle, XCircle } from 'lucide-react';
import { PageTitle } from '@/components/dashboard';
import { requirePermission } from '@/lib/auth/session';
import { loadWidgets, type Tone } from '@/lib/dashboard-data';
import { cleanLayout, WIDGETS, type LayoutItem } from '@/lib/dashboard-widgets';
import { connectDb } from '@/lib/db';
import { Account } from '@/lib/models';
import { DashboardFrame } from './DashboardFrame';

export const dynamic = 'force-dynamic';

const TONE: Record<Tone, string> = { green: 'text-emerald-700', amber: 'text-amber-700', red: 'text-red-700', blue: 'text-saltire', grey: 'text-slate-500' };
const ICON: Record<Tone, typeof CheckCircle2> = { green: CheckCircle2, amber: AlertCircle, red: XCircle, blue: Circle, grey: Circle };

export default async function StaffDashboard() {
  const user = await requirePermission('staff.access');
  await connectDb();
  const acc = await Account.findOne({ sdkAccountId: user.accountId }, { dashboardWidgets: 1 }).lean();
  const layout: LayoutItem[] = cleanLayout(acc?.dashboardWidgets ?? null, user.permissions);
  const views = await loadWidgets(layout.map((l) => l.id), user);
  const options = WIDGETS.map((w) => ({ id: w.id, title: w.title, permission: w.permission, allowed: user.permissions.includes(w.permission) }));

  return <>
    <PageTitle title="Dashboard" intro={`Signed in as ${user.displayName}. Choose the widgets you need with Customise.`} />
    <DashboardFrame options={options} layout={layout}>
      {layout.length === 0 ? <p className="text-sm text-slate-500">No widgets turned on. Press Customise to add some.</p> : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {layout.map(({ id, size }) => {
            const def = WIDGETS.find((w) => w.id === id)!;
            const v = views.get(id);
            return <section key={id} aria-labelledby={`w-${id}`} className={`rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200 ${size === 'wide' ? 'sm:col-span-2' : ''}`}>
              <div className="flex items-baseline justify-between gap-2">
                <h2 id={`w-${id}`} className="font-display text-sm font-bold uppercase tracking-wide text-ink">{def.title}</h2>
                {v?.href ? <Link href={v.href} className="text-sm font-semibold text-saltire hover:underline">{v.linkLabel ?? 'Open'}</Link> : null}
              </div>
              {v?.value ? <p className="mt-2 font-display text-4xl font-bold text-ink">{v.value}</p> : null}
              <ul className="mt-2 space-y-1.5 text-sm">
                {(v?.lines ?? []).map((l, i) => { const I = ICON[l.tone]; return <li key={i} className={`flex items-start gap-2 ${TONE[l.tone]}`}><I className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />{l.text}</li>; })}
              </ul>
            </section>;
          })}
        </div>
      )}
    </DashboardFrame>
  </>;
}
