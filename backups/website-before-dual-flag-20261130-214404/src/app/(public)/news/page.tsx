import { Megaphone } from 'lucide-react';
import { DemoBadge } from '@/components/DemoBadge';
import { PublicPageHero } from '@/components/PublicPageHero';
import { demoAnnouncements } from '@/lib/demo-data';

export const metadata = { title: 'News' };

export default function NewsPage() {
  const [lead, ...rest] = demoAnnouncements;
  const date = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  return (
    <div className="bg-[#040a18] text-white">
      <PublicPageHero eyebrow="News" title="SDK News" intro="Club announcements, race reports, membership updates and community news." />
      <div className="mx-auto max-w-[1500px] px-6 py-10 lg:px-12">
        <DemoBadge className="mb-6" />
        {lead && (
          <article className="overflow-hidden rounded-xl border border-saltire-light/50 bg-gradient-to-br from-[#0b2a5c] via-[#0b182a] to-[#0b182a] p-8 shadow-[0_8px_28px_#0005]">
            <p className="flex items-center gap-3 text-sm"><span className="rounded bg-saltire px-2.5 py-0.5 text-xs font-black uppercase tracking-wide">{lead.tag}</span><time dateTime={lead.date} className="text-white/70">{date(lead.date)}</time><span className="font-bold uppercase text-saltire-light">Latest</span></p>
            <h2 className="font-display mt-3 text-3xl font-black md:text-4xl">{lead.title}</h2>
            <p className="mt-3 max-w-3xl text-lg text-white/85">{lead.body}</p>
          </article>
        )}
        <div className="mt-6 grid gap-6 md:grid-cols-2">
          {rest.map((a) => (
            <article key={a.id} className="rounded-xl border border-[#263c55] bg-[#0b182a] p-6">
              <div className="h-1 w-16 bg-gradient-to-r from-saltire-light to-transparent" aria-hidden="true" />
              <p className="mt-4 flex items-center gap-3 text-sm"><span className="inline-flex items-center gap-1 rounded bg-saltire px-2.5 py-0.5 text-xs font-black uppercase tracking-wide"><Megaphone className="h-3 w-3" aria-hidden="true" />{a.tag}</span><time dateTime={a.date} className="text-white/70">{date(a.date)}</time></p>
              <h2 className="mt-3 text-xl font-bold">{a.title}</h2>
              <p className="mt-2 text-white/80">{a.body}</p>
            </article>
          ))}
        </div>
      </div>
    </div>
  );
}
