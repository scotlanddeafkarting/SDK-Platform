import Link from 'next/link';
import { Cookie, BookOpen, ArrowUp, Mail } from 'lucide-react';
import { CookieSettingsButton } from './CookieSettingsButton';
import { HeroTitle } from './HeroTitle';
import { SaltireHero } from './SaltireHero';

const sections: {title:string; paragraphs:string[]; items?:string[]; after?:string[]}[] = [
 {title:'Introduction',paragraphs:['1.1 This Cookie Policy explains how Scotland Deaf Karting (SDK) uses cookies and similar technologies on its website and digital services.','1.2 In short: we use a few essential cookies. We count visits only if you agree. We do not use advertising cookies.']},
 {title:'What are cookies?',paragraphs:['2.1 Cookies are small files stored on your device when you visit a website.','2.2 Similar technologies can also store information on your device, or read information from it.']},
 {title:'Strictly necessary cookies',paragraphs:['3.1 These cookies are needed for the website to work. We use them for:'],items:['(a) Signing in safely with Discord.','(b) Keeping you signed in to the Member Portal or Staff Portal.','(c) Keeping what you typed if an event form cannot be saved.','(d) Remembering your cookie choice.'],after:['3.2 You cannot switch these off on our website, because the features above would not work without them.']},
 {title:'Functional cookies',paragraphs:['4.1 SDK does not use functional cookies at the moment. If this changes, we will update this policy first.']},
 {title:'Website statistics',paragraphs:['5.1 If you choose "Accept statistics", we use two services from Vercel, the company that hosts our website:'],items:['(a) Vercel Web Analytics counts visits to public pages.','(b) Vercel Speed Insights measures how fast public pages load.'],after:['5.2 They do not start unless you agree.','5.3 They record the page address, the website you came from, your approximate location, your browser and type of device, and page speed. A code made from technical details of your visit is used to count visitors. It changes every day.','5.4 We remove search words from page addresses before they are sent. Statistics are never collected in the Member Portal or Staff Portal, or on the sign-in and safeguarding pages.']},
 {title:'Third-party technologies',paragraphs:['6.1 These other services may use their own cookies or similar technologies:'],items:['(a) Discord, when you go to discord.com to sign in.','(b) Cloudflare Turnstile, which checks that a person, not a computer program, is sending the contact form or the safeguarding form.','(c) Websites that we link to, such as social media.'],after:['6.2 If you turn on phone or browser notifications in the Member Portal, your browser stores what it needs to show them. You can turn them off there at any time.']},
 {title:'Managing your preferences',paragraphs:['7.1 On your first visit, we ask you to choose "Essential only" or "Accept statistics".','7.2 You can change your choice at any time with the Cookie Settings button below, or at the bottom of every public page.','7.3 We ask again after 6 months.','7.4 You can also manage or delete cookies in your browser settings.']},
 {title:'Cookie register',paragraphs:['8.1 These are the cookies that the SDK website sets:']},
 {title:'Changes to this policy',paragraphs:['9.1 This policy may be updated when SDK introduces or changes website technologies.']},
 {title:'Contact',paragraphs:['For enquiries concerning cookies or personal information, please contact:']}
];

/** Every cookie this website sets. Update this list when a cookie is added, changed or removed. */
const REGISTER = [
 {name:'sdk_session',purpose:'Keeps you signed in',lasts:'30 days, or until you sign out'},
 {name:'sdk_oauth',purpose:'Protects your Discord sign-in',lasts:'10 minutes'},
 {name:'sdk_event_draft',purpose:'Keeps what you typed if an event form cannot be saved',lasts:'10 minutes'},
 {name:'sdk_cookie_choice',purpose:'Remembers your cookie choice',lasts:'6 months'},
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
 <div className="sdk-policy-meta"><div><span>Version</span><strong>1.1 (draft)</strong></div><div><span>Last updated</span><strong>21 December 2026</strong></div></div>
 <p className="sdk-policy-draft">Draft — waiting for approval by the Board of Trustees.</p>
 {sections.map((s,i)=><section id={'cookies-'+(i+1)} className="sdk-policy-section" key={s.title}><h2><span>{i+1}.</span> {s.title}</h2>{s.paragraphs.map(p=><p key={p}>{p}</p>)}{s.items&&<ul className="sdk-policy-clauses">{s.items.map(item=><li key={item}>{item}</li>)}</ul>}{s.after?.map(p=><p key={p}>{p}</p>)}{i===6&&<CookieSettingsButton className="mt-2 min-h-11 cursor-pointer rounded-md border border-[#8fd0ff] bg-[#0b2f57] px-5 text-sm font-bold text-white hover:bg-saltire"/>}{i===7&&<><div className="overflow-x-auto"><table className="w-full min-w-[480px] text-left text-sm"><caption className="sr-only">Cookies set by the SDK website</caption><thead><tr className="border-b border-[#387ab3] text-white"><th scope="col" className="py-2 pr-4">Cookie</th><th scope="col" className="py-2 pr-4">What it is for</th><th scope="col" className="py-2">Lasts</th></tr></thead><tbody>{REGISTER.map(c=><tr key={c.name} className="border-b border-[#25425d]"><th scope="row" className="py-2 pr-4 font-mono font-semibold text-white">{c.name}</th><td className="py-2 pr-4">{c.purpose}</td><td className="whitespace-nowrap py-2">{c.lasts}</td></tr>)}</tbody></table></div><p>8.2 All of these are strictly necessary cookies. They are set by SDK and are not shared with advertisers.</p></>}{i===9&&<div className="sdk-policy-contact"><strong>Scotland Deaf Karting (SDK)</strong><p>Privacy contact email: To be confirmed.</p><Link href="/contact" className="sdk-event-text-button"><Mail className="h-4 w-4"/> Contact SDK</Link><p>See also our <Link href="/legal/privacy">Privacy Policy</Link>.</p></div>}</section>)}
 <a className="sdk-event-text-button" href="#policy-top"><ArrowUp className="h-4 w-4"/> Back to top</a>
 </div></main></div></div>;
}
