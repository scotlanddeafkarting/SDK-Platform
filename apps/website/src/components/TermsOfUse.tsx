import Link from 'next/link';
import { FileText, BookOpen, ArrowUp, Mail } from 'lucide-react';
import { HeroTitle } from './HeroTitle';
import { SaltireHero } from './SaltireHero';

const sections: {title:string; paragraphs:string[]; items?:string[]}[] = [
 {title:'Introduction',paragraphs:['1.1 These Terms of Use govern access to the Scotland Deaf Karting (SDK) website and associated digital services.','1.2 By using these services, you agree to comply with the applicable terms.']},
 {title:'Website access',paragraphs:['2.1 SDK provides information relating to its organisation, membership, karting events, championships and community activities.','2.2 Certain services are restricted to registered members, trustees, officers and authorised volunteers.']},
 {title:'User accounts',paragraphs:['3.1 Users must provide accurate registration information and maintain the security of their accounts.','3.2 Users must not share accounts, passwords or authentication credentials with unauthorised individuals.','3.3 Suspected unauthorised access must be reported to SDK promptly.']},
 {title:'Acceptable use',paragraphs:['4.1 Users must not:'],items:['(a) Access restricted systems without authorisation.','(b) Attempt to bypass security or permission controls.','(c) Upload malicious software or harmful content.','(d) Harass, threaten or impersonate another person.','(e) Misuse personal or confidential information.','(f) Manipulate race results, membership records or administrative information.','(g) Disrupt or interfere with SDK digital services.']},
 {title:'Member and Staff Portals',paragraphs:['5.1 Access permissions are determined by membership status, organisational roles and authorised responsibilities.','5.2 SDK may modify, restrict or withdraw access where reasonably necessary for security, safeguarding, disciplinary or administrative purposes.','5.3 Where appropriate, affected users will be informed of the reasons and available review procedures.']},
 {title:'Intellectual property',paragraphs:['6.1 SDK branding, logos, original website content, graphics and publications are owned by SDK or used with appropriate permission.','6.2 Unauthorised commercial reproduction, distribution or modification of protected content is prohibited.','6.3 Third-party intellectual property remains the property of its respective owners.']},
 {title:'Racing information',paragraphs:['7.1 Published schedules, race results, statistics and championship standings may be corrected or updated.','7.2 Website information does not override official circuit instructions, confirmed sporting regulations or authorised race decisions.']},
 {title:'External websites',paragraphs:['8.1 SDK may provide links to external websites and services.','8.2 SDK is not responsible for the operation or content of independent third-party websites.']},
 {title:'Website availability',paragraphs:['9.1 SDK aims to maintain reliable digital services but cannot guarantee uninterrupted availability.','9.2 Services may be temporarily unavailable because of maintenance, technical faults or security requirements.']},
 {title:'Liability',paragraphs:['10.1 Nothing in these Terms of Use excludes or restricts liability where doing so would be unlawful.','10.2 Nothing in these terms excludes liability for death or personal injury caused by negligence, fraud or applicable statutory consumer rights.']},
 {title:'Breaches',paragraphs:['11.1 Breaches may result in warnings, temporary restrictions, account suspension or referral under the SDK disciplinary procedures.','11.2 Serious unlawful activity may be reported to the appropriate authorities.']},
 {title:'Governing law',paragraphs:['12.1 These Terms of Use are governed by Scots law.','12.2 Disputes will be subject to the jurisdiction of the appropriate courts, without prejudice to any mandatory consumer protections.']},
 {title:'Contact',paragraphs:['Questions concerning these Terms of Use should be directed to:']}
];

export function TermsOfUse(){
 return <div id="policy-top" className="sdk-privacy-page bg-[#040a18] text-white">
 <section className="sdk-stats-hero relative isolate overflow-hidden border-b border-saltire/60">
 <SaltireHero/><span className="sdk-stats-shade absolute inset-0" aria-hidden="true"/><span className="sdk-tartan-corner" aria-hidden="true"/>
 <div className="sdk-stats-hero-copy relative z-[2] mx-auto max-w-[1500px] px-6 py-6 lg:px-12">
 <p className="text-sm font-bold uppercase tracking-widest text-sky-400">Scotland Deaf Karting · Legal</p>
 <HeroTitle className="font-display font-black uppercase italic">Website <span className="text-sky-400">Terms of Use</span></HeroTitle>
 <p className="text-white/85">Terms governing access to the SDK website and associated digital services.</p>
 </div></section>
 <div className="sdk-policy-layout mx-auto max-w-[1500px] px-4 py-6 lg:px-8">
 <aside className="sdk-policy-sidebar"><nav className="sdk-events-panel" aria-label="Terms of use contents"><header className="sdk-events-panel-header"><BookOpen/><h2>Contents</h2></header><ol>{sections.map((s,i)=><li key={s.title}><a href={'#terms-'+(i+1)}><span>{i+1}.</span>{s.title}</a></li>)}</ol></nav></aside>
 <main className="sdk-events-panel sdk-policy-document">
 <header className="sdk-events-panel-header"><FileText/><h2>Scotland Deaf Karting (SDK)</h2></header>
 <div className="sdk-policy-body">
 <div className="sdk-policy-meta"><div><span>Version</span><strong>1.0</strong></div><div><span>Last updated</span><strong>To be confirmed</strong></div></div>
 <p className="sdk-policy-draft">Draft — pending confirmation of approval and last updated date.</p>
 {sections.map((s,i)=><section id={'terms-'+(i+1)} className="sdk-policy-section" key={s.title}><h2><span>{i+1}.</span> {s.title}</h2>{s.paragraphs.map(p=><p key={p}>{p}</p>)}{s.items&&<ul className="sdk-policy-clauses">{s.items.map(item=><li key={item}>{item}</li>)}</ul>}{i===12&&<div className="sdk-policy-contact"><strong>Scotland Deaf Karting (SDK)</strong><p>Contact email: To be confirmed.</p><Link href="/contact" className="sdk-event-text-button"><Mail className="h-4 w-4"/> Contact SDK</Link></div>}</section>)}
 <a className="sdk-event-text-button" href="#policy-top"><ArrowUp className="h-4 w-4"/> Back to top</a>
 </div></main></div></div>;
}
