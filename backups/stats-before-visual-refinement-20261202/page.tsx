import { SaltireHero } from '@/components/SaltireHero';
import { PublicStats } from '@/components/PublicStats';
import { demoStandings, demoTeamStandings } from '@/lib/demo-data';

export const metadata = { title: 'Stats' };

export default function StatsPage() {
  // Pass only public fields to the client. Private race metrics are not part of this page.
  const drivers = demoStandings.map(({driver, points, wins}) => ({driver, points, wins}));
  const teams = demoTeamStandings.map(({team, points}) => ({team, points}));
  return <div className="sdk-stats-page bg-[#040a18] text-white">
    <section className="sdk-stats-hero relative isolate overflow-hidden border-b border-saltire/60">
      <SaltireHero />
      <span className="sdk-stats-shade absolute inset-0" aria-hidden="true"/>
      <span className="sdk-tartan-corner" aria-hidden="true"/>
      <div className="relative z-[2] mx-auto max-w-[1500px] px-6 py-12 lg:px-12 lg:py-16">
        <p className="sdk-about-eyebrow">Scotland Deaf Karting</p>
        <h1 className="font-display mt-3 text-4xl font-black uppercase italic md:text-6xl">League Stats</h1>
        <div className="mt-4 h-1 w-56 bg-gradient-to-r from-saltire-light to-transparent"/>
        <p className="mt-4 max-w-xl text-lg text-white/85">Season standings, championship points, Team Tag League and race wins.</p>
      </div>
    </section>
    <PublicStats seasons={[{year:2026, demo:true, drivers, teams},{year:2027, demo:false, drivers:[], teams:[]}]}/>
  </div>;
}
