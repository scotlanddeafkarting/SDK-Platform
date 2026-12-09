import Link from 'next/link';
import { isValidObjectId } from 'mongoose';
import { PageTitle } from '@/components/dashboard';
import { requirePermission } from '@/lib/auth/session';
import { connectDb } from '@/lib/db';
import { CHAMP_LABEL, Championship, Driver, SCORING_POSITIONS, TIE_BREAK_RULE, standings } from '@/lib/karting';
import { createChampionship, saveRoundResults, savePointsTable, setRoundPublished, setStandingsPublished } from './actions';

export const dynamic = 'force-dynamic';

const card = 'rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200';
const h2 = 'font-display text-sm font-bold uppercase tracking-wide text-ink';
const field = 'mt-1 block h-10 w-full rounded-md border px-2 text-sm';
const MEDAL = ['bg-[#d4a72c] text-black', 'bg-[#a7b4c2] text-black', 'bg-[#b4793f] text-black'];
const RTONE = { pending: 'text-slate-500 ring-slate-200', draft: 'bg-amber-50 text-amber-700 ring-amber-200', published: 'bg-emerald-50 text-emerald-700 ring-emerald-200' } as const;
const RLABEL = { pending: 'No results', draft: 'Draft results', published: 'Published' } as const;
const STATUS = { finished: '', dnf: 'DNF', dns: 'DNS', dsq: 'DSQ' } as const;

export default async function ChampionshipPage({ searchParams }: { searchParams: Promise<{ id?: string; round?: string }> }) {
  const user = await requirePermission('championship.manage');
  const canPublish = user.permissions.includes('results.publish');
  const { id, round } = await searchParams;
  await connectDb();
  const [all, drivers] = await Promise.all([Championship.find().sort({ season: -1, kind: 1 }).lean(), Driver.find({}, { name: 1, number: 1, active: 1 }).sort({ number: 1 }).lean()]);
  const dmap = new Map(drivers.map((d) => [String(d._id), d]));
  const sel = (id && isValidObjectId(id) ? all.find((c) => String(c._id) === id) : undefined) ?? all[0];
  const ri = round !== undefined ? Number.parseInt(round, 10) : -1;
  const rsel = sel && ri >= 0 ? sel.rounds[ri] : undefined;
  const table = sel ? standings(sel) : [];
  const done = sel ? sel.rounds.filter((r) => r.status === 'published').length : 0;
  const thisYear = new Date().getFullYear();

  return (
    <>
      <PageTitle title="Championship Management" intro="Entries, round results and standings. The points table is set by SDK each season; publishing a round fixes its points, so later changes never alter published results." />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {all.map((c) => (
          <Link key={String(c._id)} href={`/staff/championship?id=${String(c._id)}`} aria-current={sel && String(sel._id) === String(c._id) ? 'page' : undefined}
            className={`rounded-md px-3 py-2 text-sm font-semibold ring-1 ${sel && String(sel._id) === String(c._id) ? 'bg-saltire text-white ring-saltire' : 'bg-white text-slate-700 ring-slate-200 hover:bg-mist'}`}>{c.name}</Link>
        ))}
        <form action={createChampionship} className="ml-auto flex items-end gap-2">
          <label className="text-sm font-semibold">Season<input type="number" name="season" min={2020} max={2100} defaultValue={thisYear + 1} className="mt-1 block h-10 w-24 rounded-md border px-2 text-sm" /></label>
          <label className="text-sm font-semibold">Championship<select name="kind" className="mt-1 block h-10 rounded-md border px-2 text-sm"><option value="league">League Championship</option><option value="duo">Duo Driver Championship</option><option value="quad">Quad Driver Championship</option></select></label>
          <button type="submit" className="h-10 rounded-md bg-saltire px-3 text-sm font-semibold text-white hover:bg-saltire-dark">+ Create</button>
        </form>
      </div>

      {!sel ? <section className={card}><p className="text-slate-600">No championships yet. Create the League Championship above.</p></section> : (
        <>
          <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className={card}><p className="text-xs font-bold uppercase text-slate-500">Championship</p><p className="mt-1 font-bold text-ink">{CHAMP_LABEL[sel.kind]}</p></div>
            <div className={card}><p className="text-xs font-bold uppercase text-slate-500">Rounds published</p><p className="mt-1 text-3xl font-bold text-ink">{done} <span className="text-base text-slate-500">of {sel.rounds.length}</span></p></div>
            <div className={card}><p className="text-xs font-bold uppercase text-slate-500">Drivers scored</p><p className="mt-1 text-3xl font-bold text-ink">{table.length}</p></div>
            <div className={card}><p className="text-xs font-bold uppercase text-slate-500">Standings</p>
              {canPublish ? (
                <form action={setStandingsPublished} className="mt-1"><input type="hidden" name="id" value={String(sel._id)} /><input type="hidden" name="publish" value={sel.standingsPublished ? 'no' : 'yes'} />
                  <button type="submit" className={`rounded-full px-3 py-1 text-xs font-bold ring-1 ${sel.standingsPublished ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-amber-50 text-amber-700 ring-amber-200'}`}>{sel.standingsPublished ? 'Public — click to hide' : 'Hidden — click to publish'}</button></form>
              ) : <p className="mt-1 text-sm">{sel.standingsPublished ? 'Public' : 'Hidden'}</p>}
            </div>
          </div>

          {sel.kind !== 'league' && sel.rounds.length === 0 && <p className="mb-5 rounded-lg bg-blue-50 p-3 text-sm ring-1 ring-blue-200">The {CHAMP_LABEL[sel.kind]} format (teams and rounds) will be set up when SDK agrees it.</p>}

          <div className="flex flex-wrap items-start gap-5">
            <section className={`${card} min-w-0 flex-[999_1_620px]`}>
              <h2 className={h2}>Standings</h2>
              {table.length === 0 ? <p className="mt-3 text-sm text-slate-500">No published rounds yet.</p> : (
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full min-w-[640px] text-left text-sm">
                    <caption className="sr-only">{sel.name} standings</caption>
                    <thead><tr className="border-b border-slate-200 text-xs uppercase text-slate-500"><th scope="col" className="px-2 py-2">Pos</th><th scope="col" className="px-2 py-2">Driver</th>{sel.rounds.map((r) => <th key={r.name} scope="col" className={`px-2 py-2 text-center ${r.isFinal ? 'text-[#d4a72c]' : ''}`}>{r.isFinal ? 'Final' : r.name.replace('Round ', 'R')}</th>)}<th scope="col" className="px-2 py-2 text-right">Points</th></tr></thead>
                    <tbody className="divide-y divide-slate-100">
                      {table.map((row, i) => {
                        const d = dmap.get(row.driverId);
                        return (
                          <tr key={row.driverId}>
                            <td className="px-2 py-2.5"><span className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-extrabold ${MEDAL[i] ?? 'bg-mist text-ink ring-1 ring-slate-200'}`}>{i + 1}</span></td>
                            <td className="px-2 py-2.5 font-semibold text-ink">{d ? `#${d.number} ${d.name}` : 'Removed driver'}{row.tied && <span className="ml-2 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700 ring-1 ring-amber-200">TIE</span>}</td>
                            {row.perRound.map((p, j) => <td key={j} className={`px-2 py-2.5 text-center ${p === null ? 'text-slate-400' : ''}`}>{p ?? '–'}</td>)}
                            <td className="px-2 py-2.5 text-right text-base font-extrabold text-ink">{row.total}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
              {table.some((r) => r.tied) && <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm ring-1 ring-amber-200"><strong>Tie:</strong> drivers marked TIE have equal points. {TIE_BREAK_RULE}</p>}
              <p className="mt-2 text-xs text-slate-500">Order: total points. Ties are not broken automatically. {TIE_BREAK_RULE}</p>

              {rsel && (
                <div className="mt-6 border-t border-slate-200 pt-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className={h2}>{rsel.name} results</h2>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ring-1 ${RTONE[rsel.status]}`}>{RLABEL[rsel.status]}</span>
                  </div>
                  {rsel.results.length > 0 && (
                    <table className="mt-3 w-full text-left text-sm">
                      <caption className="sr-only">{rsel.name} results</caption>
                      <thead><tr className="border-b border-slate-200 text-xs uppercase text-slate-500"><th scope="col" className="px-2 py-2">Pos</th><th scope="col" className="px-2 py-2">Driver</th><th scope="col" className="px-2 py-2 text-right">Points</th></tr></thead>
                      <tbody className="divide-y divide-slate-100">
                        {rsel.results.map((x) => { const d = dmap.get(x.driverId); return (
                          <tr key={x.driverId}><td className="px-2 py-2">{x.position ?? STATUS[x.status]}</td><td className="px-2 py-2">{d ? `#${d.number} ${d.name}` : '—'}</td><td className="px-2 py-2 text-right">{rsel.status === 'published' ? x.points : '(on publish)'}</td></tr>
                        ); })}
                      </tbody>
                    </table>
                  )}
                  {rsel.status !== 'published' && (
                    <form action={saveRoundResults} className="mt-4 space-y-4">
                      <input type="hidden" name="id" value={String(sel._id)} /><input type="hidden" name="round" value={ri} />
                      <div>
                        <p className="text-sm font-semibold text-ink">Finishing order</p>
                        <p className="text-xs text-slate-500">Choose the driver for each position. Leave the rest empty.</p>
                        <div className="mt-2 grid gap-2 sm:grid-cols-2">
                          {Array.from({ length: SCORING_POSITIONS }, (_, i) => {
                            const cur = rsel.results.find((x) => x.status === 'finished' && x.position === i + 1)?.driverId ?? '';
                            return (
                              <label key={i} className="flex items-center gap-2 text-sm">
                                <span className={`inline-flex h-8 w-10 shrink-0 items-center justify-center rounded-md text-xs font-extrabold ${MEDAL[i] ?? 'bg-mist text-ink ring-1 ring-slate-200'}`}>P{i + 1}</span>
                                <span className="sr-only">Position {i + 1}</span>
                                <select name={`pos${i + 1}`} defaultValue={cur} className="h-9 min-w-0 flex-1 rounded-md border px-2 text-sm">
                                  <option value="">—</option>
                                  {drivers.filter((d) => d.active || String(d._id) === cur).map((d) => <option key={String(d._id)} value={String(d._id)}>#{d.number} {d.name}</option>)}
                                </select>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-ink">Did not finish / did not start / disqualified</p>
                        <div className="mt-2 grid gap-2 sm:grid-cols-2">
                          {Array.from({ length: 10 }, (_, i) => {
                            const out = rsel.results.filter((x) => x.status !== 'finished')[i];
                            return (
                              <div key={i} className="flex gap-2">
                                <label className="sr-only" htmlFor={`out${i + 1}`}>Driver</label>
                                <select id={`out${i + 1}`} name={`out${i + 1}`} defaultValue={out?.driverId ?? ''} className="h-9 min-w-0 flex-1 rounded-md border px-2 text-sm">
                                  <option value="">—</option>
                                  {drivers.filter((d) => d.active || String(d._id) === out?.driverId).map((d) => <option key={String(d._id)} value={String(d._id)}>#{d.number} {d.name}</option>)}
                                </select>
                                <label className="sr-only" htmlFor={`outStatus${i + 1}`}>Reason</label>
                                <select id={`outStatus${i + 1}`} name={`outStatus${i + 1}`} defaultValue={out?.status ?? 'dnf'} className="h-9 w-24 rounded-md border px-2 text-sm"><option value="dnf">DNF</option><option value="dns">DNS</option><option value="dsq">DSQ</option></select>
                              </div>
                            );
                          })}
                        </div>
                        <p className="mt-1 text-xs text-slate-500">DNF, DNS and DSQ score 0.</p>
                      </div>
                      <button type="submit" className="h-10 rounded-md border px-4 text-sm font-semibold hover:bg-mist">Check and save as draft</button>
                    </form>
                  )}
                  {canPublish && rsel.results.length > 0 && (
                    <form action={setRoundPublished} className="mt-3">
                      <input type="hidden" name="id" value={String(sel._id)} /><input type="hidden" name="round" value={ri} /><input type="hidden" name="publish" value={rsel.status === 'published' ? 'no' : 'yes'} />
                      <button type="submit" className={`h-10 rounded-md px-4 text-sm font-semibold ${rsel.status === 'published' ? 'border border-red-300 text-red-700 hover:bg-red-50' : 'bg-saltire text-white hover:bg-saltire-dark'}`}>{rsel.status === 'published' ? 'Unpublish round' : 'Publish round (fixes points)'}</button>
                    </form>
                  )}
                </div>
              )}
            </section>

            <div className="w-full max-w-sm flex-[1_1_320px] space-y-5">
              <section className={card}>
                <h2 className={h2}>Rounds</h2>
                <ol className="mt-3 space-y-2 text-sm">
                  {sel.rounds.map((r, i) => (
                    <li key={r.name}>
                      <Link href={`/staff/championship?id=${String(sel._id)}&round=${i}`} aria-current={ri === i ? 'true' : undefined}
                        className={`flex items-center justify-between gap-2 rounded-lg px-3 py-2.5 ring-1 ${ri === i ? 'bg-blue-50 ring-[#58b7ff]' : 'bg-mist ring-slate-200 hover:ring-[#58b7ff]'} ${r.isFinal ? 'shadow-[inset_0_0_0_1px_#d4a72c]' : ''}`}>
                        <span className="font-semibold text-ink">{r.name}{r.multiplier !== 1 ? ` ×${r.multiplier}` : ''}</span>
                        <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ring-1 ${RTONE[r.status]}`}>{RLABEL[r.status]}</span>
                      </Link>
                    </li>
                  ))}
                </ol>
              </section>
              <section className={card}>
                <h2 className={h2}>Points table</h2>
                <form action={savePointsTable} className="mt-3 space-y-3 text-sm">
                  <input type="hidden" name="id" value={String(sel._id)} />
                  <p className="text-xs text-slate-500">Points for each finishing position, 1st to {SCORING_POSITIONS}th. Leave a box empty for 0.</p>
                  <div className="grid grid-cols-4 gap-2">
                    {Array.from({ length: SCORING_POSITIONS }, (_, i) => (
                      <label key={i} className="text-xs font-semibold text-slate-600">{i + 1}{['st', 'nd', 'rd'][i] ?? (i >= 20 && i <= 22 ? ['st', 'nd', 'rd'][i - 20] : 'th')}
                        <input type="number" name={`p${i + 1}`} min={0} max={1000} step="0.5" defaultValue={sel.points.positions[i] ?? ''} className="mt-0.5 block h-9 w-full rounded-md border px-1.5 text-sm" />
                      </label>
                    ))}
                  </div>
                  {sel.rounds.some((r) => r.isFinal) && <label className="block font-semibold">Final counts ×<input type="number" step="0.5" min={0} max={5} name="finalMultiplier" defaultValue={sel.rounds.find((r) => r.isFinal)?.multiplier ?? 1} className={field} /></label>}
                  <p className="rounded-lg bg-mist p-3 text-xs"><strong>Tie-break:</strong> {TIE_BREAK_RULE}</p>
                  <button type="submit" className="h-10 w-full rounded-md bg-saltire text-sm font-semibold text-white hover:bg-saltire-dark">Save points table</button>
                  {!sel.points.positions.length && <p className="text-xs text-amber-700">Not set yet — rounds cannot be published until SDK agrees the points.</p>}
                </form>
              </section>
            </div>
          </div>
        </>
      )}
    </>
  );
}
