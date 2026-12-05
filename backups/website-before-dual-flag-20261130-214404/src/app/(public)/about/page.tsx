import Link from 'next/link';
import { ArrowRight, CheckCircle2, CircleDashed, Eye, Flag, HandHeart, Loader, ShieldCheck, Target, Users } from 'lucide-react';
import { PublicPageHero } from '@/components/PublicPageHero';
import { DiscordIcon } from '@/components/icons';

export const metadata = { title: 'About SDK' };

const VALUES = [
  { icon: <Flag className="h-11 w-11" aria-hidden="true" />, title: 'Karting', text: 'Rental karting, practice days, competitions and a championship.' },
  { icon: <Eye className="h-11 w-11" aria-hidden="true" />, title: 'Visual First', text: 'BSL and written briefings. Nothing relies on sound alone.' },
  { icon: <HandHeart className="h-11 w-11" aria-hidden="true" />, title: 'Community', text: 'Deaf and hard-of-hearing people, families and friends together.' },
  { icon: <ShieldCheck className="h-11 w-11" aria-hidden="true" />, title: 'Safe', text: 'Safeguarding for everyone, with extra care for juniors aged 14–17.' },
];


/*
 * TIMELINE — SDK history. Edit the wording here once the Board confirms details
 * (for example the name of the original club).
 */
type Status = 'done' | 'progress' | 'planned' | 'gap';
const TIMELINE: { when: string; title: string; text: string; status: Status }[] = [
  { when: '1995', title: "Scotland's original Deaf karting club", text: 'A Deaf karting club is formed in Scotland, giving Deaf drivers their own place to race.', status: 'done' },
  { when: '1995 – 2011', title: 'Sixteen years of Deaf karting', text: 'The club brings Deaf drivers in Scotland together on track for over a decade and a half.', status: 'done' },
  { when: '2011', title: 'The original club closes', text: 'The club comes to an end, leaving Scotland without a Deaf karting club.', status: 'done' },
  { when: '2011 – 2026', title: 'No Deaf karting club in Scotland', text: 'For fifteen years, Deaf drivers in Scotland have no club of their own.', status: 'gap' },
  { when: '2026', title: 'Scotland Deaf Karting (SDK) is founded', text: 'SDK brings Deaf karting back to Scotland: a new Deaf-led club with a Board of Trustees, a Discord community and SDK Guardian.', status: 'done' },
  { when: 'December 2026', title: 'SDK Website & Member Portal', text: 'Online membership, Discord sign-in, member dashboards and staff administration.', status: 'progress' },
  { when: '2027', title: 'First SDK championship season', text: 'Adult and junior membership opens online, with a season of race days at Larkhall Circuit.', status: 'planned' },
  { when: 'Future', title: 'UK and international events', text: 'Taking Deaf drivers from Scotland to UK and international motorsport events.', status: 'planned' },
];

const STATUS: Record<Status, { label: string; icon: React.ReactNode; dot: string; badge: string }> = {
  done: { label: 'Achieved', icon: <CheckCircle2 className="h-4 w-4" aria-hidden="true" />, dot: 'bg-saltire border-saltire-light', badge: 'bg-emerald-500/15 text-emerald-300 ring-emerald-400/40' },
  progress: { label: 'In progress', icon: <Loader className="h-4 w-4" aria-hidden="true" />, dot: 'bg-amber-400 border-amber-200', badge: 'bg-amber-400/15 text-amber-200 ring-amber-300/40' },
  gap: { label: 'No club', icon: <CircleDashed className="h-4 w-4" aria-hidden="true" />, dot: 'bg-[#1f2a3a] border-slate-500', badge: 'bg-slate-400/10 text-slate-300 ring-slate-400/40' },
  planned: { label: 'Planned', icon: <CircleDashed className="h-4 w-4" aria-hidden="true" />, dot: 'bg-[#0b182a] border-saltire-light', badge: 'bg-sky-400/10 text-sky-200 ring-sky-300/40' },
};

export default function AboutPage() {
  return (
    <div className="bg-[#040a18] text-white">
      <PublicPageHero
        eyebrow="About SDK"
        title="Deaf-led. Scottish. Racing."
        intro="Deaf karting in Scotland began in 1995. After fifteen years without a club, Scotland Deaf Karting brought it back in 2026 as an independent Deaf-led organisation."
      />

      {/* Values strip — same style as the home page feature strip */}
      <section aria-label="What SDK stands for" className="sdk-feature-strip border-b border-saltire/60 bg-[#06102a]">
        <ul className="mx-auto grid max-w-[1500px] gap-5 px-6 py-4 sm:grid-cols-2 lg:grid-cols-4 lg:px-12">
          {VALUES.map((v, i) => (
            <li key={v.title} className={`flex items-center gap-4 ${i > 0 ? 'lg:border-l lg:border-white/20 lg:pl-8' : ''}`}>
              <span className="shrink-0 text-saltire-light">{v.icon}</span>
              <div><h2 className="text-lg font-bold">{v.title}</h2><p className="text-sm text-white/80">{v.text}</p></div>
            </li>
          ))}
        </ul>
      </section>

      {/* Mission + who we are — same panel style as the home page */}
      <section className="sdk-home-panels mx-auto grid max-w-[1500px] gap-6 px-6 py-5 lg:grid-cols-2 lg:px-12">
        <div className="overflow-hidden rounded-xl border-2 border-saltire/70 bg-[#071331]">
          <div className="flex items-center border-b border-white/10 bg-[#0a1d4a] px-6 py-3">
            <h2 className="flex items-center gap-3 text-2xl font-bold"><Target className="h-7 w-7 text-saltire-light" aria-hidden="true" /> Our Mission</h2>
          </div>
          <div className="space-y-3 px-6 py-5 text-white/85">
            <p>To give Deaf and hard-of-hearing people in Scotland an accessible, welcoming way into karting and motorsport.</p>
            <p>Every event is run with visual communication first: written race briefings, visual signals and BSL, so no driver misses information.</p>
          </div>
        </div>
        <div className="overflow-hidden rounded-xl border-2 border-saltire/70 bg-[#071331]">
          <div className="flex items-center border-b border-white/10 bg-[#0a1d4a] px-6 py-3">
            <h2 className="flex items-center gap-3 text-2xl font-bold"><Users className="h-7 w-7 text-saltire-light" aria-hidden="true" /> Who We Are</h2>
          </div>
          <div className="space-y-3 px-6 py-5 text-white/85">
            <p>SDK is led by Deaf people, for Deaf people, and run by volunteers. A Board of Trustees governs the club, supported by officers.</p>
            <p>We race at rental karting venues such as Larkhall Circuit, so members do not need their own kart to take part.</p>
          </div>
        </div>
      </section>

      {/* Timeline */}
      <section aria-labelledby="timeline-title" className="mx-auto max-w-[1200px] px-6 py-12 lg:px-12">
        <p className="text-sm font-bold uppercase tracking-[0.2em] text-saltire-light">Our journey</p>
        <h2 id="timeline-title" className="font-display mt-1 text-3xl font-black uppercase">SDK Timeline</h2>
        <div className="mt-3 h-1 w-40 bg-gradient-to-r from-saltire-light to-transparent" aria-hidden="true" />

        <ol className="sdk-timeline mt-10 space-y-8">
          {TIMELINE.map((t, i) => {
            const s = STATUS[t.status];
            const right = i % 2 === 1;
            return (
              <li key={t.title} className="relative min-[900px]:grid min-[900px]:grid-cols-2 min-[900px]:gap-12">
                <span className={`absolute left-[14px] top-5 z-[1] h-[21px] w-[21px] rounded-full border-[3px] shadow-[0_0_12px_rgba(58,139,224,0.8)] min-[900px]:left-1/2 min-[900px]:-translate-x-1/2 ${s.dot}`} aria-hidden="true" />
                <article className={`ml-14 rounded-xl border border-[#263c55] bg-[#0b182a] p-5 shadow-[0_8px_24px_#0003] min-[900px]:ml-0 ${right ? 'min-[900px]:col-start-2' : 'min-[900px]:text-right'}`}>
                  <div className={`flex flex-wrap items-center gap-2 ${right ? '' : 'min-[900px]:justify-end'}`}>
                    <span className="font-display text-sm font-bold uppercase tracking-wide text-saltire-light">{t.when}</span>
                    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${s.badge}`}>{s.icon}{s.label}</span>
                  </div>
                  <h3 className="mt-2 text-xl font-bold">{t.title}</h3>
                  <p className="mt-1 text-white/80">{t.text}</p>
                </article>
              </li>
            );
          })}
        </ol>
      </section>

      {/* Call to action */}
      <section className="border-t border-saltire/60 bg-[#06102a]">
        <div className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-between gap-6 px-6 py-8 lg:px-12">
          <div>
            <h2 className="font-display text-2xl font-black uppercase">Be part of the next chapter</h2>
            <p className="mt-1 text-white/80">Join SDK and drive with the Deaf karting community in Scotland.</p>
          </div>
          <div className="flex flex-wrap gap-4">
            <Link href="/membership" className="inline-flex items-center gap-2 rounded-md bg-saltire px-6 py-3 font-bold hover:bg-saltire-light">
              Join SDK <ArrowRight className="h-5 w-5" aria-hidden="true" />
            </Link>
            <a href="/api/auth/discord" className="inline-flex items-center gap-2 rounded-md border-2 border-white/85 px-6 py-3 font-bold hover:bg-white/10">
              <DiscordIcon /> Sign in with Discord
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
