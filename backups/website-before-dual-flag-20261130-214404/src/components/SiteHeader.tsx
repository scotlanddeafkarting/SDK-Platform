import Image from 'next/image';
import { UserRound } from 'lucide-react';
import Link from 'next/link';
import { getCurrentUserSafe } from '@/lib/auth/safe-user';
import { DiscordIcon } from './icons';
import { NavLinks } from './NavLinks';
import { MobileNav } from './MobileNav';

export const NAV = [
  { href: '/', label: 'Home' },
  { href: '/about', label: 'About SDK' },
  { href: '/team', label: 'Team' },
  { href: '/stats', label: 'Stats' },
  { href: '/events', label: 'Events' },
  { href: '/news', label: 'News' },
  { href: '/contact', label: 'Contact' },
];

export async function SiteHeader() {
  const user = await getCurrentUserSafe();
  const account = user ? (
    <Link href={user.isStaff ? '/staff' : '/portal'} className="inline-flex items-center gap-2 rounded-md bg-saltire px-5 py-2.5 font-semibold text-white shadow-[0_0_20px_rgba(0,101,189,0.6)] hover:bg-saltire-light">
      <UserRound className="h-5 w-5" aria-hidden="true" /> My Portal
    </Link>
  ) : (
    <a href="/api/auth/discord" className="inline-flex items-center gap-2 rounded-md bg-[#5865F2] px-5 py-2.5 font-semibold text-white shadow-[0_0_20px_rgba(88,101,242,0.5)] hover:bg-[#4752c4]">
      <DiscordIcon /> Sign in
    </a>
  );

  return (
    <header className="sdk-header sticky top-0 z-50 border-b border-saltire/50 bg-black/95 text-white shadow-[0_1px_18px_rgba(0,101,189,0.35)] backdrop-blur">
      <div className="mx-auto flex max-w-[1500px] items-center justify-between gap-4 px-4 py-3 lg:px-8">
        <Link href="/" className="shrink-0" aria-label="Scotland Deaf Karting — home">
          <Image src="/brand/sdk-logo-primary-outline.png" alt="Scotland Deaf Karting" width={1904} height={609} className="h-14 w-auto md:h-[72px]" priority />
        </Link>
        <nav aria-label="Main" className="hidden flex-1 justify-center border-x border-white/15 px-4 xl:flex">
          <NavLinks items={NAV} />
        </nav>
        <div className="flex items-center gap-2">
          {account}
          <MobileNav items={NAV} />
        </div>
      </div>
    </header>
  );
}
