'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/** Re-loads the page data every few seconds so new Discord messages appear (pauses when the tab is hidden). */
export function AutoRefresh({ seconds = 10 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const id = setInterval(() => { if (document.visibilityState === 'visible') router.refresh(); }, seconds * 1000);
    return () => clearInterval(id);
  }, [router, seconds]);
  return null;
}
