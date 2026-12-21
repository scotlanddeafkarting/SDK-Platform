import { HeroTitle } from '@/components/HeroTitle';
import { SaltireHero } from '@/components/SaltireHero';
import { PublicEvents } from '@/components/PublicEvents';
import { publicEvents } from '@/lib/public-events';
import type { PublicEvent } from '@/lib/public-events-shared';

export const metadata = { title: 'Events' };
export const dynamic = 'force-dynamic';

export default async function EventsPage() {
  let events: PublicEvent[] = [];
  try {
    events = await publicEvents();
  } catch (err) {
    console.error('[events] database unavailable, showing the empty state:', err);
  }
  return <div className="sdk-events-page bg-[#040a18] text-white">
    <section className="sdk-stats-hero sdk-events-hero relative isolate overflow-hidden border-b border-saltire/60">
      <SaltireHero />
      <span className="sdk-stats-shade absolute inset-0" aria-hidden="true"/>
      <span className="sdk-tartan-corner" aria-hidden="true"/>
      <div className="sdk-stats-hero-copy relative z-[2] mx-auto max-w-[1500px] px-6 py-6 lg:px-12">
        <p className="font-display text-xl font-black uppercase italic text-sky-400">Events</p>
        <HeroTitle className="font-display font-black uppercase italic"><span className="text-sky-400">SDK</span> Events</HeroTitle>
        <p className="mt-2 text-white/85">Race days, practice sessions, socials and meetings for Scotland Deaf Karting.</p>
      </div>
    </section>
    <PublicEvents events={events}/>
  </div>;
}
