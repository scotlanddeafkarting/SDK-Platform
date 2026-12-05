import Link from 'next/link';
import { Cookie, BookOpen, ArrowUp, Mail } from 'lucide-react';
import { HeroTitle } from './HeroTitle';
import { SaltireHero } from './SaltireHero';

const sections: {title:string; paragraphs:string[]; items?:string[]; after?:string[]}[] = [
 {title:'Introduction',paragraphs:['1.1 This Cookie Policy explains how Scotland Deaf Karting (SDK) uses cookies and similar technologies on its website and digital services.']},
 {title:'What are cookies?',paragraphs:['2.1 Cookies are small files stored on your device when you visit a website.','2.2 Cookies may support website functionality, authentication, security, user preferences and website performance.']},
 {title:'Strictly necessary cookies',paragraphs:['3.1 These cookies support essential website functions, including:'],items:['(a) Secure account authentication.','(b) Maintaining login sessions.','(c) Website security.','(d) Member and Staff Portal access.','(e) Remembering cookie consent preferences.'],after:['3.2 Where these cookies qualify for a legal exemption, they do not require prior consent.']},
 {title:'Functional cookies',paragraphs:['4.1 Functional cookies may remember preferences such as website appearance, language or accessibility settings.','4.2 Consent will be obtained where required by law.']},
 {title:'Analytics cookies',paragraphs:['5.1 Where enabled, analytics technologies may help SDK understand how visitors use its website and identify improvements.','5.2 Analytics technologies requiring consent will not be activated unless the user has provided that consent.']},
 {title:'Third-party technologies',paragraphs:['6.1 External services, including embedded videos, authentication providers and other integrations, may use cookies or similar technologies.','6.2 SDK will identify relevant third-party technologies and obtain consent where legally required.']},
 {title:'Managing your preferences',paragraphs:["7.1 Users may accept or reject optional cookies through the website's cookie preference controls.",'7.2 Users may change or withdraw their consent at any time through the Cookie Settings link.','7.3 Browser settings may also be used to manage or delete cookies.']},
 {title:'Cookie register',paragraphs:['8.1 SDK will maintain an accurate register of cookies and similar technologies used by its website, including their provider, purpose, duration and consent requirements.']},
 {title:'Changes to this policy',paragraphs:['9.1 This policy may be updated when SDK introduces or changes website technologies.']},
 {title:'Contact',paragraphs:['For enquiries concerning cookies or personal information, please contact:']}
];

export function CookiePolicy(){
 return <div id="policy-top" className="sdk-privacy-page bg-[#040a18] text-white">
 <section className="sdk-stats-hero relative isolate overflow-hidden border-b border-saltire/60">
 <SaltireHero/><span className="sdk-stats-shade absolute inset-0" aria-hidden="true"/><span className="sdk-tartan-corner" aria-hidden="true"/>
 <div className="sdk-stats-hero-copy relative z-[2] mx-auto max-w-[1500px] px-6 py-6 lg:px-12">
 <p className="text-sm font-bold uppercase tracking-widest text-sky-400">Scotland Deaf Karting · Legal</p>
 <HeroTitle className="font-display font-black uppercase italic"><span className="text-sky-400">Cookie</span> Policy</HeroTitle>
 <p className="text-white/85">How SDK uses cookies and similar technologies on its digital services.</p>
 </div></section>
 <div className="sdk-policy-layout mx-auto max-w-[1500px] px-4 py-6 lg:px-8">
 <aside className="sdk-policy-sidebar"><nav className="sdk-events-panel" aria-label="Cookie policy contents"><header className="sdk-events-panel-header"><BookOpen/><h2>Contents</h2></header><ol>{sections.map((s,i)=><li key={s.title}><a href={'#cookies-'+(i+1)}><span>{i+1}.</span>{s.title}</a></li>)}</ol></nav></aside>
 <main className="sdk-events-panel sdk-policy-document">
 <header className="sdk-events-panel-header"><Cookie/><h2>Scotland Deaf Karting (SDK)</h2></header>
 <div className="sdk-policy-body">
 <div className="sdk-policy-meta"><div><span>Version</span><strong>1.0</strong></div><div><span>Last updated</span><strong>To be confirmed</strong></div></div>
 <p className="sdk-policy-draft">Draft — pending approval, confirmation of cookie technologies and implementation of any required cookie preference controls.</p>
 {sections.map((s,i)=><section id={'cookies-'+(i+1)} className="sdk-policy-section" key={s.title}><h2><span>{i+1}.</span> {s.title}</h2>{s.paragraphs.map(p=><p key={p}>{p}</p>)}{s.items&&<ul className="sdk-policy-clauses">{s.items.map(item=><li key={item}>{item}</li>)}</ul>}{s.after?.map(p=><p key={p}>{p}</p>)}{i===6&&<p className="sdk-policy-draft">Implementation note: website cookie preference controls and the Cookie Settings link are not yet confirmed as available.</p>}{i===7&&<p className="sdk-policy-draft">Cookie register: pending technical verification.</p>}{i===9&&<div className="sdk-policy-contact"><strong>Scotland Deaf Karting (SDK)</strong><p>Privacy contact email: To be confirmed.</p><Link href="/contact" className="sdk-event-text-button"><Mail className="h-4 w-4"/> Contact SDK</Link><p>See also our <Link href="/legal/privacy">Privacy Policy</Link>.</p></div>}</section>)}
 <a className="sdk-event-text-button" href="#policy-top"><ArrowUp className="h-4 w-4"/> Back to top</a>
 </div></main></div></div>;
}
