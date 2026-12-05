'use client';
import { useState } from 'react';
import { CalendarDays, Trophy, Users, Flag, ChevronDown } from 'lucide-react';

type Driver = {driver:string; points:number; wins:number};
type Team = {team:string; points:number};
export type PublicSeason = {year:number; demo:boolean; drivers:Driver[]; teams:Team[]};
type Row = {name:string; points:number; wins?:number};

function rank<T>(rows:T[], score:(r:T)=>number) {
  const sorted=[...rows].sort((a,b)=>score(b)-score(a));
  return sorted.map((row,i)=>({row,pos:i>0 && score(row)===score(sorted[i-1]!) ? sorted.findIndex(r=>score(r)===score(row))+1 : i+1}));
}
function Leaderboard({title,kind,rows,metric,year}:{title:string;kind:'driver'|'team'|'wins';rows:Row[];metric:'points'|'wins';year:number}) {
  const Icon=kind==='team'?Users:kind==='wins'?Trophy:Flag;
  const ranked=rank(rows,r=>metric==='wins'?(r.wins??0):r.points);
  return <section className="sdk-stats-panel" aria-label={title}>
    <header className="sdk-stats-panel-header"><Icon className="h-7 w-7 shrink-0 text-saltire-light" aria-hidden="true"/><div><h2 className="font-display text-xl font-black uppercase italic">{title}</h2><p className="mt-1 text-xs text-white/65">{year} Season</p></div></header>
    {ranked.length===0?<div className="sdk-stats-empty"><Icon className="mx-auto mb-3 h-9 w-9 text-saltire-light" aria-hidden="true"/><h3 className="font-bold">No results published yet</h3><p className="mt-2 text-sm text-white/65">Standings will appear when results are available.</p></div>:
    <div className="overflow-x-auto"><table className="sdk-stats-table"><caption className="sr-only">{title} — {year}</caption><thead><tr><th scope="col">Pos</th><th scope="col">{kind==='team'?'Team name':'Driver'}</th>{kind==='driver'&&<th scope="col" className="text-right">Wins</th>}<th scope="col" className="text-right">{metric==='wins'?'Wins':'Points'}</th></tr></thead>
    <tbody>{ranked.map(({row,pos})=><tr key={row.name}><td><span className={'sdk-stats-rank sdk-rank-'+pos}>{pos}</span></td><th scope="row" className="font-semibold">{row.name}</th>{kind==='driver'&&<td className="text-right tabular-nums">{row.wins??0}</td>}<td className="sdk-stats-number text-right">{metric==='wins'?row.wins:row.points}</td></tr>)}</tbody></table></div>}
  </section>;
}
export function PublicStats({seasons}:{seasons:PublicSeason[]}) {
  const [year,setYear]=useState(seasons[0]?.year??2026);
  const season=seasons.find(s=>s.year===year);
  const drivers=(season?.drivers??[]).map(d=>({name:d.driver,points:d.points,wins:d.wins}));
  const teams=(season?.teams??[]).map(t=>({name:t.team,points:t.points}));
  const wins=drivers.filter(d=>d.wins>0);
  return <div className="mx-auto max-w-[1500px] px-6 py-8 lg:px-12">
    <div className="sdk-stats-toolbar">
      <div className="flex items-center gap-3"><CalendarDays className="h-7 w-7 text-saltire-light" aria-hidden="true"/><div><h2 className="font-display text-xl font-black uppercase italic">Season overview</h2><p className="text-sm text-white/65">Select a season to view its standings.</p></div></div>
      <div className="relative flex items-center gap-3"><label htmlFor="sdk-season" className="text-sm font-bold">Season</label><select id="sdk-season" value={year} onChange={e=>setYear(Number(e.target.value))} className="sdk-stats-select">{seasons.map(s=><option key={s.year} value={s.year}>{s.year}{s.demo?' — Demo':''}</option>)}</select><ChevronDown className="pointer-events-none absolute right-3 h-4 w-4" aria-hidden="true"/></div>
    </div>
    {season?.demo&&<p className="sdk-stats-demo mt-4" role="status">Demonstration data — fictional, not real SDK records.</p>}
    <div className="sdk-stats-grid mt-6">
      <Leaderboard title="Championship Point League" kind="driver" rows={drivers} metric="points" year={year}/>
      <Leaderboard title="Team Tag League" kind="team" rows={teams} metric="points" year={year}/>
    </div>
    <div className="mt-6"><Leaderboard title="Race Wins" kind="wins" rows={wins} metric="wins" year={year}/></div>
    <p className="mt-6 text-sm text-white/60">Standings are displayed by season. Equal totals share a position in this preview; official tie-break rules will be applied by the competition system.</p>
  </div>;
}
