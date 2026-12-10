import { PageTitle } from '@/components/dashboard';
import { requirePermission } from '@/lib/auth/session';
import { SectionTabs, allowedTabs } from '@/components/SectionTabs';
import { connectDb } from '@/lib/db';
import { Account } from '@/lib/models';
import { DRIVER_GENDERS, Driver, eligibility, getEdkcSelection, type DriverGender } from '@/lib/karting';
import { removeFromTeam, saveTeamSettings, selectDriver } from './actions';

export const dynamic = 'force-dynamic';

const card = 'rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200';
const h3 = 'font-display text-sm font-bold uppercase tracking-wide text-ink';
const field = 'mt-1 block h-10 w-full rounded-md border px-2 text-sm';
const LABEL: Record<DriverGender, string> = { men: 'Men’s Team', women: 'Women’s Team' };

export default async function TeamsPage() {
  const user = await requirePermission('teams.manage');
  await connectDb();
  const [sel, drivers] = await Promise.all([getEdkcSelection(), Driver.find({ active: true }).sort({ number: 1 }).lean()]);
  const accounts = new Map((await Account.find({ _id: { $in: drivers.map((d) => d.accountId).filter((x): x is string => typeof x === 'string') } }, { membershipStatus: 1 }).lean()).map((a) => [String(a._id), a.membershipStatus]));
  const info = new Map(drivers.map((d) => [String(d._id), { d, e: eligibility(d, d.accountId ? accounts.get(d.accountId) ?? null : null) }]));
  const placed = new Set(DRIVER_GENDERS.flatMap((k) => [...sel.selected[k], ...sel.reserves[k]]));

  return (
    <>
      <PageTitle title="Drivers & Teams" intro={`${sel.name}: up to ${sel.limits.men} men and up to ${sel.limits.women} women represent Scotland. Limits are settings — change them below if SDK changes them.`} />
      <SectionTabs tabs={allowedTabs(user.permissions, [{ href: '/staff/drivers', label: 'Drivers', perm: 'races.manage' }, { href: '/staff/teams', label: 'Teams', perm: 'teams.manage' }])} current="/staff/teams" />
      <div className="grid gap-5 xl:grid-cols-2">
        {DRIVER_GENDERS.map((k) => {
          const chosen = sel.selected[k];
          const pool = drivers.filter((d) => d.selectionGroup === k && !placed.has(String(d._id)));
          const open = Math.max(0, sel.limits[k] - chosen.length);
          return (
            <section key={k} className={`${card} border-t-4 ${k === 'men' ? 'border-t-saltire' : 'border-t-sky-400'}`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div><h2 className="text-2xl font-bold text-ink">{LABEL[k]} — EDKC</h2><p className="mt-1 text-sm text-slate-500">{chosen.length} of up to {sel.limits[k]} selected · {sel.reserves[k].length} reserve{sel.reserves[k].length === 1 ? '' : 's'}</p></div>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-lg bg-mist p-3"><p className="text-[11px] font-bold uppercase text-slate-500">Team Manager</p><p className="mt-1 font-semibold text-ink">{sel.managers[k] ?? 'Not assigned'}</p></div>
                <div className="rounded-lg bg-mist p-3"><p className="text-[11px] font-bold uppercase text-slate-500">Captain</p><p className="mt-1 font-semibold text-ink">{sel.captains[k] ? info.get(sel.captains[k])?.d.name ?? '—' : 'Not chosen'}</p></div>
              </div>

              <h3 className={`${h3} mt-5`}>Selected drivers</h3>
              <ol className="mt-2 space-y-2">
                {chosen.map((idv, i) => {
                  const x = info.get(idv);
                  return (
                    <li key={idv} className="flex items-center justify-between gap-2 rounded-lg bg-mist px-3 py-2 ring-1 ring-slate-200">
                      <span className="flex items-center gap-3"><span className={`inline-flex h-8 w-10 items-center justify-center rounded-md font-extrabold text-white ${k === 'men' ? 'bg-saltire' : 'bg-sky-600'}`}>{x?.d.number ?? '?'}</span>
                        <span><span className="block font-semibold text-ink">{x?.d.name ?? 'Driver removed'}</span><span className="block text-xs text-slate-500">{sel.captains[k] === idv ? 'Captain' : `Place ${i + 1}`}{x && !x.e.ok ? ' · ⚠ no longer eligible' : ''}</span></span></span>
                      <form action={removeFromTeam}><input type="hidden" name="driverId" value={idv} /><button type="submit" className="h-8 rounded-md px-3 text-xs font-semibold text-red-700 ring-1 ring-red-300 hover:bg-red-50">Remove</button></form>
                    </li>
                  );
                })}
                {Array.from({ length: open }, (_, i) => <li key={`open-${i}`} className="rounded-lg border border-dashed border-slate-300 px-3 py-2.5 text-sm text-slate-500">Open place {chosen.length + i + 1}</li>)}
              </ol>

              <h3 className={`${h3} mt-5`}>Reserves</h3>
              <ul className="mt-2 flex flex-wrap gap-2">
                {sel.reserves[k].length === 0 && <li className="text-sm text-slate-500">None yet.</li>}
                {sel.reserves[k].map((idv) => (
                  <li key={idv} className="flex items-center gap-2 rounded-full bg-mist py-1 pl-3 pr-1 text-sm ring-1 ring-slate-200"><strong className="text-saltire">#{info.get(idv)?.d.number}</strong>{info.get(idv)?.d.name}
                    <form action={removeFromTeam}><input type="hidden" name="driverId" value={idv} /><button type="submit" aria-label={`Remove ${info.get(idv)?.d.name ?? 'driver'} from reserves`} className="rounded-full px-2 text-red-700 hover:bg-red-50">×</button></form></li>
                ))}
              </ul>

              <form action={selectDriver} className="mt-5 flex flex-wrap items-end gap-2 border-t border-slate-200 pt-4">
                <input type="hidden" name="group" value={k} />
                <label className="text-sm font-semibold">Add a driver<select name="driverId" required className="mt-1 block h-10 min-w-[220px] rounded-md border px-2 text-sm">
                  <option value="">Choose…</option>
                  {pool.map((d) => { const e = info.get(String(d._id))?.e; return <option key={String(d._id)} value={String(d._id)}>#{d.number} {d.name}{e?.ok ? '' : ' (not eligible)'}</option>; })}
                </select></label>
                <button type="submit" name="as" value="selected" disabled={open === 0} className="h-10 rounded-md bg-saltire px-3 text-sm font-semibold text-white hover:bg-saltire-dark disabled:opacity-40">Select</button>
                <button type="submit" name="as" value="reserve" className="h-10 rounded-md border px-3 text-sm font-semibold hover:bg-mist">Add as reserve</button>
              </form>
              {pool.length === 0 && <p className="mt-2 text-xs text-slate-500">No unplaced drivers in this group. Set a driver’s EDKC group in Driver Management.</p>}

              <details className="mt-4 rounded-lg ring-1 ring-slate-200">
                <summary className="cursor-pointer px-3 py-2 text-sm font-semibold text-saltire">Team settings</summary>
                <form action={saveTeamSettings} className="grid grid-cols-2 gap-3 p-3 text-sm">
                  <input type="hidden" name="group" value={k} />
                  <label className="font-semibold">Maximum drivers<input type="number" name="limit" min={1} max={30} required defaultValue={sel.limits[k]} className={field} /></label>
                  <label className="font-semibold">Team Manager<input name="manager" maxLength={80} defaultValue={sel.managers[k] ?? ''} className={field} /></label>
                  <label className="col-span-2 font-semibold">Captain<select name="captain" defaultValue={sel.captains[k] ?? ''} className={field}><option value="">Not chosen</option>{chosen.map((idv) => <option key={idv} value={idv}>{info.get(idv)?.d.name}</option>)}</select></label>
                  <button type="submit" className="col-span-2 h-10 rounded-md bg-saltire font-semibold text-white hover:bg-saltire-dark">Save settings</button>
                </form>
              </details>
            </section>
          );
        })}
      </div>
      <p className="mt-5 text-xs text-slate-500">Only eligible drivers (active membership, Code of Conduct, emergency contact, and guardian consent for juniors) can be selected. Reserves can be added any time. Every change is recorded in the audit log.</p>
    </>
  );
}
