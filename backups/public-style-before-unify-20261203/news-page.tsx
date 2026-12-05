import { SaltireHero } from '@/components/SaltireHero';
import { StatsChequer } from '@/components/StatsChequer';
import { PublicNews } from '@/components/PublicNews';
import { demoAnnouncements } from '@/lib/demo-data';

export const metadata = { title: 'News' };
export default function NewsPage() {
 return <div className="sdk-news-page bg-[#040a18] text-white">
  <section className="sdk-stats-hero sdk-news-hero relative isolate overflow-hidden border-b border-saltire/60">
   <SaltireHero animated={false} className="sdk-news-fabric-flag"/>
   <span className="sdk-stats-shade absolute inset-0" aria-hidden="true"/>
   <span className="sdk-tartan-corner" aria-hidden="true"/>
   <div className="sdk-stats-hero-copy relative z-[2] mx-auto max-w-[1500px] px-6 py-6 lg:px-12">
    <div className="sdk-events-title-row"><h1 className="font-display font-black uppercase italic"><span className="text-sky-400">SDK</span> News</h1><StatsChequer className="sdk-events-title-chequer"/></div>
    <p className="mt-2 text-white/85">Latest updates, announcements and community news from Scotland Deaf Karting.</p>
   </div>
  </section>
  <PublicNews articles={demoAnnouncements} demo/>
 </div>;
}
