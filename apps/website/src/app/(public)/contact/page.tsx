import { HeroTitle } from '@/components/HeroTitle';
import Link from 'next/link';
import { Crown, HandCoins, NotebookPen, ShieldCheck, UserPlus, CalendarDays, Mail, MessageSquare, ArrowRight, ChevronRight, Info, MessageCircle, Link2, Users } from 'lucide-react';
import { SaltireHero } from '@/components/SaltireHero';
import { StatsChequer } from '@/components/StatsChequer';
import { ENQUIRY_TOPICS } from '@/lib/enquiries';
import { ContactForm } from './ContactForm';

export const metadata = { title: 'Contact' };

const PEOPLE = [
  { topic: 'chairperson', icon: Crown, role: 'Chairperson', text: 'SDK, partnerships and Board of Trustees enquiries.' },
  { topic: 'treasurer', icon: HandCoins, role: 'Treasurer', text: 'Membership fees, event payments and receipts.' },
  { topic: 'secretary', icon: NotebookPen, role: 'Secretary', text: 'General club business, records and meetings.' },
  { topic: 'membership', icon: UserPlus, role: 'Membership', text: 'Joining SDK as an adult or junior (14–17).' },
  { topic: 'events', icon: CalendarDays, role: 'Fixture & Event Officer', text: 'Race days, fixtures and event enquiries.' },
  { topic: 'safeguarding', icon: ShieldCheck, role: 'Safeguarding Officer', text: 'Raise a safeguarding concern in confidence.' },
];
const QUICK = [
  {href:'/membership',icon:UserPlus,title:'Join SDK',text:'Become a member'},
  {href:'/events',icon:CalendarDays,title:'Events',text:'View upcoming events'},
  {href:'/about',icon:Info,title:'About SDK',text:'Learn more about us'},
];
export default async function ContactPage({ searchParams }: { searchParams: Promise<{ topic?: string }> }) {
  const { topic } = await searchParams;
  const initialTopic = ENQUIRY_TOPICS.some(t=>t.key===topic) ? topic! : 'membership';
  const phone = /^(?:\+44|0)7\d{9}$/.test((process.env.CONTACT_PHONE ?? '').replace(/\s/g, '')) ? process.env.CONTACT_PHONE!.trim() : null;
  const waNumber = phone ? phone.replace(/\s/g, '').replace(/^0/, '44').replace(/^\+/, '') : null;
  const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(process.env.CONTACT_EMAIL ?? '') ? process.env.CONTACT_EMAIL : null;
  return <div className="sdk-contact-page bg-[#040a18] text-white">
    <section className="sdk-stats-hero relative isolate overflow-hidden border-b border-saltire/60">
      <SaltireHero/>
      <span className="sdk-stats-shade absolute inset-0" aria-hidden="true"/>
      <span className="sdk-tartan-corner" aria-hidden="true"/>
      <div className="sdk-stats-hero-copy relative z-[2] mx-auto max-w-[1500px] px-6 py-6 lg:px-12">
        <HeroTitle className="font-display font-black uppercase italic">Contact <span className="text-sky-400">SDK</span></HeroTitle>
        <div className="mt-3 max-w-3xl space-y-3 text-white/85">
          <p>Scotland Deaf Karting (SDK) is a Deaf-led club run entirely by volunteers. We bring Deaf and hard-of-hearing people across Scotland together through karting — from first-time rental sessions to competitive racing.</p>
          <p>Our trustees and officers give their own time to run SDK alongside work, family and life, so please bear with us. We will reply as soon as we can, always in writing — no phone calls needed.</p>
          <p>Questions about joining, race days, sponsorship or anything else? Send us a message below and the right person will get back to you.{email && <> You can also email us at <a href={`mailto:${email}`} className="font-semibold text-sky-400 hover:underline">{email}</a>.</>}</p>
        </div>
      </div>
    </section>
    <div className="mx-auto max-w-[1500px] px-4 py-6 lg:px-8">
      <div className="sdk-contact-layout">
        <section id="message" className="sdk-events-panel scroll-mt-28">
          <header className="sdk-events-panel-header"><Mail/><h2>Send Us a Message</h2><StatsChequer className="sdk-stats-panel-chequer"/></header>
          <div className="sdk-contact-form-body">
            <p className="mb-5 text-sm leading-relaxed text-white/85">Have a question or want to find out more about SDK? Select the relevant enquiry topic and tell us how we can help.</p>
            <ContactForm key={initialTopic} topics={ENQUIRY_TOPICS.map(({key,label})=>({key,label}))} initialTopic={initialTopic}/>
          </div>
        </section>
        <aside className="sdk-contact-side">
          <section className="sdk-events-panel">
            <header className="sdk-events-panel-header"><Users/><h2>Who to Contact</h2><StatsChequer className="sdk-stats-panel-chequer"/></header>
            <div className="sdk-contact-directory">
              {PEOPLE.map(({topic:t,icon:Icon,role,text})=><Link key={t} href={`/contact?topic=${t}#message`} className={'sdk-contact-person '+(initialTopic===t?'selected':'')}><span className="sdk-contact-icon"><Icon aria-hidden="true"/></span><span><strong>{role}</strong><small>{text}</small></span><ChevronRight className="h-5 w-5 shrink-0" aria-hidden="true"/></Link>)}
            </div>
          </section>
          <section className="sdk-events-panel">
            <header className="sdk-events-panel-header"><MessageSquare/><h2>Other Ways to Contact Us</h2></header>
            <div className="sdk-contact-directory">
              <div className="sdk-contact-person"><span className="sdk-contact-icon"><Mail/></span><span><strong>Email / written enquiries</strong><small>Use the contact form — choose a reply by email or WhatsApp.</small></span></div>
              {phone && <div className="sdk-contact-person"><span className="sdk-contact-icon"><MessageCircle aria-hidden="true"/></span><span><strong>WhatsApp</strong><small>Message us on <span className="font-semibold text-white">{phone}</span> — written messages only, no calls.</small><span className="mt-2 flex flex-wrap gap-3"><a href={`https://wa.me/${waNumber}`} target="_blank" rel="noopener noreferrer" className="sdk-event-text-button">WhatsApp <ArrowRight className="h-4 w-4"/></a></span></span></div>}
            </div>
          </section>
          <section className="sdk-events-panel">
            <header className="sdk-events-panel-header"><Link2/><h2>Quick Links</h2><StatsChequer className="sdk-stats-panel-chequer"/></header>
            <div className="sdk-contact-quick">{QUICK.map(({href,icon:Icon,title,text})=><Link key={href} href={href}><Icon aria-hidden="true"/><strong>{title}</strong><small>{text}</small><ArrowRight className="sdk-contact-arrow" aria-hidden="true"/></Link>)}</div>
          </section>
        </aside>
      </div>
    </div>
  </div>;
}
