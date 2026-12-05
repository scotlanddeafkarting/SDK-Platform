import Link from 'next/link';
import { ArrowRight, CheckCircle2, Mail, ClipboardCheck, UserRound, Users, PoundSterling, Info } from 'lucide-react';
import { HeroTitle } from '@/components/HeroTitle';
import { SaltireHero } from '@/components/SaltireHero';
import { StatsChequer } from '@/components/StatsChequer';

export const metadata = { title: 'Membership' };

/** Annual fee approved by SDK (£80 per year, same for adults and juniors). */
const ANNUAL_FEE = '£80';

const PLANS = [
  { name: 'Adult Membership', age: 'Aged 18 and over', icon: UserRound, points: ['Championship entry', 'Member events and socials', 'Member Portal access', 'Voting at general meetings (per SDK rules)'] },
  { name: 'Junior Membership', age: 'Aged 14 to 17', icon: Users, points: ['Junior practice sessions', 'Parent or guardian consent required', 'Additional safeguarding protections', 'Member Portal access'] },
];

const STEPS = [
  { title: 'Send us a message', text: 'Use the contact form and choose “How to join / membership”. Tell us your name and whether you are an adult or junior.' },
  { title: 'We email you back', text: 'Our Secretary replies by email with the application form and any questions.' },
  { title: 'Application reviewed', text: 'The Board of Trustees reviews your application. Juniors need parent or guardian consent.' },
  { title: 'Pay and welcome', text: `Once approved, you pay the ${ANNUAL_FEE} annual fee and become an SDK member.` },
];

export default function MembershipPage() {
  return <div className="sdk-contact-page bg-[#040a18] text-white">
    <section className="sdk-stats-hero relative isolate overflow-hidden border-b border-saltire/60">
      <SaltireHero/>
      <span className="sdk-stats-shade absolute inset-0" aria-hidden="true"/>
      <span className="sdk-tartan-corner" aria-hidden="true"/>
      <div className="sdk-stats-hero-copy relative z-[2] mx-auto max-w-[1500px] px-6 py-6 lg:px-12">
        <HeroTitle className="font-display font-black uppercase italic">Join <span className="text-sky-400">SDK</span></HeroTitle>
        <p className="mt-2 max-w-3xl text-white/85">One simple annual membership for Deaf and hard-of-hearing karters across Scotland — the same price for adults and juniors.</p>
      </div>
    </section>
    <div className="mx-auto max-w-[1500px] space-y-6 px-4 py-6 lg:px-8">
      <div className="grid gap-6 md:grid-cols-2">
        {PLANS.map(({ name, age, icon: Icon, points }) => (
          <section key={name} className="sdk-events-panel">
            <header className="sdk-events-panel-header"><Icon/><h2>{name}</h2><StatsChequer className="sdk-stats-panel-chequer"/></header>
            <div className="p-6">
              <p className="font-semibold text-sky-400">{age}</p>
              <p className="mt-3 flex items-baseline gap-2"><span className="font-display text-5xl font-black italic">{ANNUAL_FEE}</span><span className="text-white/70">per year</span></p>
              <ul className="mt-5 space-y-2.5 text-white/85">
                {points.map((p) => <li key={p} className="flex gap-2"><CheckCircle2 className="h-5 w-5 shrink-0 text-sky-400" aria-hidden="true"/>{p}</li>)}
              </ul>
            </div>
          </section>
        ))}
      </div>
      <section className="sdk-events-panel">
        <header className="sdk-events-panel-header"><ClipboardCheck/><h2>How to Join</h2><StatsChequer className="sdk-stats-panel-chequer"/></header>
        <div className="p-6">
          <ol className="grid gap-4 md:grid-cols-4">
            {STEPS.map((s, i) => (
              <li key={s.title} className="rounded-lg border border-white/10 bg-white/[0.03] p-4">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-saltire font-bold" aria-hidden="true">{i + 1}</span>
                <h3 className="mt-3 font-bold">{s.title}</h3>
                <p className="mt-1 text-sm text-white/75">{s.text}</p>
              </li>
            ))}
          </ol>
          <Link href="/contact?topic=membership#message" className="mt-6 inline-flex items-center gap-2 rounded-md bg-saltire px-6 py-3 font-bold text-white hover:bg-saltire-dark focus:outline-none focus:ring-2 focus:ring-sky-400 focus:ring-offset-2 focus:ring-offset-[#040a18]">
            <Mail className="h-5 w-5" aria-hidden="true"/> Apply by email <ArrowRight className="h-4 w-4" aria-hidden="true"/>
          </Link>
        </div>
      </section>
      <p className="flex items-start gap-2 text-sm text-white/60"><Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true"/><span>Membership runs for 12 months. <PoundSterling className="inline h-3.5 w-3.5" aria-hidden="true"/> Payment details are sent by email after your application is approved — please do not send payment before then.</span></p>
    </div>
  </div>;
}
