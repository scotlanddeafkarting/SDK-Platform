'use client';
import { useState } from 'react';
import { StatsChequer } from './StatsChequer';
import { CalendarDays, Trophy, Users, Flag, ChevronDown, ArrowRight, LayoutGrid } from 'lucide-react';
type Driver={driver:string;points:number;wins:number};
type Team={team:string;points:number};
type OpenChampionship={title:string;date:string;venue:string;winners:{race:string;driver:string}[];races?:{race:string;rows:{position:number;driver:string}[]}[]};
export type PublicSeason={year:number;demo:boolean;drivers:Driver[];teams:Team[];openChampionship?:OpenChampionship};
type Row={name:string;points:number;wins?:number};
type View='overview'|'driver'|'team'|'wins';
const tabs=[{id:'overview',label:'Overview',icon:LayoutGrid},{id:'driver',label:'Point League',icon:Trophy},{id:'team',label:'Team Tag League',icon:Users},{id:'wins',label:'Race Wins',icon:Flag}] as const;
function Leaderboard({title,kind,rows,year,overview,onOpen}:{title:string;kind:'driver'|'team'|'wins';rows:Row[];year:number;overview:boolean;onOpen:()=>void}){
 const Icon=kind==='team'?Users:kind==='wins'?Flag:Trophy;
 const score=(r:Row)=>kind==='wins'?(r.wins??0):r.points;
 const sorted=[...rows].sort((a,b)=>score(b)-score(a));
 const ranked=sorted.map(row=>({row,pos:sorted.findIndex(r=>score(r)===score(row))+1}));
 const shown=overview?ranked.slice(0,5):ranked;
 return <section className="sdk-stats-panel" aria-label={title}>
 <header className="sdk-stats-panel-header"><StatsChequer className="sdk-stats-panel-chequer"/><Icon className="h-8 w-8 shrink-0 text-sky-400" aria-hidden="true"/><div className="relative z-[1]"><h2 className="font-display font-black uppercase italic">{title}</h2><p className="text-xs text-white/75">Season standings — {year}</p></div></header>
 {shown.length===0?<div className="sdk-stats-empty"><Icon className="mx-auto mb-3 h-9 w-9 text-saltire-light" aria-hidden="true"/><h3 className="font-bold">No results published yet</h3><p className="mt-2 text-sm text-white/65">Standings will appear when results are available.</p></div>:
 <div className="sdk-stats-table-wrap overflow-x-auto"><table className="sdk-stats-table"><caption className="sr-only">{title} — {year}</caption><thead><tr><th scope="col">#</th><th scope="col">{kind==='team'?'Team name':'Driver'}</th>{kind!=='wins'&&<th scope="col" className="text-right">Points</th>}{kind!=='team'&&<th scope="col" className="text-right">Wins</th>}</tr></thead><tbody>{shown.map(({row,pos})=><tr key={row.name}><td><span className={'sdk-stats-rank sdk-rank-'+pos}>{pos}</span></td><th scope="row" className="font-semibold">{row.name}</th>{kind!=='wins'&&<td className="sdk-stats-number text-right">{row.points}</td>}{kind!=='team'&&<td className="sdk-stats-number text-right">{row.wins??0}</td>}</tr>)}</tbody></table></div>}
 {overview&&<button type="button" className="sdk-stats-view-button" onClick={onOpen}>View Full {kind==='driver'?'Point League':kind==='team'?'Team Tag League':'Race Wins'} <ArrowRight className="h-5 w-5" aria-hidden="true"/></button>}
 </section>;
}
export function PublicStats({seasons}:{seasons:PublicSeason[]}){
 const [year,setYear]=useState(seasons[0]?.year??2026);
 const [view,setView]=useState<View>('overview');
 const season=seasons.find(s=>s.year===year);
 const drivers=(season?.drivers??[]).map(d=>({name:d.driver,points:d.points,wins:d.wins}));
 const teams=(season?.teams??[]).map(t=>({name:t.team,points:t.points}));
 const championship=season?.openChampionship;
 const wins=drivers.filter(d=>d.wins>0);
 const openWins=championship?.winners??[];
 const summary=[{icon:Users,label:'League drivers',value:drivers.length},{icon:Flag,label:'Team Tags',value:teams.length},{icon:Trophy,label:'Race wins',value:drivers.reduce((n,d)=>n+d.wins,0)},{icon:CalendarDays,label:'Selected season',value:year}];
 return <>
 <div className="sdk-stats-nav"><div className="sdk-stats-toolbar mx-auto max-w-[1500px]"><nav aria-label="Statistics views" className="sdk-stats-tabs">{tabs.map(({id,label,icon:Icon})=><button type="button" key={id} aria-pressed={view===id} onClick={()=>setView(id)} className={view===id?'active':''}><Icon className="h-5 w-5" aria-hidden="true"/>{label}</button>)}</nav><div className="relative flex items-center gap-3"><label htmlFor="sdk-season" className="text-sm font-bold">Season:</label><select id="sdk-season" value={year} onChange={e=>setYear(Number(e.target.value))} className="sdk-stats-select">{seasons.map(s=><option key={s.year} value={s.year}>{s.year}{s.demo?' — Demo':''}</option>)}</select><ChevronDown className="pointer-events-none absolute right-3 h-4 w-4" aria-hidden="true"/></div></div></div>
 <div className="mx-auto max-w-[1500px] px-4 py-5 lg:px-8">
 {season?.demo&&<p className="sdk-stats-demo mb-4" role="status">Demonstration data — fictional, not real SDK records.</p>}
 {view==='overview'&&<div className="sdk-stats-kpis">{summary.map(({icon:Icon,label,value})=><div key={label}><Icon className="h-8 w-8 text-sky-400" aria-hidden="true"/><div><strong>{value}</strong><span>{label}</span></div></div>)}</div>}
 <div className={'sdk-stats-grid mt-4 '+(view!=='overview'?'sdk-stats-single':'')}>
 {(view==='overview'||view==='driver')&&<Leaderboard title="Championship Point League" kind="driver" rows={drivers} year={year} overview={view==='overview'} onOpen={()=>setView('driver')}/>}
 {(view==='overview'||view==='team')&&<Leaderboard title="Team Tag League" kind="team" rows={teams} year={year} overview={view==='overview'} onOpen={()=>setView('team')}/>}
 {(view==='overview'||view==='wins')&&<Leaderboard title="Race Wins Leaderboard" kind="wins" rows={wins} year={year} overview={view==='overview'} onOpen={()=>setView('wins')}/>}
 </div>
 {(view==='overview'||view==='wins')&&championship&&<section className="sdk-stats-panel mt-5" aria-label={championship.title}>
 <header className="sdk-stats-panel-header"><StatsChequer className="sdk-stats-panel-chequer"/><Trophy className="h-8 w-8 shrink-0 text-sky-400" aria-hidden="true"/><div className="relative z-[1]"><h2 className="font-display font-black uppercase italic">{championship.title}</h2><p className="text-xs text-white/75">{championship.date} · {championship.venue}</p></div></header>
 <div className="sdk-open-format"><div><CalendarDays className="h-6 w-6 text-sky-400" aria-hidden="true"/><span><strong>10 minutes</strong><small>Qualifying</small></span></div><div><Flag className="h-6 w-6 text-sky-400" aria-hidden="true"/><span><strong>Starting grid</strong><small>Fastest qualifier takes pole position</small></span></div><div><Trophy className="h-6 w-6 text-sky-400" aria-hidden="true"/><span><strong>20 minutes</strong><small>Race</small></span></div></div>
 <div className="sdk-open-winners">{openWins.map(w=><article key={w.race}><span className="sdk-stats-rank sdk-rank-1"><Trophy className="h-4 w-4" aria-hidden="true"/></span><div><p className="text-xs font-bold uppercase text-sky-400">{w.race}</p><h3 className="font-bold">{w.driver}</h3><p className="text-xs text-white/70">Race winner</p></div></article>)}</div>
 <div className="sdk-open-results-grid">{championship.races?.map(r=><section key={r.race} className="sdk-stats-panel"><header className="sdk-stats-panel-header"><Flag className="h-6 w-6 text-sky-400" aria-hidden="true"/><h3 className="font-display font-black uppercase italic">{r.race} — Race Results</h3></header><div className="overflow-x-auto"><table className="sdk-stats-table"><caption className="sr-only">{r.race} finishing positions</caption><thead><tr><th scope="col">Position</th><th scope="col">Driver</th></tr></thead><tbody>{r.rows.map(row=><tr key={row.position}><td><span className={'sdk-stats-rank sdk-rank-'+row.position}>{row.position}</span></td><th scope="row" className="font-semibold">{row.driver}</th></tr>)}</tbody></table></div></section>)}</div>
 <p className="px-4 pb-4 text-xs text-white/65">Published finishing positions only; some results are withheld. Standalone championship results, separate from season league points and Team Tag standings.</p>
 </section>}
 <p className="mt-5 text-center text-xs text-white/60">Official league standings will be published when results are available.</p>
 </div></>;
}
