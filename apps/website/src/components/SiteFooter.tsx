import Image from 'next/image';
import Link from 'next/link';
import { CookieSettingsButton } from './CookieSettingsButton';
import { CopyrightYear } from './CopyrightYear';
import { DiscordIcon, FacebookIcon, InstagramIcon, YouTubeIcon } from './icons';

export const LEGAL_LINKS = [
  { href: '/legal/terms', label: 'Terms of Use' },
  { href: '/legal/privacy', label: 'Privacy Policy' },
  { href: '/legal/cookies', label: 'Cookie Policy' },
  { href: '/legal/accessibility', label: 'Accessibility' },
  { href: '/legal/code-of-conduct', label: 'Code of Conduct' },
  { href: '/safeguarding', label: 'Safeguarding' },
  { href: '/legal/copyright', label: 'Copyright Notice' },
];
const QUICK_LINKS = [
  {href:'/',label:'Home'},
  {href:'/about',label:'About SDK'},
  {href:'/team',label:'Team'},
  {href:'/stats',label:'Stats'},
  {href:'/events',label:'Events'},
  {href:'/news',label:'News'},
  {href:'/membership',label:'Membership'},
  {href:'/contact',label:'Contact'},
];
// Existing platform links retained until official SDK profiles are confirmed.
const SOCIAL = [
  { href: process.env.DISCORD_INVITE_URL || 'https://discord.com', label: 'Discord', Icon: DiscordIcon },
  { href: 'https://www.instagram.com', label: 'Instagram', Icon: InstagramIcon },
  { href: 'https://www.youtube.com', label: 'YouTube', Icon: YouTubeIcon },
  { href: 'https://www.facebook.com', label: 'Facebook', Icon: FacebookIcon },
];

export function SiteFooter() {
  return (
    <footer className="sdk-footer sdk-footer-columns relative overflow-hidden text-white/85">
      <span className="sdk-footer-saltire" aria-hidden="true"/>
      <span className="sdk-footer-speedline" aria-hidden="true"/>
      <div className="sdk-footer-inner relative mx-auto">
        <div className="sdk-footer-brand">
          <Link href="/" aria-label="Scotland Deaf Karting home"><Image src="/brand/sdk-logo-secondary.png" alt="Scotland Deaf Karting (SDK)" width={1472} height={1048} className="sdk-footer-logo" unoptimized /></Link>
          <p className="sdk-footer-motto font-display font-bold italic">Drive <span>•</span> Communicate <span>•</span> Belong.</p>
          <div className="sdk-footer-heading-line" aria-hidden="true"/>
          <div className="sdk-footer-credit">
            <p>© <CopyrightYear /> Scotland Deaf Karting (SDK).<br/>All rights reserved.</p>
            <p className="mt-3">Designed &amp; Developed by<br/>
              <a href="https://revcreativedeveloper.com" target="_blank" rel="noopener noreferrer" className="font-bold text-white hover:underline"><span>REV</span> Creative Developer.</a>
            </p>
          </div>
          <ul className="sdk-footer-social">
            {SOCIAL.map(({ href, label, Icon }) => <li key={label}><a href={href} target="_blank" rel="noopener noreferrer" aria-label={label}><Icon /></a></li>)}
          </ul>
        </div>
        <nav className="sdk-footer-column" aria-label="Quick links">
          <h2 className="font-display">Quick Links</h2><div className="sdk-footer-heading-line" aria-hidden="true"/>
          <ul>{QUICK_LINKS.map(l=><li key={l.href}><Link href={l.href}>{l.label}</Link></li>)}</ul>
        </nav>
        <nav className="sdk-footer-column" aria-label="Legal information">
          <h2 className="font-display">Legal Info</h2><div className="sdk-footer-heading-line" aria-hidden="true"/>
          <ul>{LEGAL_LINKS.map(l=><li key={l.href}><Link href={l.href}>{l.label}</Link></li>)}<li><CookieSettingsButton className="cursor-pointer hover:underline"/></li></ul>
        </nav>
      </div>
    </footer>
  );
}
