'use client';
import { useEffect, useRef } from 'react';

/*
 * Cloudflare Turnstile "Are you human?" check (managed mode: usually passes by itself,
 * at most one tick box; no puzzles and no audio). Adds a hidden "cf-turnstile-response"
 * field to the surrounding <form>. Without a site key (local development) it shows nothing.
 */
type TurnstileApi = { render: (el: HTMLElement, opts: Record<string, unknown>) => string; remove: (id: string) => void };
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
let scriptPromise: Promise<void> | null = null;

function loadScript() {
  if (window.turnstile) return Promise.resolve();
  scriptPromise ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = SCRIPT_SRC;
    s.async = true;
    s.defer = true;
    s.onload = () => resolve();
    s.onerror = () => {
      scriptPromise = null;
      reject(new Error('Turnstile script failed to load'));
    };
    document.head.appendChild(s);
  });
  return scriptPromise;
}

interface Props {
  /** Must match the action checked on the server. */
  action: string;
  /** true when passed, false when not yet / expired / failed. */
  onStatusChange: (passed: boolean) => void;
  /** A message for the visitor when the check can't load. */
  onError?: (message: string) => void;
  /** Change this to get a fresh check (e.g. after a failed send). */
  resetKey?: unknown;
}

export function Turnstile({ action, onStatusChange, onError, resetKey }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  const cb = useRef({ onStatusChange, onError });
  useEffect(() => {
    cb.current = { onStatusChange, onError };
  });

  useEffect(() => {
    if (!siteKey) {
      cb.current.onStatusChange(true);
      return;
    }
    cb.current.onStatusChange(false);
    let id: string | undefined;
    let cancelled = false;
    loadScript()
      .then(() => {
        if (cancelled || !ref.current || !window.turnstile) return;
        id = window.turnstile.render(ref.current, {
          sitekey: siteKey,
          action,
          theme: 'dark',
          size: 'flexible',
          language: 'en-GB',
          appearance: 'always',
          callback: () => cb.current.onStatusChange(true),
          'expired-callback': () => cb.current.onStatusChange(false),
          'timeout-callback': () => cb.current.onStatusChange(false),
          'error-callback': () => {
            cb.current.onStatusChange(false);
            cb.current.onError?.("The human check couldn't load. Please refresh the page and try again.");
            return true;
          },
        });
      })
      .catch(() => {
        cb.current.onStatusChange(false);
        cb.current.onError?.("The human check couldn't load. Check your connection or ad blocker, then refresh the page.");
      });
    return () => {
      cancelled = true;
      if (id && window.turnstile) window.turnstile.remove(id);
    };
  }, [siteKey, action, resetKey]);

  if (!siteKey) return null;
  return (
    <div>
      <p className="mb-1 text-sm font-semibold">Human check</p>
      <div ref={ref} className="min-h-[65px]" />
    </div>
  );
}
