'use client';
import { useRef, useState } from 'react';
import Link from 'next/link';
import { Newspaper, Megaphone, CalendarDays, Trophy, PlayCircle, Search, Bell, Users, ArrowRight, ChevronRight, X, Flag } from 'lucide-react';
import { StatsChequer } from './StatsChequer';
import { FacebookIcon, InstagramIcon, YouTubeIcon, DiscordIcon } from './icons';

type Category='Announcements'|'Event Updates'|'Results'|'Media / Videos';
type Article={id:string;date:string;title:string;body:string;tag:string;image?:string;category?:Category;featured?:boolean};
const filters=[{label:'All News',icon:Newspaper},{label:'Announcements',icon:Megaphone},{label:'Event Updates',icon:CalendarDays},{label:'Results',icon:Trophy},{label:'Media / Videos',icon:PlayCircle}] as const;
function category(a:Article):Category {
 if(a.category)return a.category;
 if(/result|race report/i.test(a.tag))return 'Results';
 if(/media|video/i.test(a.tag))return 'Media / Videos';
 if(/event|calendar/i.test(a.tag))return 'Event Updates';
 return 'Announcements';
}
function date(iso:string,options:Intl.DateTimeFormatOptions={day:'numeric',month:'long',year:'numeric'}){return new Date(iso+'T12:00:00Z').toLocaleDateString('en-GB',{...options,timeZone:'UTC'});}
function Art({article}:{article:Article}){
 const Icon=category(article)==='Event Updates'?Flag:category(article)==='Results'?Trophy:category(article)==='Media / Videos'?PlayCircle:Megaphone;
 return <div className="sdk-news-art" aria-hidden="true">{article.image?<img src={article.image} alt=""/>:<><StatsChequer className="sdk-news-art-chequer"/><Icon className="sdk-news-art-icon"/></>}</div>;
}
export function PublicNews({articles,demo=false}:{articles:Article[];demo?:boolean}){
 const [filter,setFilter]=useState<string>('All News');
 const [query,setQuery]=useState('');
 const [selected,setSelected]=useState<Article|null>(null);
 const dialog=useRef<HTMLDialogElement>(null);
 const sorted=[...articles].sort((a,b)=>b.date.localeCompare(a.date));
 const visible=sorted.filter(a=>(filter==='All News'||category(a)===filter)&&[a.title,a.body,a.tag].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
 const lead=filter==='All News'&&!query.trim()?(visible.find(a=>a.featured)??visible[0]):undefined;
 const rest=visible.filter(a=>a.id!==lead?.id);
 const open=(a:Article)=>{setSelected(a);dialog.current?.showModal();};
 const close=()=>dialog.current?.close();
 return <>
  <div className="sdk-stats-nav"><div className="sdk-stats-toolbar mx-auto max-w-[1500px]"><nav className="sdk-stats-tabs sdk-news-tabs" aria-label="News categories">{filters.map(({label,icon:Icon})=><button key={label} type="button" className={filter===label?'active':''} aria-pressed={filter===label} onClick={()=>setFilter(label)}><Icon className="h-5 w-5" aria-hidden="true"/>{label}</button>)}</nav><label className="sdk-news-search"><Search className="h-5 w-5" aria-hidden="true"/><span className="sr-only">Search news</span><input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search news..."/></label></div></div>
  <div className="mx-auto max-w-[1500px] px-4 py-5 lg:px-8">
   {demo&&<p className="sdk-stats-demo mb-4" role="status">Demonstration data — fictional, not real SDK records.</p>}
   <div className="sdk-news-layout"><div className="sdk-news-main">
    {lead&&<article className="sdk-news-feature sdk-events-panel"><Art article={lead}/><div className="sdk-news-feature-copy"><span className="sdk-news-feature-label">Featured</span><h2 className="font-display">{lead.title}</h2><time dateTime={lead.date}><CalendarDays/>{date(lead.date)}</time><p>{lead.body}</p><button className="sdk-stats-view-button" type="button" onClick={()=>open(lead)}>Read Full Story <ArrowRight className="h-4 w-4"/></button></div></article>}
    <div className="sdk-news-grid">{rest.map(a=><article className="sdk-news-card sdk-events-panel" key={a.id}><Art article={a}/><div className="sdk-news-card-copy"><span className="sdk-news-tag">{a.tag}</span><h2>{a.title}</h2><time dateTime={a.date}><CalendarDays/>{date(a.date)}</time><p>{a.body}</p><button className="sdk-stats-view-button" type="button" onClick={()=>open(a)}>Read More <ArrowRight className="h-4 w-4"/></button></div></article>)}</div>
    {!visible.length&&<div className="sdk-events-panel p-8 text-center"><Newspaper className="mx-auto mb-3 h-10 w-10 text-sky-400"/><h2 className="font-bold">No matching news</h2><p className="mt-2 text-white/70">Try another category or search term.</p><button type="button" className="sdk-stats-view-button mx-auto" onClick={()=>{setQuery('');setFilter('All News');}}>Show all news</button></div>}
   </div><aside className="sdk-events-sidebar"><section className="sdk-events-panel"><header className="sdk-events-panel-header"><Bell/><h2>Latest Updates</h2><StatsChequer className="sdk-stats-panel-chequer"/></header><div className="sdk-news-latest">{sorted.slice(0,5).map(a=><button type="button" key={a.id} onClick={()=>open(a)}><span className="sdk-news-date"><strong>{date(a.date,{day:'numeric'})}</strong>{date(a.date,{month:'short'})}</span><span><strong>{a.title}</strong><small>{a.tag}</small></span><ChevronRight className="h-4 w-4"/></button>)}{!sorted.length&&<p className="sdk-events-empty">No news published yet.</p>}</div></section>
   <section className="sdk-events-panel"><header className="sdk-events-panel-header"><Users/><h2>Follow SDK</h2><StatsChequer className="sdk-stats-panel-chequer"/></header><div className="p-5"><p className="text-sm text-white/85">Stay up to date with club news, events and media.</p><div className="sdk-news-social-icons" aria-hidden="true"><YouTubeIcon/><FacebookIcon/><InstagramIcon/><DiscordIcon/></div><p className="mt-3 text-xs text-white/60">Official channel links to be confirmed.</p><Link href="/contact" className="sdk-event-text-button">Contact SDK <ArrowRight className="h-4 w-4"/></Link></div></section></aside></div>
  </div>
  <dialog ref={dialog} className="sdk-event-dialog sdk-news-dialog" aria-labelledby="news-dialog-title" onClose={()=>setSelected(null)} onClick={e=>{if(e.target===e.currentTarget)close();}}>{selected&&<><header className="sdk-events-panel-header"><Newspaper/><h2 id="news-dialog-title">SDK News</h2><button type="button" className="ml-auto" aria-label="Close article" onClick={close}><X/></button></header><Art article={selected}/><div className="p-6"><span className="sdk-news-tag">{selected.tag}</span><h3 className="mt-2 text-2xl font-black">{selected.title}</h3><time dateTime={selected.date} className="mt-2 block text-sm text-white/70">{date(selected.date)}</time><p className="mt-5 whitespace-pre-line leading-relaxed">{selected.body}</p>{demo&&<p className="sdk-stats-demo mt-5">Demonstration article — not an official announcement.</p>}<button type="button" className="sdk-stats-view-button !mx-0 !px-5" onClick={close}>Close</button></div></>}</dialog>
 </>;
}
