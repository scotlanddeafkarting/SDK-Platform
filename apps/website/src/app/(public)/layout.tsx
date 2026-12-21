export const dynamic = 'force-dynamic';

import { cookies } from 'next/headers';
import { CookieConsent } from '@/components/CookieConsent';
import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';
import { COOKIE_CHOICE, parseChoice } from '@/lib/cookie-choice';

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const saved = parseChoice((await cookies()).get(COOKIE_CHOICE)?.value);
  return (
    <div className="sdk-public">
      <SiteHeader />
      <main id="main">{children}</main>
      <SiteFooter />
      <CookieConsent saved={saved} analyticsOn={process.env.NODE_ENV === 'production'} />
    </div>
  );
}
