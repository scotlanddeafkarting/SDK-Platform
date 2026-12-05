import { StatsChequer } from '@/components/StatsChequer';
import { SaltireHero } from '@/components/SaltireHero';
import { PublicStats } from '@/components/PublicStats';
import { openChampionshipRaces } from '@/lib/open-championship-public';


export const metadata = { title: 'Stats' };

export default function StatsPage() {
  // Pass only public fields to the client. Private race metrics are not part of this page.

  return <div className="sdk-stats-page bg-[#040a18] text-white">
    <section className="sdk-stats-hero relative isolate overflow-hidden border-b border-saltire/60">
      <SaltireHero />
      <span className="sdk-stats-shade absolute inset-0" aria-hidden="true"/>
      <span className="sdk-tartan-corner" aria-hidden="true"/>
      <StatsChequer className="sdk-stats-checkers"/>
      <div className="sdk-stats-hero-copy relative z-[2] mx-auto max-w-[1500px] px-6 py-6 lg:px-12">
        <p className="font-display text-xl font-black uppercase italic text-sky-400">SDK Stats</p>
        <h1 className="font-display font-black uppercase italic">Points • Team Tag League • <span className="text-sky-400">Race Wins</span></h1>
        <p className="mt-2 text-white/85">Public statistics show season standings and race-win summaries for Scotland Deaf Karting.</p>
      </div>
    </section>
    <PublicStats seasons={[{year:2026, demo:false, drivers:[], teams:[], openChampionship:{title:'Scotland Open Deaf Karting Championship',date:'21 November 2026',venue:'Larkhall Circuit',races:openChampionshipRaces,winners:[{race:'Team A (Men)',driver:'Kajetan Pasztor'},{race:'Team B (Women)',driver:'Erika Lever-Hogg'},{race:'Team C (Men)',driver:'Stephen Morrison'}]}},{year:2027, demo:false, drivers:[], teams:[]}]}/>
  </div>;
}
