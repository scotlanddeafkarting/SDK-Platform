import { SaltireHero } from '@/components/SaltireHero';
import { StatsChequer } from '@/components/StatsChequer';
import { PublicEvents } from '@/components/PublicEvents';
import { demoEventList } from '@/lib/demo-data';

export const metadata = { title: 'Events' };

export default function EventsPage() {
  return <div className="sdk-events-page bg-[#040a18] text-white">
    <section className="sdk-stats-hero sdk-events-hero relative isolate overflow-hidden border-b border-saltire/60">
      <SaltireHero />
      <span className="sdk-stats-shade absolute inset-0" aria-hidden="true"/>
      <span className="sdk-tartan-corner" aria-hidden="true"/>
      <div className="sdk-stats-hero-copy relative z-[2] mx-auto max-w-[1500px] px-6 py-6 lg:px-12">
        <p className="font-display text-xl font-black uppercase italic text-sky-400">Events</p>
        <div className="sdk-events-title-row"><h1 className="font-display font-black uppercase italic"><span className="text-sky-400">SDK</span> Events</h1><StatsChequer className="sdk-events-title-chequer"/></div>
        <p className="mt-2 text-white/85">Race days, practice sessions, socials and meetings for Scotland Deaf Karting.</p>
      </div>
    </section>
    <PublicEvents events={demoEventList} demo/>
  </div>;
}
