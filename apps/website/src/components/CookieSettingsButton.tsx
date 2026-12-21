'use client';

import { COOKIE_SETTINGS_EVENT } from '@/lib/cookie-choice';

/** Opens the cookie choice again, so people can change their mind at any time. */
export function CookieSettingsButton({ className }: { className?: string }) {
  return (
    <button type="button" className={className} onClick={() => window.dispatchEvent(new Event(COOKIE_SETTINGS_EVENT))}>
      Cookie Settings
    </button>
  );
}
