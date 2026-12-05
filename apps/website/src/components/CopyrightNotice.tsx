import Link from 'next/link';
import { Copyright, BookOpen, ArrowUp, Mail } from 'lucide-react';
import { HeroTitle } from './HeroTitle';
import { SaltireHero } from './SaltireHero';
import { CopyrightYear } from './CopyrightYear';

const sections: {title:string; paragraphs:string[]; items?:string[]}[] = [
 {title:'Introduction',paragraphs:['1.1 This Copyright Notice explains the ownership and permitted use of content made available through the Scotland Deaf Karting (SDK) website and associated digital services.','1.2 All rights in material owned by SDK are reserved unless otherwise stated.']},
 {title:'Ownership of content',paragraphs:['2.1 Website content is owned by SDK, its respective creators or other rights holders, or is used under appropriate permission or licence.','2.2 Copyright ownership may vary according to the material and the applicable agreements.']},
 {title:'SDK branding and identity',paragraphs:['3.1 The SDK name, logos, graphics and visual identity must not be used in a manner that misrepresents affiliation, sponsorship or endorsement.','3.2 Permission should be obtained from SDK before using its branding for merchandise, commercial promotions or independent publications.']},
 {title:'Permitted use',paragraphs:['4.1 Visitors may access the website and share links to publicly available pages.','4.2 Personal, non-commercial use of SDK-owned public material is permitted where it is not altered misleadingly and appropriate acknowledgement is provided, subject to any specific restrictions.','4.3 Nothing in this notice restricts uses permitted by applicable law or the terms of an applicable licence.']},
 {title:'Restricted use',paragraphs:['5.1 Unless authorised by the relevant rights holder or permitted by law, users must not:'],items:['(a) Reproduce or sell protected content for commercial purposes.','(b) Remove copyright notices or misrepresent authorship.','(c) Alter branding in a manner that implies unauthorised endorsement.','(d) Republish restricted Member or Staff Portal content.','(e) Use SDK material in a misleading or unlawful manner.']},
 {title:'Photographs, videos and historical material',paragraphs:['6.1 Photographs, videos, historical logos and archive material may belong to individual contributors, photographers or other organisations.','6.2 Publication on the SDK website does not transfer ownership or grant unrestricted permission to reuse such material.','6.3 Additional privacy and safeguarding restrictions may apply to images or recordings involving children and young people.']},
 {title:'Race results and statistics',paragraphs:['7.1 Published race results, championship tables and statistical displays may contain information supplied by SDK, karting circuits or other authorised sources.','7.2 Restricted driver information must not be obtained or redistributed without authorisation. Rights in factual data, original presentation and databases may differ.']},
 {title:'Third-party intellectual property',paragraphs:['8.1 Third-party names, logos, software, photographs and other protected material remain subject to the rights and licences of their respective owners.','8.2 References to third-party services or organisations do not by themselves imply sponsorship or endorsement.']},
 {title:'Website design and development',paragraphs:['9.1 The website is designed and developed voluntarily by REV Creative Developer for Scotland Deaf Karting (SDK).','9.2 Scotland Deaf Karting (SDK) shall own the copyright to the original website source code, branding, graphics and designs created specifically for SDK and assigned to it by REV Creative Developer.','9.3 REV Creative Developer shall receive appropriate recognition for its design and development contributions without retaining ownership of the copyright assigned to SDK.','9.4 Third-party software, libraries and licensed materials remain subject to their respective ownership rights and licensing agreements.','9.5 REV Creative Developer does not own Scotland Deaf Karting as an organisation.']},
 {title:'Permissions and copyright concerns',paragraphs:['10.1 Requests to reproduce protected SDK material should be directed to SDK.','10.2 Anyone who believes their rights have been infringed may contact SDK with the relevant page address, details of the material and evidence of their rights. SDK will review the concern and take appropriate action.']},
 {title:'Changes to this notice',paragraphs:['11.1 SDK may update this notice to reflect changes to website content, permissions or organisational arrangements.']},
 {title:'Contact',paragraphs:['For copyright enquiries, permissions or concerns, please contact Scotland Deaf Karting (SDK).']}
];

export function CopyrightNotice(){
 return <div id="policy-top" className="sdk-privacy-page bg-[#040a18] text-white">
 <section className="sdk-stats-hero relative isolate overflow-hidden border-b border-saltire/60">
 <SaltireHero/><span className="sdk-stats-shade absolute inset-0" aria-hidden="true"/><span className="sdk-tartan-corner" aria-hidden="true"/>
 <div className="sdk-stats-hero-copy relative z-[2] mx-auto max-w-[1500px] px-6 py-6 lg:px-12">
 <p className="text-sm font-bold uppercase tracking-widest text-sky-400">Scotland Deaf Karting · Legal</p>
 <HeroTitle className="font-display font-black uppercase italic"><span className="text-sky-400">Copyright</span> Notice</HeroTitle>
 <p className="text-white/85">Intellectual property, branding, content ownership and permissions.</p>
 </div></section>
 <div className="sdk-policy-layout mx-auto max-w-[1500px] px-4 py-6 lg:px-8">
 <aside className="sdk-policy-sidebar"><nav className="sdk-events-panel" aria-label="Copyright notice contents"><header className="sdk-events-panel-header"><BookOpen/><h2>Contents</h2></header><ol>{sections.map((s,i)=><li key={s.title}><a href={'#copyright-'+(i+1)}><span>{i+1}.</span>{s.title}</a></li>)}</ol></nav></aside>
 <main className="sdk-events-panel sdk-policy-document">
 <header className="sdk-events-panel-header"><Copyright/><h2>Scotland Deaf Karting (SDK)</h2></header>
 <div className="sdk-policy-body">

 <div className="sdk-policy-contact"><strong>© <CopyrightYear/> Scotland Deaf Karting (SDK). All rights reserved in SDK-owned material.</strong><p>Designed &amp; developed by <a href="https://revcreativedeveloper.com" target="_blank" rel="noopener noreferrer">REV Creative Developer</a>.</p></div>
 {sections.map((s,i)=><section id={'copyright-'+(i+1)} className="sdk-policy-section" key={s.title}><h2><span>{i+1}.</span> {s.title}</h2>{s.paragraphs.map(p=><p key={p}>{p}</p>)}{s.items&&<ul className="sdk-policy-clauses">{s.items.map(item=><li key={item}>{item}</li>)}</ul>}{i===11&&<div className="sdk-policy-contact"><strong>Scotland Deaf Karting (SDK)</strong><p>Contact email: To be confirmed.</p><Link href="/contact" className="sdk-event-text-button"><Mail className="h-4 w-4"/> Contact SDK</Link><p>See also our <Link href="/legal/terms">Terms of Use</Link> and <Link href="/legal/privacy">Privacy Policy</Link>.</p></div>}</section>)}
 <a className="sdk-event-text-button" href="#policy-top"><ArrowUp className="h-4 w-4"/> Back to top</a>
 </div></main></div></div>;
}
