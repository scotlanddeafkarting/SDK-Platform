import { redirect } from 'next/navigation';
import Link from 'next/link';
import { isValidObjectId } from 'mongoose';
import { Eye, Search } from 'lucide-react';
import { PageTitle } from '@/components/dashboard';
import { getCurrentUser, requirePermission } from '@/lib/auth/session';
import { SectionTabs, allowedTabs } from '@/components/SectionTabs';
import { connectDb } from '@/lib/db';
import { CATEGORY_LABEL, Driver, eligibility, type DriverDoc } from '@/lib/karting';
import { Account } from '@/lib/models';
import { MEMBERSHIP_STATUS_LABELS } from '@/lib/rbac';
import { saveDriver } from './actions';

export const dynamic = 'force-dynamic';

const card = 'rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200';
const h2 = 'font-display text-sm font-bold uppercase tracking-wide text-ink';
const field = 'mt-1 block h-10 w-full rounded-md border px-2 text-sm';
const Pill = ({ ok, children }: { ok: boolean; children: React.ReactNode }) => <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold ring-1 ${ok ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-red-50 text-red-700 ring-red-300'}`}>{children}</span>;
const FILTERS = [['', 'All'], ['adult', 'Adults'], ['junior', 'Juniors'], ['action', 'Need action']] as const;

function DriverForm({ d, accounts }: { d?: Partial<DriverDoc> & { _id?: unknown }; accounts: { id: string; label: string }[] }) {
  return (
    <form action={saveDriver} className="grid grid-cols-2 gap-3 text-sm">
      {d?._id ? <input type="hidden" name="id" value={String(d._id)} /> : null}
      <label className="col-span-2 font-semibold">Name<input name="name" required maxLength={80} defaultValue={d?.name ?? ''} className={field} /></label>
      <label className="font-semibold">Number<input type="number" name="number" required min={1} max={999} defaultValue={d?.number ?? ''} className={field} /></label>
      <label className="font-semibold">Category<select name="category" defaultValue={d?.category ?? 'adult'} className={field}><option value="adult">Adult (18+)</option><option value="junior">Junior (14–17)</option></select></label>
      <label className="font-semibold">EDKC group<select name="selectionGroup" defaultValue={d?.selectionGroup ?? ''} className={field}><option value="">—</option><option value="men">Men</option><option value="women">Women</option></select></label>
      <label className="font-semibold">SDK account<select name="accountId" defaultValue={d?.accountId ?? ''} className={field}><option value="">Not linked</option>{accounts.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</select></label>
      {([['codeOfConduct', 'Code of Conduct signed'], ['emergencyContact', 'Emergency contact on file'], ['guardianConsent', 'Parent/guardian consent (juniors)'], ['active', 'Active driver']] as const).map(([k, l]) => (
        <label key={k} className="col-span-2 flex items-center gap-2"><input type="checkbox" name={k} defaultChecked={k === 'active' ? d?.active ?? true : Boolean(d?.[k])} className="h-4 w-4" />{l}</label>
      ))}
      <button type="submit" className="col-span-2 h-10 rounded-md bg-saltire text-sm font-semibold text-white hover:bg-saltire-dark">{d?._id ? 'Save driver' : 'Add driver'}</button>
    </form>
  );
}

export default async function DriversPage({ searchParams }: { searchParams: Promise<{ f?: string; q?: string; id?: string }> }) {
  {
    // Menu item is shared with another tab: send people to the tab they are allowed to open.
    const me = await getCurrentUser();
    if (me && !me.permissions.includes('races.manage') && me.permissions.includes('teams.manage')) redirect('/staff/teams');
  }
  const user = await requirePermission('races.manage');
  const { f = '', q = '', id } = await searchParams;
  await connectDb();
  const [drivers, accountsRaw] = await Promise.all([
    Driver.find().sort({ number: 1 }).lean(),
    Account.find({}, { discordUsername: 1, discordDisplayName: 1, membershipStatus: 1 }).sort({ discordUsername: 1 }).limit(500).lean(),
  ]);
  const acc = new Map(accountsRaw.map((a) => [String(a._id), a]));
  const accounts = accountsRaw.map((a) => ({ id: String(a._id), label: `${a.discordDisplayName || a.discordUsername} (@${a.discordUsername})` }));
  const rows = drivers.map((d) => {
    const a = d.accountId ? acc.get(d.accountId) : undefined;
    const membership = a ? a.membershipStatus : null;
    return { d, membership, e: eligibility(d, membership) };
  });
  const term = q.trim().toLowerCase();
  const shown = rows.filter(({ d, e }) =>
    (f === '' || (f === 'action' ? !e.ok : d.category === f)) &&
    (!term || d.name.toLowerCase().includes(term) || String(d.number) === term));
  const sel = id && isValidObjectId(id) ? rows.find((r) => String(r.d._id) === id) : undefined;
  const qs = (x: Record<string, string>) => { const p = new URLSearchParams({ ...(f ? { f } : {}), ...(q ? { q } : {}), ...x }); return `/staff/drivers?${p.toString()}`; };
  void user;

  return (
    <>
      <PageTitle title="Drivers & Teams" intro="Driver profiles, numbers, categories and eligibility. Membership status comes from the linked SDK account." />
      <SectionTabs tabs={allowedTabs(user.permissions, [{ href: '/staff/drivers', label: 'Drivers', perm: 'races.manage' }, { href: '/staff/teams', label: 'Teams', perm: 'teams.manage' }])} current="/staff/drivers" />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {([['Drivers', rows.length, 'text-ink'], ['Eligible to race', rows.filter((r) => r.e.ok).length, 'text-emerald-700'], ['Juniors', rows.filter((r) => r.d.category === 'junior').length, 'text-ink'], ['Need action', rows.filter((r) => !r.e.ok).length, 'text-amber-700']] as const).map(([l, n, tone]) => (
          <div key={l} className={card}><p className="text-xs font-bold uppercase text-slate-500">{l}</p><p className={`mt-1 text-3xl font-bold ${tone}`}>{n}</p></div>
        ))}
      </div>
      <div className="flex flex-wrap items-start gap-5">
        <section className={`${card} min-w-0 flex-[999_1_620px]`}>
          <div className="flex flex-wrap items-end gap-2">
            <form method="get" className="flex items-end gap-2">
              {f && <input type="hidden" name="f" value={f} />}
              <label className="text-sm font-semibold"><span className="flex items-center gap-1"><Search className="h-4 w-4" aria-hidden="true" /> Search</span><input type="search" name="q" defaultValue={q} placeholder="Name or number" className="mt-1 h-10 w-52 rounded-md border px-3 text-sm" /></label>
            </form>
            {FILTERS.map(([k, l]) => (
              <Link key={k} href={k ? qs({ f: k }) : `/staff/drivers${q ? `?q=${encodeURIComponent(q)}` : ''}`} aria-current={f === k ? 'page' : undefined} className={`h-10 rounded-md px-3 text-sm font-semibold leading-10 ring-1 ${f === k ? 'bg-saltire text-white ring-saltire' : 'bg-white text-slate-700 ring-slate-200 hover:bg-mist'}`}>{l}</Link>
            ))}
          </div>
          {shown.length === 0 ? <p className="mt-4 text-sm text-slate-500">No drivers{rows.length ? ' match this filter' : ' yet — add the first one on the right'}.</p> : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <caption className="sr-only">Drivers</caption>
                <thead><tr className="border-b border-slate-200 text-xs uppercase text-slate-500"><th scope="col" className="px-2 py-2">No.</th><th scope="col" className="px-2 py-2">Driver</th><th scope="col" className="px-2 py-2">Category</th><th scope="col" className="px-2 py-2">Membership</th><th scope="col" className="px-2 py-2">Eligible</th><th scope="col" className="px-2 py-2"><span className="sr-only">View</span></th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {shown.map(({ d, membership, e }) => (
                    <tr key={String(d._id)} className={sel && String(sel.d._id) === String(d._id) ? 'bg-blue-50' : ''}>
                      <td className="px-2 py-2.5"><span className="inline-flex h-7 w-10 items-center justify-center rounded-md bg-saltire font-extrabold text-white">{d.number}</span></td>
                      <td className="px-2 py-2.5 font-semibold text-ink">{d.name}{!d.active && <span className="ml-2 text-xs text-slate-500">(inactive)</span>}</td>
                      <td className="px-2 py-2.5">{CATEGORY_LABEL[d.category]}</td>
                      <td className="px-2 py-2.5">{membership ? <Pill ok={membership === 'active'}>{MEMBERSHIP_STATUS_LABELS[membership as keyof typeof MEMBERSHIP_STATUS_LABELS] ?? membership}</Pill> : <Pill ok={false}>Not linked</Pill>}</td>
                      <td className="px-2 py-2.5"><Pill ok={e.ok}>{e.ok ? 'Yes' : 'Not yet'}</Pill></td>
                      <td className="px-2 py-2.5 text-right"><Link href={qs({ id: String(d._id) })} className="inline-flex items-center gap-1 rounded-md bg-saltire px-3 py-1.5 text-xs font-semibold text-white hover:bg-saltire-dark"><Eye className="h-3.5 w-3.5" aria-hidden="true" /> View</Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className={`${card} w-full max-w-sm flex-[1_1_320px]`}>
          {sel ? (
            <>
              <div className="flex items-center gap-3">
                <span className="flex h-14 w-14 items-center justify-center rounded-xl bg-saltire text-2xl font-extrabold text-white">{sel.d.number}</span>
                <div><h2 className="text-xl font-bold text-ink">{sel.d.name}</h2><p className="text-sm font-semibold text-saltire">{CATEGORY_LABEL[sel.d.category]}{sel.d.selectionGroup ? ` · EDKC ${sel.d.selectionGroup === 'men' ? 'Men' : 'Women'}` : ''}</p></div>
              </div>
              <h3 className={`${h2} mt-5`}>Eligibility</h3>
              {sel.e.ok ? <p className="mt-2 rounded-lg bg-emerald-50 p-3 text-sm ring-1 ring-emerald-200">Eligible to race.</p> : (
                <ul className="mt-2 space-y-1.5 text-sm">{sel.e.reasons.map((r) => <li key={r} className="rounded-lg bg-red-50 px-3 py-2 ring-1 ring-red-300">{r}</li>)}</ul>
              )}
              <h3 className={`${h2} mt-5`}>Edit driver</h3>
              <div className="mt-3"><DriverForm d={sel.d} accounts={accounts} /></div>
              <Link href={`/staff/drivers${f ? `?f=${f}` : ''}`} className="mt-4 inline-block text-sm font-semibold text-saltire hover:underline">+ Add a new driver instead</Link>
            </>
          ) : (
            <>
              <h2 className={h2}>Add driver</h2>
              <div className="mt-3"><DriverForm accounts={accounts} /></div>
            </>
          )}
          <p className="mt-4 text-xs text-slate-500">Emergency contact and consent details stay in the member’s record — only “on file” is shown here. Race results are imported by CSV.</p>
        </section>
      </div>
    </>
  );
}
