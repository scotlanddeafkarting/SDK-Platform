import Link from 'next/link';
import { ArrowRight, CalendarDays, Clock, MapPin, Megaphone, Trophy, UserPlus, Users } from 'lucide-react';

import { DiscordIcon, CircuitIcon, ThistleIcon } from '@/components/icons';
import { SaltireHero } from '@/components/SaltireHero';
import type { demoAnnouncements, demoEvents } from '@/lib/demo-data';

function ChequerTiles() {
  // Glowing skewed chequer tiles (motorsport accent), decorative only
  const tiles: [number, number][] = [];
  for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) if ((r + c) % 2 === 0 && c - r > -1) tiles.push([c, r]);
  return (
    <svg viewBox="0 -10 445 220" className="sdk-home-chequer absolute hidden md:block" aria-hidden="true">
      <defs><filter id="glow"><feGaussianBlur stdDeviation="2.5" /><feMerge><feMergeNode /><feMergeNode in="SourceGraphic" /></feMerge></filter></defs>
      <g transform="translate(120 0) skewX(-35)" filter="url(#glow)">
        {tiles.map(([c, r]) => (
          <rect key={`${c}-${r}`} x={c * 62} y={r * 46} width="58" height="42" fill="rgba(40,110,255,0.10)" stroke="rgba(110,170,255,0.75)" strokeWidth="1.5" />
        ))}
      </g>
    </svg>
  );
}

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

export default function HomePage() {
  const events: typeof demoEvents = [];
  const announcements: typeof demoAnnouncements = [];
  return (
    <div className="bg-[#040a18] text-white">
      {/* ── Hero ── */}
      <section className="sdk-home-hero relative isolate overflow-hidden border-b border-saltire/60">
        <SaltireHero />
        <ChequerTiles />
        <span className="sdk-tartan-corner" aria-hidden="true" />
        <div className="sdk-hero-content relative mx-auto max-w-[1500px] px-6 pb-10 pt-8 lg:px-12 lg:pb-9 lg:pt-8">
          <h1 className="font-display text-4xl font-black uppercase italic leading-[0.95] tracking-tight drop-shadow-[0_4px_12px_rgba(0,0,0,0.6)] md:text-6xl">
            Scotland<br />Deaf Karting <span className="text-sky-400">(SDK)</span>
          </h1>
          <div className="mt-3 h-1 w-full max-w-xl bg-gradient-to-r from-saltire-light via-saltire to-transparent" aria-hidden="true" />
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
                <p className="mt-1 text-sm text-white/85">{a.body}</p>
              </li>
            ))}
          </ul>

        </div>
      </section>
    </div>
  );
}
