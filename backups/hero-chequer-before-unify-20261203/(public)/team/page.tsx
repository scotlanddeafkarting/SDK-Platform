import { Users, ShieldCheck, Handshake, Flag } from 'lucide-react';
import { PublicPageHero } from '@/components/PublicPageHero';
import { TeamDirectory } from '@/components/TeamDirectory';
import { MANAGEMENT_GROUPS, listManagement, placeholderCards, type ManagementCard } from '@/lib/management';

export const metadata = { title: 'Team' };
const VALUES = [
  { icon: Users, title: 'Volunteer-Led', text: 'Run by a dedicated team of volunteers.' },
  { icon: ShieldCheck, title: 'Governance', text: 'A Board of Trustees providing oversight and direction.' },
  { icon: Handshake, title: 'Supportive Team', text: 'A wider team supporting SDK day to day.' },
  { icon: Flag, title: 'A Shared Goal', text: 'Growing Deaf karting in Scotland for the future.' },
];

export default async function TeamPage() {
  let cards: ManagementCard[];
  try { cards = await listManagement({ publishedOnly: true }); }
  catch (err) { console.error('[team] database unavailable, showing placeholders:', err); cards = placeholderCards(); }
  const ordered = MANAGEMENT_GROUPS.flatMap(g => cards.filter(c => c.group === g.key));
  return <div className="sdk-team-page bg-[#040a18] text-white">
    <PublicPageHero animatedSaltire eyebrow="SDK Team" title={<>The <span className="text-sky-400">people</span> behind <span className="text-sky-400">SDK</span></>} intro="Meet the volunteers, trustees and team members who make Scotland Deaf Karting possible."/>
    <section aria-label="Our team values" className="sdk-feature-strip border-b border-saltire/60">
      <ul className="mx-auto grid max-w-[1500px] gap-5 px-6 py-5 sm:grid-cols-2 lg:grid-cols-4 lg:px-12">
        {VALUES.map((v,i)=><li key={v.title} className={'flex items-center gap-4 '+(i?'lg:border-l lg:border-white/20 lg:pl-6':'')}><v.icon className="h-10 w-10 shrink-0 text-saltire-light" aria-hidden="true"/><div><h2 className="font-bold">{v.title}</h2><p className="text-sm text-white/75">{v.text}</p></div></li>)}
      </ul>
    </section>
    <TeamDirectory cards={ordered} groups={MANAGEMENT_GROUPS}/>
  </div>;
}
