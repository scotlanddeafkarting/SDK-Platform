import { ShieldCheck, Siren, UserRound, FileWarning, ListChecks, Info } from 'lucide-react';
import { HeroTitle } from '@/components/HeroTitle';
import { SaltireHero } from '@/components/SaltireHero';
import { StatsChequer } from '@/components/StatsChequer';
import { REPORTER_ROLES } from '@/lib/safeguarding';
import { ReportForm } from './ReportForm';

export const metadata = { title: 'Safeguarding' };

const LEADS = [
  { role: 'Designated Safeguarding Lead', name: 'Erika Lever-Hogg', text: 'The main person for any safeguarding concern, including junior members.' },
  { role: 'Deputy Safeguarding Lead', name: 'Corran O’Donnell (Chairperson)', text: 'Contact the Deputy if the Lead is not available, or if your concern is about the Lead.' },
];

const STEPS = [
  'Make sure everyone is safe. If anyone is in danger now, call 999 first.',
  'Write down what you saw or were told, in your own words, as soon as you can.',
  'Send a report with the form on this page. It goes only to the Safeguarding Lead and Deputy.',
  'Do not investigate yourself, and do not promise to keep a secret — tell the person you must pass it on to keep them safe.',
];

export default function SafeguardingPage() {
  return <div className="sdk-contact-page bg-[#040a18] text-white">
    <section className="sdk-stats-hero relative isolate overflow-hidden border-b border-saltire/60">
      <SaltireHero/>
      <span className="sdk-stats-shade absolute inset-0" aria-hidden="true"/>
      <span className="sdk-tartan-corner" aria-hidden="true"/>
      <div className="sdk-stats-hero-copy relative z-[2] mx-auto max-w-[1500px] px-6 py-6 lg:px-12">
        <HeroTitle className="font-display font-black uppercase italic">Safe<span className="text-sky-400">guarding</span></HeroTitle>
        <p className="mt-2 max-w-3xl text-white/85">Everyone at SDK — adults and junior members aged 14 to 17 — should feel safe, respected and included. If something worries you, tell us. You will be taken seriously.</p>
      </div>
    </section>
    <div className="mx-auto max-w-[1500px] space-y-6 px-4 py-6 lg:px-8">
      <div role="alert" className="flex items-start gap-3 rounded-xl border-2 border-red-500 bg-red-600/15 p-5">
        <Siren className="h-8 w-8 shrink-0 text-red-400" aria-hidden="true"/>
        <div>
          <p className="text-lg font-bold">Someone in danger right now? Call 999.</p>
          <p className="mt-1 text-white/85">Deaf and can’t call? Use the <strong>999 BSL</strong> app (video call with a BSL interpreter), or text <strong>999</strong> with <a href="https://www.relayuk.bt.com/how-to-use-relay-uk/contact-999-using-relay-uk.html" target="_blank" rel="noopener noreferrer" className="font-semibold text-sky-400 hover:underline">emergencySMS</a> — register first by texting “register” to 999. For Police Scotland 101 (non-emergency), use <a href="https://contactscotland-bsl.org" target="_blank" rel="noopener noreferrer" className="font-semibold text-sky-400 hover:underline">Contact Scotland BSL</a>. This website is not monitored 24 hours a day.</p>
        </div>
      </div>
      <div className="sdk-contact-layout">
        <section className="sdk-events-panel">
          <header className="sdk-events-panel-header"><FileWarning/><h2>Report a Concern</h2><StatsChequer className="sdk-stats-panel-chequer"/></header>
          <div className="sdk-contact-form-body">
            <p className="mb-5 text-sm leading-relaxed text-white/85">Use this form to report anything that worries you about the safety or wellbeing of someone at SDK — on track, at events, online or on Discord. Only the Safeguarding Lead and Deputy can read it.</p>
            <ReportForm roles={REPORTER_ROLES.map(({ key, label }) => ({ key, label }))}/>
          </div>
        </section>
        <aside className="sdk-contact-side">
          <section className="sdk-events-panel">
            <header className="sdk-events-panel-header"><ShieldCheck/><h2>Safeguarding Leads</h2><StatsChequer className="sdk-stats-panel-chequer"/></header>
            <div className="sdk-contact-directory">
              {LEADS.map((l) => <div key={l.role} className="sdk-contact-person"><span className="sdk-contact-icon"><UserRound aria-hidden="true"/></span><span><strong>{l.name}</strong><small className="font-semibold text-sky-300">{l.role}</small><small>{l.text}</small></span></div>)}
            </div>
          </section>
          <section className="sdk-events-panel">
            <header className="sdk-events-panel-header"><ListChecks/><h2>If You Have a Concern</h2></header>
            <ol className="list-decimal space-y-2 py-4 pl-9 pr-4 text-sm text-white/80">{STEPS.map((s) => <li key={s}>{s}</li>)}</ol>
          </section>
          <section className="sdk-events-panel">
            <header className="sdk-events-panel-header"><Info/><h2>BSL Information</h2></header>
            <p className="p-4 text-sm text-white/75">A British Sign Language (BSL) video explaining how to report a concern is coming soon.</p>
          </section>
        </aside>
      </div>
    </div>
  </div>;
}
