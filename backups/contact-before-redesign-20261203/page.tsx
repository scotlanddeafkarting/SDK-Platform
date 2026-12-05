import Link from 'next/link';
import { Crown, HandCoins, NotebookPen, ShieldCheck, UserPlus } from 'lucide-react';
import { DiscordIcon } from '@/components/icons';
import { PublicPageHero } from '@/components/PublicPageHero';
import { ENQUIRY_TOPICS } from '@/lib/enquiries';
import { ContactForm } from './ContactForm';

export const metadata = { title: 'Contact' };

const PEOPLE = [
  { topic: 'chairperson', icon: Crown, role: 'Chairperson', text: 'Questions about SDK, partnerships or the Board of Trustees.' },
  { topic: 'treasurer', icon: HandCoins, role: 'Treasurer', text: 'Membership fees, event payments and receipts.' },
  { topic: 'secretary', icon: NotebookPen, role: 'Secretary', text: 'General club business, records and meetings.' },
  { topic: 'membership', icon: UserPlus, role: 'Join SDK', text: 'How to become a member, adult or junior (14–17).' },
  { topic: 'safeguarding', icon: ShieldCheck, role: 'Safeguarding Officer', text: 'Raise a safeguarding concern in confidence.' },
];

export default async function ContactPage({ searchParams }: { searchParams: Promise<{ topic?: string }> }) {
  const { topic } = await searchParams;
  const initialTopic = ENQUIRY_TOPICS.some((t) => t.key === topic) ? topic! : 'membership';
  const invite = process.env.DISCORD_INVITE_URL?.startsWith('https://') ? process.env.DISCORD_INVITE_URL : null;

  return (
    <div className="bg-[#040a18] text-white">
      <PublicPageHero eyebrow="Contact" title="Get in touch" intro="All SDK contact is written or visual — no phone calls needed. Choose who you want to reach, or ask the community on Discord." />

      <section aria-label="Who to contact" className="mx-auto max-w-[1500px] px-6 pt-10 lg:px-12">
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
          {PEOPLE.map(({ topic: t, icon: Icon, role, text }) => (
            <li key={t} className="flex flex-col rounded-xl border border-[#263c55] bg-[#0b182a] p-5">
              <Icon className="h-8 w-8 text-saltire-light" aria-hidden="true" />
              <h2 className="mt-3 text-lg font-bold">{role}</h2>
              <p className="mt-1 flex-1 text-sm text-white/75">{text}</p>
              <Link href={`/contact?topic=${t}#message`} scroll={false} className="mt-4 text-sm font-bold text-saltire-light hover:underline">Send a message →</Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="mx-auto grid max-w-[1500px] gap-6 px-6 py-10 lg:grid-cols-[1.4fr_1fr] lg:px-12">
        <div id="message" className="scroll-mt-28 rounded-xl border border-[#263c55] bg-[#0b182a] p-6 md:p-8">
          <h2 className="font-display text-2xl font-black uppercase">Send a message</h2>
          <div className="mb-6 mt-3 h-1 w-32 bg-gradient-to-r from-saltire-light to-transparent" aria-hidden="true" />
          <ContactForm key={initialTopic} topics={ENQUIRY_TOPICS.map(({ key, label }) => ({ key, label }))} initialTopic={initialTopic} />
        </div>
        <div className="space-y-6">
          <div className="rounded-xl border border-[#5865F2]/60 bg-gradient-to-br from-[#1d2366] to-[#0b182a] p-6 md:p-8">
            <DiscordIcon className="h-10 w-10" />
            <h2 className="font-display mt-3 text-2xl font-black uppercase">Join our Discord</h2>
            <p className="mt-2 text-white/85">Ask questions, meet members and get event updates. Most SDK conversation happens here — fully written and visual.</p>
            {invite ? (
              <a href={invite} target="_blank" rel="noopener noreferrer" className="mt-5 inline-flex items-center gap-2 rounded-md bg-[#5865F2] px-6 py-3 font-bold hover:bg-[#4752c4]"><DiscordIcon /> Join the SDK Discord</a>
            ) : (
              <p className="mt-5 rounded-md border border-white/20 bg-black/20 p-3 text-sm text-white/70">Discord invite link coming soon.</p>
            )}
          </div>
          <div className="rounded-xl border border-[#263c55] bg-[#0b182a] p-6">
            <h2 className="text-lg font-bold">How joining works</h2>
            <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm text-white/80">
              <li>Join the SDK Discord server.</li>
              <li>Sign in to this website with Discord.</li>
              <li>Complete the membership application.</li>
              <li>The Board reviews it, then you pay the membership fee.</li>
            </ol>
          </div>
        </div>
      </section>
    </div>
  );
}
