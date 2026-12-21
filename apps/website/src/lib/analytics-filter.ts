/**
 * What Vercel Web Analytics and Speed Insights may record: these public pages only.
 * Staff, Member Portal, sign-in and safeguarding addresses are never sent, because they can hold
 * names, receipt numbers or case numbers. A new public page is not counted until it is added here.
 */
const COUNTED = ['/', '/about', '/team', '/stats', '/events', '/news', '/membership', '/gallery', '/contact'];

/** The address to send, without ?search and #anchor. null = send nothing. */
export function countedUrl(url: string): string | null {
  try {
    const { origin, pathname } = new URL(url);
    const path = pathname.replace(/\/+$/, '') || '/';
    return COUNTED.includes(path) || /^\/legal\/[a-z-]+$/.test(path) ? origin + path : null;
  } catch {
    return null;
  }
}
