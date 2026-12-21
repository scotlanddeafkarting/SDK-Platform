import { HeroTitle } from '@/components/HeroTitle';
import Link from 'next/link';
import { ArrowRight, CalendarDays, Clock, MapPin, Megaphone, Trophy, UserPlus, Users } from 'lucide-react';

import { DiscordIcon, CircuitIcon, ThistleIcon } from '@/components/icons';
import { SaltireHero } from '@/components/SaltireHero';
import { publicNews, shownAt } from '@/lib/announcements';
import { connectDb } from '@/lib/db';
import { toUkLocal } from '@/lib/event-create';
import { nextPublicEvents } from '@/lib/public-events';
import type { PublicEvent } from '@/lib/public-events-shared';

export const dynamic = 'force-dynamic';

type HomeAnnouncement = { id: string; title: string; date: string; body: string; tag: string };

const FEATURES = [
  { icon: <Users className="h-11 w-11" aria-hidden="true" />, title: 'Inclusive Community', text: 'A welcoming, Deaf-led environment for all abilities.' },
  { icon: <Trophy className="h-11 w-11" aria-hidden="true" />, title: 'Competitive Racing', text: 'Practice, race and compete in a supportive club setting.' },
  { icon: <CircuitIcon className="h-11 w-11" />, title: 'Larkhall Circuit International', text: 'Our home for karting in Scotland.' },
  { icon: <ThistleIcon className="h-11 w-11" />, title: 'Scotland Deaf-Led Motorsport', text: 'Proudly representing Scotland in the Deaf and inclusive motorsport community.' },
];

function dateParts(iso: string) {
  const d = new Date(`${iso}T12:00:00Z`);
  return {
    day: d.toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' }).toUpperCase(),
    num: d.getUTCDate(),
    mon: d.toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' }).toUpperCase(),
  };
}

/** Only what staff chose to make public: events switched on for the website, and announcements ticked for the News page. */
async function homeLists(): Promise<{ events: PublicEvent[]; announcements: HomeAnnouncement[] }> {
  try {
    await connectDb();
    const [events, news] = await Promise.all([nextPublicEvents(4), publicNews()]);
    return {
      events,
      announcements: news.slice(0, 3).map((a) => ({
        id: String(a._id),
        title: a.title,
        date: toUkLocal(new Date(shownAt(a))).slice(0, 10),
        body: a.body.replaceAll('**', ''),
        tag: a.category,
      })),
    };
  } catch (err) {
    console.error('[home] database unavailable, showing the empty state:', err);
    return { events: [], announcements: [] };
  }
}

export default async function HomePage() {
  const { events, announcements } = await homeLists();
  return (
    <div className="bg-[#040a18] text-white">
      {/* ── Hero ── */}
      <section className="sdk-home-hero relative isolate overflow-hidden border-b border-saltire/60">
        <SaltireHero />
        <span className="sdk-tartan-corner" aria-hidden="true" />
        <div className="sdk-hero-content relative mx-auto max-w-[1500px] px-6 pb-10 pt-8 lg:px-12 lg:pb-9 lg:pt-8">
          <HeroTitle className="font-display text-4xl font-black uppercase italic leading-[0.95] tracking-tight drop-shadow-[0_4px_12px_rgba(0,0,0,0.6)] md:text-6xl">
            Scotland<br />Deaf Karting <span className="text-sky-400">(SDK)</span>
          </HeroTitle>

          <p className="font-display mt-4 text-3xl font-bold italic md:text-3xl">
            Drive <span className="text-saltire-light">•</span> Communicate <span className="text-saltire-light">•</span> Belong.
          </p>
          <p className="mt-4 max-w-xl text-base text-white/90">
            A Deaf-led karting club in Scotland, bringing Deaf and hard-of-hearing people together through karting, community activities, practice sessions, competitions and future motorsport opportunities.
          </p>
          <div className="mt-6 flex flex-wrap gap-4">
            <Link href="/membership" className="inline-flex -skew-x-12 items-center gap-3 rounded-md border border-saltire-light/70 bg-gradient-to-b from-saltire-light to-saltire px-8 py-3.5 text-xl font-bold shadow-[0_0_24px_rgba(0,101,189,0.8)] hover:brightness-110">
              <span className="inline-flex skew-x-12 items-center gap-3"><UserPlus className="h-6 w-6" aria-hidden="true" /> Join SDK</span>
            </Link>
            <a href="/api/auth/discord" className="inline-flex -skew-x-12 items-center gap-3 rounded-md border-2 border-white/85 bg-black/30 px-8 py-3.5 text-lg font-bold backdrop-blur hover:bg-white/10">
              <span className="inline-flex skew-x-12 items-center gap-3"><DiscordIcon className="h-6 w-6" /> Sign in with Discord</span>
            </a>
          </div>
        </div>
      </section>

      {/* ── Feature strip ── */}
      <section aria-label="About SDK in brief" className="sdk-feature-strip border-b border-saltire/60 bg-[#06102a]">
        <ul className="mx-auto grid max-w-[1500px] gap-5 px-6 py-4 sm:grid-cols-2 lg:grid-cols-4 lg:px-12">
          {FEATURES.map((f, i) => (
            <li key={f.title} className={`flex items-center gap-4 ${i > 0 ? 'lg:border-l lg:border-white/20 lg:pl-8' : ''}`}>
              <span className="shrink-0 text-saltire-light">{f.icon}</span>
              <div><h2 className="text-lg font-bold">{f.title}</h2><p className="text-sm text-white/80">{f.text}</p></div>
            </li>
          ))}
        </ul>
      </section>

      {/* ── Events + announcements ── */}
      <section className="sdk-home-panels mx-auto grid max-w-[1500px] gap-6 px-6 py-5 lg:grid-cols-2 lg:px-12">
        <div className="relative overflow-hidden rounded-xl border-2 border-saltire/70 bg-[#071331] shadow-[0_0_24px_rgba(0,101,189,0.25)]">
          <div className="flex items-center justify-between border-b border-white/10 bg-[#0a1d4a] px-6 py-3">
            <h2 className="flex items-center gap-3 text-2xl font-bold"><CalendarDays className="h-7 w-7 text-saltire-light" aria-hidden="true" /> Upcoming Events</h2>
            <Link href="/calendar" className="flex items-center gap-1 text-sm font-semibold hover:underline">View Race Calendar <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
          </div>
          <ul className="divide-y divide-white/10 px-6">
            {!events.length && <li className="py-5 text-sm text-white/70">No upcoming events published yet. Check back for updates.</li>}
            {events.map((e) => {
              const d = dateParts(e.date);
              return (
                <li key={e.id} className="flex items-center gap-5 py-3">
                  <div className="w-16 shrink-0 rounded-md bg-gradient-to-b from-[#123a8a] to-[#0a2460] py-1 text-center ring-1 ring-saltire-light/40">
                    <p className="text-xs font-bold">{d.day}</p><p className="font-display text-2xl font-black leading-none">{d.num}</p><p className="text-xs font-bold">{d.mon}</p>
                  </div>
                  <div>
                    <h3 className="text-lg font-bold">{e.title}</h3>
                    <p className="mt-1 flex flex-wrap gap-x-6 gap-y-1 text-sm text-white/85">
                      <span className="flex items-center gap-1.5"><MapPin className="h-4 w-4 text-saltire-light" aria-hidden="true" />{e.venue}</span>
                      <span className="flex items-center gap-1.5"><Clock className="h-4 w-4" aria-hidden="true" />{e.time}</span>
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>

        </div>

        <div className="overflow-hidden rounded-xl border-2 border-saltire/70 bg-[#071331] shadow-[0_0_24px_rgba(0,101,189,0.25)]">
          <div className="flex items-center justify-between border-b border-white/10 bg-[#0a1d4a] px-6 py-3">
            <h2 className="flex items-center gap-3 text-2xl font-bold"><Megaphone className="h-7 w-7 text-saltire-light" aria-hidden="true" /> Latest Announcements</h2>
            <Link href="/news" className="flex items-center gap-1 text-sm font-semibold hover:underline">View All News <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
          </div>
          <ul className="divide-y divide-white/10 px-6">
            {!announcements.length && <li className="py-5 text-sm text-white/70">No announcements published yet. Check back for updates.</li>}
            {announcements.map((a) => (
              <li key={a.id} className="py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="flex items-center gap-3 text-lg font-bold">
                    <span className="rounded bg-saltire px-2.5 py-0.5 text-xs font-black uppercase tracking-wide">{a.tag}</span>{a.title}
                  </h3>
                  <time dateTime={a.date} className="text-sm text-white/75">{new Date(`${a.date}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</time>
                </div>
                <p className="mt-1 line-clamp-2 text-sm text-white/85">{a.body}</p>
              </li>
            ))}
          </ul>

        </div>
      </section>
    </div>
  );
}
