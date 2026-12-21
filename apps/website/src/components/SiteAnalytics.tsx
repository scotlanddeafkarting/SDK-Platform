'use client';

import { Analytics } from '@vercel/analytics/next';
import { SpeedInsights } from '@vercel/speed-insights/next';
import { countedUrl } from '@/lib/analytics-filter';
import { choiceFrom } from '@/lib/cookie-choice';

/**
 * Runs in the browser before anything is sent to Vercel. Sends nothing when the visitor has not agreed
 * (also right after they change their mind) or has moved on to the portal.
 */
function onlyAgreedPublicPages<T extends { url: string }>(event: T): T | null {
  const url = choiceFrom(document.cookie) === 'analytics' ? countedUrl(event.url) : null;
  return url ? { ...event, url } : null;
}

/** Visitor counts and page speed for the public website. Loaded by CookieConsent after the visitor agrees. */
export function SiteAnalytics() {
  return (
    <>
      <Analytics beforeSend={onlyAgreedPublicPages} />
      <SpeedInsights beforeSend={onlyAgreedPublicPages} />
    </>
  );
}
