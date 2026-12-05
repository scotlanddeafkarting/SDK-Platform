import Link from 'next/link';
import { ArrowRight, Eye, Flag, HandHeart, ShieldCheck, Target, Users } from 'lucide-react';
import { PublicPageHero } from '@/components/PublicPageHero';
import { TimelineSlider, type TimelineItem } from '@/components/TimelineSlider';
import { DiscordIcon, CircuitIcon } from '@/components/icons';

export const metadata = { title: 'About SDK' };

const VALUES = [
  { icon: <Flag className="h-11 w-11" aria-hidden="true" />, title: 'Competitive Karting', text: 'Practice, competitions and championship racing in a supportive environment.' },
  { icon: <Eye className="h-11 w-11" aria-hidden="true" />, title: 'Visual First', text: 'BSL, written briefings and visual racing signals.' },
  { icon: <HandHeart className="h-11 w-11" aria-hidden="true" />, title: 'Inclusive Community', text: 'Bringing Deaf and hard-of-hearing people, families and friends together.' },
  { icon: <ShieldCheck className="h-11 w-11" aria-hidden="true" />, title: 'Safety & Safeguarding', text: 'Supporting all members, with additional care for junior drivers aged 14–17.' },
];


/*
 * TIMELINE — SDK history, as told by the SDK Board.
 * line: 'pulse' = heartbeat line to the next dot, 'flat' = flatline (no club), 'none' = last dot.
 */
const SDKC_LOGO = { src: '/history/sdkc-logo-1995.png', alt: 'Scottish Deaf Karting Club (SDKC) logo, 1995', width: 713, height: 717, light: true };
const RACELAND = { src: '/history/edinburgh-raceland-layout.png', alt: 'Edinburgh Raceland track layout', width: 1111, height: 530 };

const TIMELINE: TimelineItem[] = [
  { when: '1995', title: 'Scottish Deaf Karting Club (SDKC) is founded', text: "Scotland's first Deaf karting club is formed, with Keith Hyland as SDKC Chairperson.", status: 'done', line: 'pulse', image: SDKC_LOGO },
  { when: '1995 – 2011', title: 'Racing at Edinburgh Raceland', text: 'For sixteen years, SDKC brings Deaf drivers together on track at Edinburgh Raceland.', status: 'done', line: 'pulse', image: RACELAND },
  { when: '2011', title: 'SDKC comes to an end', text: 'The Scottish Deaf Karting Club closes. Deaf karting in Scotland goes quiet.', status: 'done', line: 'flat' },
  { when: '2011 – 2026', title: 'No Deaf karting club in Scotland', text: 'For fifteen years, Deaf drivers in Scotland have no club of their own.', status: 'gap', line: 'flat' },
  { when: '17 Sep 2026', title: 'Deaf Karting Scotland (DKS) — the heartbeat returns', text: 'A DKS WhatsApp community starts recruiting. Leigh Nicholl helps put Scotland back on the map: he contacts Paul Tipling, who contacts Ryan Sommerville to bring together people interested in joining. Ryan contacts Corran O\'Donnell, who joins and helps.', status: 'done', line: 'pulse' },
  { when: 'Sep 2026', title: 'DKS Temporary Committee', text: "Ryan and Corran ask Kev Cumming for help, and he is up for it. Samantha O'Donnell offers her help and is invited to the Deaf Karting Scotland (DKS) Temporary Committee. Leigh Nicholl supports the team with his karting knowledge and skills to run the club.", status: 'done', line: 'pulse' },
  { when: 'Autumn 2026', title: 'Rebrand: DKS becomes Scotland Deaf Karting (SDK)', text: "The committee agrees a Deaf-led club where members have a voice, so members choose the new name and logo. Corran designs a range of logos, and Kev and Corran work out the brand name. Members vote to rebrand Deaf Karting Scotland (DKS) as \"Scotland Deaf Karting\" (SDK) and choose the logo. Corran then designs the secondary, avatar and social media logos, and sets up the new SDK WhatsApp community.", status: 'done', line: 'pulse' },
  { when: '21 Nov 2026', title: 'First SDK event and the Board of Trustees', text: "57 racers and lots of spectators at Larkhall International Circuit, Scotland. At the inaugural AGM at the Lanarkshire Deaf Hub, members are happy for three Temporary Committee members to become the SDK Board of Trustees, and Stewart Ferrie is appointed as a trustee. Days later, Erika Lever-Hogg introduces herself to members and, after a first and second nomination vote, becomes the 5th trustee. Samantha O'Donnell chooses to serve as Secretary (non-trustee).", status: 'done', line: 'pulse' },
  { when: 'Dec 2026', title: 'SDK Website & Member Portal', text: 'Online membership, Discord sign-in, member dashboards and staff administration.', status: 'progress', line: 'pulse' },
  { when: '2027', title: 'Getting SDK ready for 2027', text: 'The whole team is working hard on the first full SDK season.', status: 'planned', line: 'pulse' },
  { when: 'Future', title: 'UK and international events', text: 'Taking Deaf drivers from Scotland to UK and international motorsport events.', status: 'planned', line: 'none' },
];


export default function AboutPage() {
  return (
    <div className="bg-[#040a18] text-white">
      <div className="sdk-about-hero">
        <PublicPageHero animatedSaltire eyebrow="Scotland Deaf Karting · Est. 2026" title="Our history. Our community. Our future.">
          <p className="mt-5 text-xl font-bold">From 1995 to a new generation of Deaf karting.</p>
          <p className="mt-3 max-w-2xl leading-relaxed text-white/80">An independent Deaf-led organisation bringing Scotland's Deaf karting community together again through racing, accessible communication and friendship.</p>
          <a href="#sdk-history" className="mt-6 inline-flex rounded-md bg-saltire px-6 py-3 font-bold hover:bg-saltire-light">Discover our journey ↓</a>
        </PublicPageHero>
      </div>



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
      <section id="sdk-history" aria-labelledby="timeline-title" className="sdk-about-section mx-auto max-w-[1500px] px-6 py-10 lg:px-12">
        <p className="text-sm font-bold uppercase tracking-[0.2em] text-saltire-light">The SDK journey</p>
        <h2 id="timeline-title" className="font-display mt-1 text-3xl font-black uppercase">The Heartbeat of Deaf Karting</h2>
        <div className="mt-3 h-1 w-40 bg-gradient-to-r from-saltire-light to-transparent" aria-hidden="true" />

        <p className="mt-4 text-white/70">Explore our history, from the original SDKC to the next chapter of Scotland Deaf Karting. Select a date or use the timeline controls.</p>
        <TimelineSlider items={TIMELINE} />
      </section>

      <section aria-labelledby="sdk-values" className="sdk-about-section mx-auto max-w-[1500px] px-6 py-8 lg:px-12">
        <p className="sdk-about-eyebrow">Drive · Communicate · Belong</p>
        <h2 id="sdk-values" className="mt-2 text-3xl font-bold">What We Stand For</h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {VALUES.map(v => <article key={v.title} className="sdk-about-panel flex items-start gap-5 p-6"><span className="shrink-0 text-saltire-light">{v.icon}</span><div><h3 className="text-xl font-bold">{v.title}</h3><p className="mt-2 leading-relaxed text-white/75">{v.text}</p></div></article>)}
        </div>
      </section>
      <section className="sdk-about-section mx-auto max-w-[1500px] space-y-6 px-6 pb-10 lg:px-12">
        <article className="sdk-about-panel sdk-about-circuit grid items-center gap-6 p-7 md:grid-cols-[1.3fr_1fr]">
          <div><p className="sdk-about-eyebrow">Our home circuit</p><h2 className="mt-3 text-2xl font-bold">Larkhall Circuit International</h2><p className="mt-3 max-w-xl leading-relaxed text-white/80">Our home for karting in Scotland. Members can participate in rental karting without needing their own kart.</p><a href="https://larkhallcircuit.com" target="_blank" rel="noopener noreferrer" className="sdk-about-link mt-5 inline-flex">Visit circuit website ↗</a></div>
          <CircuitIcon className="mx-auto h-40 w-full max-w-[300px] text-saltire-light md:h-52" />
        </article>
        <article className="sdk-about-panel p-7"><p className="sdk-about-eyebrow">Looking forward</p><h2 className="mt-3 text-2xl font-bold">Building the Future of Deaf Motorsport</h2><p className="mt-3 leading-relaxed text-white/80">Our ambitions include the first full SDK season, championship development, the SDK Platform and opportunities to participate in UK and international events.</p><Link href="/team" className="sdk-about-link mt-5 inline-flex">Meet the SDK Team →</Link></article>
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
