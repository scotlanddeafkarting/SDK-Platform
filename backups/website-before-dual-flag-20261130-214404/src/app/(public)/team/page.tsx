import Image from 'next/image';
import { UserRound } from 'lucide-react';
import { PublicPageHero } from '@/components/PublicPageHero';
import { MANAGEMENT_GROUPS, listManagement, placeholderCards, type ManagementCard } from '@/lib/management';

export const metadata = { title: 'Team' };

/** Name is the main title, the role is the second title. Edited in Staff View → Management Profiles. */
function ProfileCard({ c }: { c: ManagementCard }) {
  const named = c.name.trim().length > 0;
  return (
    <article className="relative overflow-hidden rounded-xl border border-[#263c55] bg-[#0b182a] text-center shadow-[0_8px_24px_#0003] transition hover:-translate-y-0.5 hover:border-saltire-light/70">
      <div className="h-1 bg-gradient-to-r from-saltire-light via-saltire to-transparent" aria-hidden="true" />
      <div className="px-5 pb-6 pt-7">
        <div className="mx-auto h-32 w-32 rounded-full bg-gradient-to-b from-saltire-light to-saltire p-[3px] shadow-[0_0_18px_rgba(58,139,224,0.45)]">
          {c.photoUrl ? (
            <Image src={c.photoUrl} alt={`Photo of ${c.name || c.position}`} width={128} height={128} unoptimized className="h-full w-full rounded-full object-cover" />
          ) : (
            <span className="flex h-full w-full items-center justify-center rounded-full bg-[#0a1d4a]"><UserRound className="h-14 w-14 text-white/50" aria-hidden="true" /></span>
          )}
        </div>
        <h3 className={`mt-5 text-xl font-bold ${named ? 'text-white' : 'italic text-white/55'}`}>{named ? c.name : 'Name to be announced'}</h3>
        <p className="mt-1 text-sm font-bold uppercase tracking-[0.12em] text-saltire-light">{c.position}</p>
        {c.description && <p className="mt-3 text-sm leading-relaxed text-white/75">{c.description}</p>}
      </div>
    </article>
  );
}

export default async function TeamPage() {
  let cards: ManagementCard[];
  try {
    cards = await listManagement({ publishedOnly: true });
  } catch (err) {
    console.error('[team] database unavailable, showing placeholders:', err);
    cards = placeholderCards();
  }
  return (
    <div className="bg-[#040a18] text-white">
      <PublicPageHero eyebrow="Team" title="The people behind SDK" intro="Scotland Deaf Karting is run by volunteers: a Board of Trustees, supported by non-trustee members and racing team management." />
      <div className="mx-auto max-w-[1500px] space-y-14 px-6 py-12 lg:px-12">
        {MANAGEMENT_GROUPS.map((g) => {
          const list = cards.filter((c) => c.group === g.key);
          if (list.length === 0) return null;
          return (
            <section key={g.key} aria-labelledby={`tm-${g.key}`}>
              <h2 id={`tm-${g.key}`} className="font-display text-3xl font-black uppercase">{g.label}</h2>
              <div className="mt-3 h-1 w-40 bg-gradient-to-r from-saltire-light to-transparent" aria-hidden="true" />
              <p className="mt-4 max-w-3xl text-white/80">{g.intro}</p>
              <div className={`mt-8 grid gap-6 sm:grid-cols-2 ${g.key === 'trustee' ? 'lg:grid-cols-3 xl:grid-cols-5' : 'lg:grid-cols-4'}`}>
                {list.map((c) => <ProfileCard key={c.id} c={c} />)}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
