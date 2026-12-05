import { notFound } from 'next/navigation';
import { PrivacyPolicy } from '@/components/PrivacyPolicy';
import { TermsOfUse } from '@/components/TermsOfUse';
import { CookiePolicy } from '@/components/CookiePolicy';
import { CopyrightNotice } from '@/components/CopyrightNotice';
import { CopyrightYear } from '@/components/CopyrightYear';
import { PageHero } from '@/components/ui';

const PAGES: Record<string, { title: string; body: string }> = {
  privacy: { title: 'Privacy Policy', body: 'The SDK Privacy Policy is being prepared for approval by the Board of Trustees. It will explain what personal information SDK holds, why, and your rights under UK GDPR.' },
  terms: { title: 'Terms of Use', body: 'The Terms of Use for this website are being prepared for approval by the Board of Trustees.' },
  cookies: { title: 'Cookie Policy', body: 'This website uses only essential cookies: a secure sign-in cookie and a short-lived cookie used during Discord sign-in. No advertising or tracking cookies are used.' },
  accessibility: { title: 'Accessibility Statement', body: 'SDK aims to meet WCAG 2.2 AA. The site supports keyboard navigation, high contrast text, visible focus, reduced motion, and never relies on sound. A full statement will be published after accessibility testing.' },
  'code-of-conduct': { title: 'Code of Conduct', body: 'The approved SDK Code of Conduct will be published here.' },
  copyright: { title: 'Copyright Notice', body: 'All content, logos and branding on this website are owned by Scotland Deaf Karting (SDK). They may not be copied or reused without permission. Website designed and developed by REV Creative Developer for Scotland Deaf Karting. REV Creative Developer does not own or operate Scotland Deaf Karting.' },
};

export function generateStaticParams() {
  return Object.keys(PAGES).map((slug) => ({ slug }));
}

export default async function LegalPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (slug === 'privacy') return <PrivacyPolicy/>;
  if (slug === 'terms') return <TermsOfUse/>;
  if (slug === 'cookies') return <CookiePolicy/>;
  if (slug === 'copyright') return <CopyrightNotice/>;
  const page = PAGES[slug];
  if (!page) notFound();
  return (
    <>
      <PageHero eyebrow="Legal" title={page.title} />
      <section className="mx-auto max-w-3xl px-4 py-16 text-lg text-slate-700">
        <p>{page.body}</p>
        <p className="mt-8 text-sm text-slate-500">© <CopyrightYear /> Scotland Deaf Karting (SDK). All rights reserved.</p>
      </section>
    </>
  );
}
