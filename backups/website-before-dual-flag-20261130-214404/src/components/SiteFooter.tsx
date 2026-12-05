import Image from 'next/image';
import Link from 'next/link';
import { CopyrightYear } from './CopyrightYear';
import { DiscordIcon, FacebookIcon, InstagramIcon, YouTubeIcon } from './icons';

export const LEGAL_LINKS = [
  { href: '/legal/terms', label: 'Terms of Use' },
  { href: '/legal/privacy', label: 'Privacy Policy' },
  { href: '/legal/cookies', label: 'Cookie Policy' },
  { href: '/legal/accessibility', label: 'Accessibility' },
  { href: '/legal/code-of-conduct', label: 'Code of Conduct' },
  { href: '/legal/copyright', label: 'Copyright' },
];

// TODO: replace with SDK's official social media addresses once confirmed.
const SOCIAL = [
  { href: 'https://discord.com', label: 'Discord', Icon: DiscordIcon },
  { href: 'https://www.instagram.com', label: 'Instagram', Icon: InstagramIcon },
  { href: 'https://www.youtube.com', label: 'YouTube', Icon: YouTubeIcon },
  { href: 'https://www.facebook.com', label: 'Facebook', Icon: FacebookIcon },
];

export function SiteFooter() {
  return (
    <footer className="sdk-footer relative overflow-hidden border-t border-saltire/50 bg-[#030814] text-white/85 shadow-[0_-1px_18px_rgba(0,101,189,0.3)]">
      <div className="sdk-footer-inner relative mx-auto">
        <Image src="/brand/sdk-logo-secondary.png" alt="Scotland Deaf Karting (SDK)" width={1472} height={1048} className="sdk-footer-logo" unoptimized />
        <div className="sdk-footer-credit text-sm">
          <p>© <CopyrightYear /> Scotland Deaf Karting (SDK). All rights reserved.</p>
          <p className="mt-1">Designed &amp; Developed by{' '}
            <a href="https://revcreativedeveloper.com" target="_blank" rel="noopener noreferrer" className="font-bold text-white hover:text-saltire-light hover:underline">REV Creative Developer</a>.
          </p>
        </div>
        <nav aria-label="Legal" className="sdk-footer-legal">
          <ul className="sdk-footer-links text-sm">
            {LEGAL_LINKS.map((l) => <li key={l.href}><Link href={l.href} className="hover:text-white hover:underline">{l.label}</Link></li>)}
          </ul>
        </nav>
        <ul className="sdk-footer-social flex gap-2">
          {SOCIAL.map(({ href, label, Icon }) => (
            <li key={label}>
              <a href={href} target="_blank" rel="noopener noreferrer" aria-label={`SDK on ${label}`} className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-white/80 hover:border-saltire-light hover:bg-saltire hover:text-white">
                <Icon />
              </a>
            </li>
          ))}
        </ul>
      </div>
    </footer>
  );
}
