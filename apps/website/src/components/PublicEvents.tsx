'use client';
import { useRef,useState } from 'react';
import Link from 'next/link';
import { CalendarDays, Clock, MapPin, Flag, Trophy, Users, AlertTriangle, Ban, History, LayoutGrid, ArrowRight, ChevronRight, Info, X, MessageSquare, Gauge } from 'lucide-react';
import { StatsChequer } from './StatsChequer';
import { CircuitIcon } from './icons';

type Status='upcoming'|'postponed'|'cancelled'|'past';
type EventItem={id:string;title:string;date:string;time:string;venue:string;type:string;status:Status;note?:string;newDate?:string;image?:string};
type Filter='all'|Status;
const filters=[{id:'all',label:'All Events',icon:LayoutGrid},{id:'upcoming',label:'Upcoming',icon:Clock},{id:'postponed',label:'Postponed',icon:AlertTriangle},{id:'cancelled',label:'Cancelled',icon:Ban},{id:'past',label:'Past Events',icon:History}] as const;
const statusText:Record<Status,string>={upcoming:'Upcoming',postponed:'Postponed',cancelled:'Cancelled',past:'Past event'};
function format(date:string,options:Intl.DateTimeFormatOptions){return new Date(date+'T12:00:00Z').toLocaleDateString('en-GB',{...options,timeZone:'UTC'});}
const fullDate=(date:string)=>format(date,{day:'numeric',month:'long',year:'numeric'});
function DateBox({date}:{date:string}){return <div className="sdk-event-datebox"><span>{format(date,{weekday:'short'})}</span><strong>{format(date,{day:'numeric'})}</strong><span>{format(date,{month:'short'})}</span><small>{date.slice(0,4)}</small></div>;}
function EventArt({event}:{event:EventItem}){
 const Icon=event.type==='Championship'?Trophy:event.type==='Social'?Users:event.type==='Meeting'?MessageSquare:event.type==='Practice'?Gauge:Flag;
 return <div className={'sdk-event-art sdk-event-art-'+event.type.toLowerCase()} aria-hidden="true">
 {event.image?<img src={event.image} alt=""/>:<><StatsChequer className="sdk-event-art-chequer"/><Icon className="sdk-event-art-icon"/></>}
 <DateBox date={event.date}/>
 </div>;
}
function EventTile({event,next,onOpen}:{event:EventItem;next:boolean;onOpen:()=>void}){
 return <article className="sdk-event-tile">
 <div className="sdk-event-tile-top"><EventArt event={event}/><div className="sdk-event-tile-copy">
 <div className="sdk-event-tags"><span>{event.type}</span>{next?<strong className="sdk-event-next">Next event</strong>:<strong className={'sdk-event-status '+event.status}>{statusText[event.status]}</strong>}</div>
 <h3>{event.title}</h3>
 <div className="sdk-event-meta"><span><CalendarDays/>{fullDate(event.date)}</span><span><MapPin/>{event.venue}</span><span><Clock/>{event.time}</span></div>
 {event.venue.includes('Larkhall')&&<CircuitIcon className="sdk-event-circuit"/>}
 </div></div>
 <button type="button" className="sdk-stats-view-button sdk-event-details" onClick={onOpen}>Event Details <ArrowRight className="h-4 w-4"/></button>
 </article>;
}
export function PublicEvents({events,demo=false}:{events:EventItem[];demo?:boolean}){
 const [filter,setFilter]=useState<Filter>('all');
 const [year,setYear]=useState('all');
 const [selected,setSelected]=useState<EventItem|null>(null);
 const dialog=useRef<HTMLDialogElement>(null);
 const years=[...new Set(events.flatMap(e=>[e.date.slice(0,4),...(e.newDate?[e.newDate.slice(0,4)]:[])]))].sort();
 const scoped=events.filter(e=>year==='all'||e.date.startsWith(year)||e.newDate?.startsWith(year)).sort((a,b)=>a.date.localeCompare(b.date));
 const upcoming=scoped.filter(e=>e.status==='upcoming');
 const next=events.filter(e=>e.status==='upcoming').sort((a,b)=>a.date.localeCompare(b.date))[0];
 const show=(status:Status)=>filter==='all'||filter===status;
 const open=(event:EventItem)=>{setSelected(event);dialog.current?.showModal();};
 const close=()=>dialog.current?.close();
 const calendar=scoped.filter(e=>e.status==='upcoming'||(e.status==='postponed'&&e.newDate)).sort((a,b)=>(a.newDate??a.date).localeCompare(b.newDate??b.date));
 return <>
 <div className="sdk-stats-nav"><div className="sdk-stats-toolbar mx-auto max-w-[1500px]"><nav className="sdk-stats-tabs sdk-events-tabs" aria-label="Event filters">{filters.map(({id,label,icon:Icon})=><button type="button" key={id} className={filter===id?'active':''} aria-pressed={filter===id} onClick={()=>setFilter(id)}><Icon className="h-5 w-5"/>{label}</button>)}</nav><div className="flex items-center gap-3"><label htmlFor="events-season" className="font-bold">Season:</label><select id="events-season" className="sdk-stats-select" value={year} onChange={e=>setYear(e.target.value)}><option value="all">{years.join(' / ')||'All years'}</option>{years.map(y=><option key={y}>{y}</option>)}</select></div></div></div>
 <div className="mx-auto max-w-[1500px] px-4 py-5 lg:px-8">
 {demo&&<p role="status" className="sdk-stats-demo mb-4">Demonstration data — fictional, not real SDK records.</p>}
 <div className="sdk-events-layout"><div className="sdk-events-main">
 {show('upcoming')&&<section className="sdk-events-panel"><header className="sdk-events-panel-header"><CalendarDays/><h2>Upcoming Events ({upcoming.length})</h2><StatsChequer className="sdk-stats-panel-chequer"/></header><div className="sdk-events-grid">{upcoming.map(e=><EventTile key={e.id} event={e} next={e.id===next?.id} onOpen={()=>open(e)}/>)}{!upcoming.length&&<p className="sdk-events-empty">No upcoming events published.</p>}</div></section>}
 <div className="sdk-events-status-grid">{(['postponed','cancelled'] as const).filter(show).map(status=>{const list=scoped.filter(e=>e.status===status);const Icon=status==='postponed'?AlertTriangle:Ban;return <section key={status} className={'sdk-events-panel sdk-events-'+status}><header className="sdk-events-panel-header"><Icon/><h2>{statusText[status]} ({list.length})</h2></header><div className="sdk-event-status-list">{list.map(e=><article key={e.id} className="sdk-event-status-row"><DateBox date={e.date}/><div><span className={'sdk-event-status '+status}>{statusText[status]}</span><h3>{e.title}</h3><p>{e.venue} · {e.time}</p>{e.newDate&&<p className="sdk-event-reschedule">New date: {fullDate(e.newDate)}</p>}{e.note&&<p>{e.note}</p>}<button type="button" onClick={()=>open(e)} className="sdk-event-text-button">Event details <ChevronRight className="h-4 w-4"/></button></div></article>)}{!list.length&&<p className="sdk-events-empty">No {status} events.</p>}</div></section>;})}</div>
 {show('past')&&(filter==='past'||scoped.some(e=>e.status==='past'))&&<section className="sdk-events-panel"><header className="sdk-events-panel-header"><History/><h2>Past Events</h2></header><div className="sdk-events-grid">{scoped.filter(e=>e.status==='past').map(e=><EventTile key={e.id} event={e} next={false} onOpen={()=>open(e)}/>)}{!scoped.some(e=>e.status==='past')&&<p className="sdk-events-empty">No past events published.</p>}</div></section>}
 </div><aside className="sdk-events-sidebar">
 <section className="sdk-events-panel"><header className="sdk-events-panel-header"><CalendarDays/><h2>Season Calendar</h2></header><div className="sdk-event-calendar">{calendar.map(e=><button type="button" key={e.id} onClick={()=>open(e)}><span>{format(e.newDate??e.date,{day:'numeric',month:'short',year:'numeric'})}</span><strong>{e.title}</strong><ChevronRight className="h-4 w-4 shrink-0"/></button>)}{!calendar.length&&<p className="sdk-events-empty">No scheduled dates.</p>}</div></section>
 <section className="sdk-events-panel"><header className="sdk-events-panel-header"><Info/><h2>Event Information</h2></header><div className="sdk-events-info"><p><Flag/>Rental karting and club events</p><p><MessageSquare/>Written and visual briefings</p><p><Users/>Check individual event details for eligibility</p><Link href="/contact" className="sdk-event-text-button">Contact SDK <ArrowRight className="h-4 w-4"/></Link></div></section>
 </aside></div></div>
 <dialog ref={dialog} className="sdk-event-dialog" aria-labelledby="event-dialog-title" onClick={e=>{if(e.target===e.currentTarget)close();}} onClose={()=>setSelected(null)}>
 {selected&&<div><header className="sdk-events-panel-header"><CalendarDays/><h2 id="event-dialog-title">Event details</h2><button type="button" className="ml-auto" aria-label="Close event details" onClick={close}><X/></button></header><div className="p-6"><div className="sdk-event-tags"><span>{selected.type}</span><strong className={'sdk-event-status '+selected.status}>{statusText[selected.status]}</strong></div><h3 className="mt-3 text-2xl font-black">{selected.title}</h3><div className="sdk-event-meta mt-4"><span><CalendarDays/>{fullDate(selected.date)}</span><span><MapPin/>{selected.venue}</span><span><Clock/>{selected.time}</span></div>{selected.newDate&&<p className="sdk-event-reschedule mt-4">New date: {fullDate(selected.newDate)}</p>}{selected.note&&<p className="mt-3">{selected.note}</p>}{demo&&<p className="sdk-stats-demo mt-4">Demonstration event. Registration is not open.</p>}<div className="mt-5 flex flex-wrap gap-3"><button className="sdk-stats-view-button !m-0 !px-5" type="button" onClick={close}>Close</button>{!demo&&selected.status==='upcoming'&&<Link href="/contact" className="sdk-stats-view-button !m-0 !px-5">Enquire about event</Link>}</div></div></div>}
 </dialog></>;
}
