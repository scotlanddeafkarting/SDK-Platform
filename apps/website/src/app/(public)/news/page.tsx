import { HeroTitle } from '@/components/HeroTitle';
import { SaltireHero } from '@/components/SaltireHero';
import { PublicNews } from '@/components/PublicNews';
import { connectDb } from '@/lib/db';
import { publicNews, shownAt } from '@/lib/announcements';


export const metadata = { title: 'News' };
export const dynamic = 'force-dynamic';
export default async function NewsPage() {
 let articles: { id: string; date: string; title: string; body: string; tag: string; category: 'Announcements' | 'Event Updates' | 'Results' | 'Media / Videos'; featured: boolean }[] = [];
 try {
  await connectDb();
  articles = (await publicNews()).map((a) => ({ id: String(a._id), date: new Date(shownAt(a)).toISOString(), title: a.title, body: a.body + (a.bslVideoUrl ? `\n\nBSL video: ${a.bslVideoUrl}` : ''), tag: a.category, category: a.category, featured: a.featured }));
 } catch { /* database unavailable: show the empty state */ }
 return <div className="sdk-news-page bg-[#040a18] text-white">
  <section className="sdk-stats-hero sdk-news-hero relative isolate overflow-hidden border-b border-saltire/60">
   <SaltireHero animated className="sdk-news-fabric-flag"/>
   <span className="sdk-stats-shade absolute inset-0" aria-hidden="true"/>
   <span className="sdk-tartan-corner" aria-hidden="true"/>
   <div className="sdk-stats-hero-copy relative z-[2] mx-auto max-w-[1500px] px-6 py-6 lg:px-12">
    <HeroTitle className="font-display font-black uppercase italic"><span className="text-sky-400">SDK</span> News</HeroTitle>
    <p className="mt-2 text-white/85">Latest updates, announcements and community news from Scotland Deaf Karting.</p>
   </div>
  </section>
  <PublicNews articles={articles}/>
 </div>;
}
