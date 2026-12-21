import Link from 'next/link';
import { ShieldCheck, BookOpen, ArrowUp, Mail } from 'lucide-react';
import { HeroTitle } from './HeroTitle';
import { SaltireHero } from './SaltireHero';

const sections = [
 {title:'Introduction',paragraphs:[
 '1.1 Scotland Deaf Karting (SDK) respects your privacy and is committed to protecting your personal information.',
 '1.2 This Privacy Policy explains how SDK collects, uses, stores, shares and protects personal information when you access our website, register as a member, participate in events or use our digital services.']},
 {title:'Scope',paragraphs:['2.1 This policy applies to:'],items:['(a) The SDK public website.','(b) The SDK Member Portal.','(c) The SDK Staff Portal.','(d) Online membership and event registration.','(e) Connected services, including authorised Discord integrations.','(f) Communications between SDK and its members, volunteers and website visitors.']},
 {title:'Information we collect',paragraphs:['3.1 Depending on the services you use, SDK may collect:'],items:['Full name and date of birth.','Email address, telephone number and postal address.','Membership information and identification number.','Emergency contact and parent or guardian information.','Relevant medical and accessibility information.','Driver profiles, race results and lap times.','Photographs and video recordings.','Account information and authentication identifiers.','IP addresses, device information and security logs.','Payment and transaction records.'],after:['3.2 SDK will only collect information reasonably necessary for its legitimate activities.'],bullets:true},
 {title:'How we use your information',paragraphs:['4.1 Personal information may be used to:'],items:['(a) Process membership applications and renewals.','(b) Manage karting events and championships.','(c) Maintain driver statistics and championship standings.','(d) Provide accessible communication and reasonable adjustments.','(e) Protect the safety and welfare of participants.','(f) Manage website accounts and permissions.','(g) Investigate complaints, misconduct and safeguarding concerns.','(h) Comply with legal, regulatory and insurance obligations.']},
 {title:'Lawful basis for processing',paragraphs:['5.1 SDK processes personal information using an appropriate lawful basis, which may include contractual necessity, legal obligations, legitimate interests, consent or vital interests.','5.2 Medical information and other special-category personal information will only be processed where an appropriate additional legal condition applies.']},
 {title:'Public and private information',paragraphs:['6.1 SDK may publish appropriate competition results, driver names, championship standings and approved media where there is a lawful basis to do so.','6.2 Member-only statistics and restricted information will be accessible only to authorised users.','6.3 Medical information, emergency contact details, private addresses and confidential safeguarding records will not be made publicly available.']},
 {title:'Sharing information',paragraphs:['7.1 SDK may share necessary information with authorised service providers, karting circuits, insurers, payment providers and relevant authorities where appropriate and lawful.','7.2 SDK does not sell personal information.','7.3 Where information is transferred outside the United Kingdom, SDK will apply appropriate legal safeguards.']},
 {title:'Data security',paragraphs:['8.1 SDK will take reasonable technical and organisational measures to protect personal information against unauthorised access, loss, misuse or disclosure.','8.2 Access to restricted information will be limited according to authorised roles and responsibilities.']},
 {title:'Data retention',paragraphs:['9.1 Personal information will only be retained for as long as necessary for its original purpose or to satisfy applicable legal, safeguarding, insurance and financial obligations.']},
 {title:"Children's privacy",paragraphs:['10.1 SDK recognises the importance of protecting children and young people.','10.2 Additional safeguards will apply to information relating to members under the age of 18, including appropriate parent or guardian involvement.']},
 {title:'Your rights',paragraphs:['11.1 Subject to applicable legislation, you may have the right to:'],items:['(a) Access your personal information.','(b) Request correction of inaccurate information.','(c) Request deletion of information.','(d) Restrict or object to processing.','(e) Request data portability.','(f) Withdraw consent where processing relies on consent.',"(g) Complain to the Information Commissioner's Office."]},
 {title:'Third-party services',paragraphs:['12.1 SDK may use external hosting, authentication, communication, payment and database services.','12.2 Details of relevant service providers and their privacy policies will be made available where appropriate.','12.3 If you agree, SDK uses Vercel Web Analytics and Vercel Speed Insights to count visits and measure page speed on public pages. They are not used in the Member Portal or Staff Portal, or on the sign-in and safeguarding pages. See our Cookie Policy for details.']},
 {title:'Changes to this policy',paragraphs:['13.1 SDK may update this Privacy Policy to reflect changes in legislation, technology or organisational activities.']},
 {title:'Contact information',paragraphs:['For privacy enquiries or requests concerning your personal information, please contact:']}
];

export function PrivacyPolicy(){
 return <div id="policy-top" className="sdk-privacy-page bg-[#040a18] text-white">
 <section className="sdk-stats-hero relative isolate overflow-hidden border-b border-saltire/60">
 <SaltireHero/><span className="sdk-stats-shade absolute inset-0" aria-hidden="true"/><span className="sdk-tartan-corner" aria-hidden="true"/>
 <div className="sdk-stats-hero-copy relative z-[2] mx-auto max-w-[1500px] px-6 py-6 lg:px-12">
 <p className="text-sm font-bold uppercase tracking-widest text-sky-400">Scotland Deaf Karting · Legal</p>
 <HeroTitle className="font-display font-black uppercase italic">Website <span className="text-sky-400">Privacy Policy</span></HeroTitle>
 <p className="text-white/85">How SDK handles and protects your personal information.</p>
 </div></section>
 <div className="sdk-policy-layout mx-auto max-w-[1500px] px-4 py-6 lg:px-8">
 <aside className="sdk-policy-sidebar"><nav className="sdk-events-panel" aria-label="Privacy policy contents"><header className="sdk-events-panel-header"><BookOpen/><h2>Contents</h2></header><ol>{sections.map((s,i)=><li key={s.title}><a href={'#privacy-'+(i+1)}><span>{i+1}.</span>{s.title}</a></li>)}</ol></nav></aside>
 <main className="sdk-events-panel sdk-policy-document">
 <header className="sdk-events-panel-header"><ShieldCheck/><h2>Scotland Deaf Karting (SDK)</h2></header>
 <div className="sdk-policy-body">
 <div className="sdk-policy-meta"><div><span>Version</span><strong>1.0</strong></div><div><span>Last updated</span><strong>To be confirmed</strong></div><div><span>Effective from</span><strong>To be confirmed</strong></div></div>
 <p className="sdk-policy-draft">Draft — pending confirmation of approval and effective date.</p>
 {sections.map((s,i)=><section id={'privacy-'+(i+1)} className="sdk-policy-section" key={s.title}><h2><span>{i+1}.</span> {s.title}</h2>{s.paragraphs.map(p=><p key={p}>{p}</p>)}{s.items&&<ul className={s.bullets?'sdk-policy-bullets':'sdk-policy-clauses'}>{s.items.map(item=><li key={item}>{item}</li>)}</ul>}{s.after?.map(p=><p key={p}>{p}</p>)}{i===13&&<div className="sdk-policy-contact"><strong>Scotland Deaf Karting (SDK)</strong><p>Privacy contact email: To be confirmed.</p><p>Website address: To be confirmed.</p><Link href="/contact" className="sdk-event-text-button"><Mail className="h-4 w-4"/> Contact SDK</Link><p>Information Commissioner's Office: <a href="https://ico.org.uk" target="_blank" rel="noopener noreferrer">https://ico.org.uk</a></p></div>}</section>)}
 <a className="sdk-event-text-button" href="#policy-top"><ArrowUp className="h-4 w-4"/> Back to top</a>
 </div></main></div></div>;
}
