'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Cookie } from 'lucide-react';
import { COOKIE_CHOICE, COOKIE_CHOICE_SECONDS, COOKIE_SETTINGS_EVENT, type CookieChoice } from '@/lib/cookie-choice';
import { SiteAnalytics } from './SiteAnalytics';

/** Cookie choice for the public website. Statistics load only after "Accept statistics". Both buttons look the same on purpose. */
export function CookieConsent({ saved, analyticsOn }: { saved: CookieChoice | null; analyticsOn: boolean }) {
  const [choice, setChoice] = useState(saved);
  const [open, setOpen] = useState(saved === null);
  const heading = useRef<HTMLHeadingElement>(null);
  const reopened = useRef(false);

  useEffect(() => {
    const show = () => {
      reopened.current = true;
      setOpen(true);
      heading.current?.focus();
    };
    window.addEventListener(COOKIE_SETTINGS_EVENT, show);
    return () => window.removeEventListener(COOKIE_SETTINGS_EVENT, show);
  }, []);
  // Opened from a "Cookie settings" button: move keyboard focus to the panel. Not on a first visit.
  useEffect(() => {
    if (open && reopened.current) heading.current?.focus();
  }, [open]);

  const choose = (next: CookieChoice) => {
    const secure = window.location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `${COOKIE_CHOICE}=${next}; Path=/; Max-Age=${COOKIE_CHOICE_SECONDS}; SameSite=Lax${secure}`;
    setChoice(next);
    setOpen(false);
  };
  const button = 'min-h-11 flex-1 whitespace-nowrap rounded-md border border-[#8fd0ff] bg-[#0b2f57] px-5 text-sm font-bold text-white hover:bg-saltire';

  return (
    <>
      {analyticsOn && choice === 'analytics' && <SiteAnalytics />}
      {open && (
        <section
          aria-labelledby="cookie-title"
          className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-4xl rounded-xl border-2 border-[#58b7ff] bg-[#071729] p-5 text-white shadow-2xl"
        >
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:gap-8">
            <div className="flex-1">
              <h2 id="cookie-title" ref={heading} tabIndex={-1} className="flex items-center gap-2 text-lg font-extrabold">
                <Cookie className="h-5 w-5 text-[#58b7ff]" aria-hidden="true" /> Your cookie choice
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-white/90">
                We use essential cookies to make this website work. Can we also count visits and page speed, to improve the website? We do not use advertising.{' '}
                <Link href="/legal/cookies" className="font-semibold text-[#8fd0ff] underline">
                  Cookie Policy
                </Link>
              </p>
              {choice && (
                <p className="mt-1.5 text-sm font-semibold">Your choice now: {choice === 'analytics' ? 'statistics accepted' : 'essential only'}.</p>
              )}
            </div>
            <div className="flex flex-col gap-2 sm:flex-row md:w-52 md:flex-col">
              <button type="button" className={button} onClick={() => choose('essential')}>
                Essential only
              </button>
              <button type="button" className={button} onClick={() => choose('analytics')}>
                Accept statistics
              </button>
            </div>
          </div>
        </section>
      )}
    </>
  );
}
