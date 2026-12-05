import { Ban, CalendarClock, CalendarDays, Clock, MapPin } from 'lucide-react';
import { DemoBadge } from '@/components/DemoBadge';
import { PublicPageHero } from '@/components/PublicPageHero';
import { demoEventList, type EventStatus } from '@/lib/demo-data';

export const metadata = { title: 'Events' };

const SECTIONS: { status: EventStatus; title: string; icon: React.ReactNode; badge: string; empty: string }[] = [
  { status: 'upcoming', title: 'Upcoming Events', icon: <CalendarDays className="h-7 w-7 text-saltire-light" aria-hidden="true" />, badge: 'bg-emerald-500/15 text-emerald-300 ring-emerald-400/40', empty: 'No upcoming events yet.' },
  { status: 'postponed', title: 'Postponed', icon: <CalendarClock className="h-7 w-7 text-amber-300" aria-hidden="true" />, badge: 'bg-amber-400/15 text-amber-200 ring-amber-300/40', empty: 'No postponed events.' },
  { status: 'cancelled', title: 'Cancelled', icon: <Ban className="h-7 w-7 text-red-300" aria-hidden="true" />, badge: 'bg-red-500/15 text-red-200 ring-red-400/40', empty: 'No cancelled events.' },
];
const LABEL: Record<EventStatus, string> = { upcoming: 'Upcoming', postponed: 'Postponed', cancelled: 'Cancelled' };

function parts(iso: string) {
  const d = new Date(`${iso}T12:00:00Z`);
  return {
    day: d.toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' }).toUpperCase(),
    num: d.getUTCDate(),
    mon: d.toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' }).toUpperCase(),
    long: d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }),
  };
}

export default function EventsPage() {
  return (
    <div className="bg-[#040a18] text-white">
      <PublicPageHero eyebrow="Events" title="SDK Events" intro="Race days, practice sessions, socials and meetings. Every event has written and visual briefings.">
        <nav aria-label="Event sections" className="mt-6 flex flex-wrap gap-3">
          {SECTIONS.map((s) => {
            const n = demoEventList.filter((e) => e.status === s.status).length;
            return <a key={s.status} href={`#${s.status}`} className="rounded-md border border-white/30 bg-black/30 px-4 py-2 text-sm font-semibold hover:bg-white/10">{s.title} <span className="ml-1 rounded bg-saltire px-1.5 py-0.5 text-xs">{n}</span></a>;
          })}
        </nav>
      </PublicPageHero>

      <div className="mx-auto max-w-[1500px] space-y-10 px-6 py-10 lg:px-12">
        <DemoBadge />
        {SECTIONS.map((s) => {
          const list = demoEventList.filter((e) => e.status === s.status).sort((a, b) => a.date.localeCompare(b.date));
          return (
            <section key={s.status} id={s.status} aria-labelledby={`h-${s.status}`} className="scroll-mt-28 overflow-hidden rounded-xl border border-[#263c55] bg-[#0b182a]">
              <div className="flex items-center gap-3 border-b border-[#263c55] bg-[#101f33] px-6 py-4">
                {s.icon}<h2 id={`h-${s.status}`} className="text-2xl font-bold">{s.title}</h2>
              </div>
              {list.length === 0 ? <p className="px-6 py-5 text-white/70">{s.empty}</p> : (
                <ul className="divide-y divide-white/10 px-6">
                  {list.map((e) => {
                    const d = parts(e.date);
                    const struck = e.status !== 'upcoming';
                    return (
                      <li key={e.id} className="flex flex-wrap items-center gap-5 py-4">
                        <div className={`w-16 shrink-0 rounded-md py-1 text-center ring-1 ${struck ? 'bg-[#1a2333] ring-white/20 text-white/60' : 'bg-gradient-to-b from-[#123a8a] to-[#0a2460] ring-saltire-light/40'}`}>
                          <p className="text-xs font-bold">{d.day}</p><p className="font-display text-2xl font-black leading-none">{d.num}</p><p className="text-xs font-bold">{d.mon}</p>
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-bold uppercase tracking-wide text-saltire-light">{e.type}</span>
                            <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${s.badge}`}>{LABEL[e.status]}</span>
                          </div>
                          <h3 className={`mt-1 text-lg font-bold ${e.status === 'cancelled' ? 'line-through decoration-red-300/70' : ''}`}>{e.title}</h3>
                          <p className="mt-1 flex flex-wrap gap-x-6 gap-y-1 text-sm text-white/80">
                            <span className="flex items-center gap-1.5"><MapPin className="h-4 w-4 text-saltire-light" aria-hidden="true" />{e.venue}</span>
                            <span className="flex items-center gap-1.5"><Clock className="h-4 w-4" aria-hidden="true" />{e.time}</span>
                            {struck && <span>Original date: {d.long}</span>}
                          </p>
                          {(e.note || e.newDate) && (
                            <p className="mt-2 text-sm text-white/85">
                              {e.newDate && <strong className="text-amber-200">New date: {parts(e.newDate).long}. </strong>}
                              {e.note}
                            </p>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
