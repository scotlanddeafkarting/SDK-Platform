import 'server-only';

/**
 * Cloudflare Turnstile ("Are you human?") check for public forms. Free, no puzzles, no audio.
 * Tokens are single-use and last 5 minutes. `action` must match the widget, so a token
 * from one form can't be reused on another.
 */
const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

function allowedHost(host: string): boolean {
  if (host === 'localhost' || host.endsWith('.vercel.app')) return true;
  try {
    return host === new URL(process.env.APP_URL ?? '').hostname; // the live domain, once SDK has one
  } catch {
    return false;
  }
}

export type TurnstileResult = { ok: true } | { ok: false; reason: string };

export async function verifyTurnstile(token: FormDataEntryValue | null, ip: string | undefined, action: string): Promise<TurnstileResult> {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (!secret) {
    // Local development without keys: allow. Never in production.
    if (process.env.NODE_ENV !== 'production') return { ok: true };
    console.error('[turnstile] TURNSTILE_SECRET_KEY is missing in production');
    return { ok: false, reason: 'not-configured' };
  }
  if (typeof token !== 'string' || !token || token.length > 2048) return { ok: false, reason: 'missing-token' };
  const body = new URLSearchParams({ secret, response: token });
  if (ip && ip !== 'local') body.set('remoteip', ip);
  try {
    const res = await fetch(VERIFY_URL, { method: 'POST', body, signal: AbortSignal.timeout(8000), cache: 'no-store' });
    const data = (await res.json()) as { success: boolean; hostname?: string; action?: string; 'error-codes'?: string[] };
    if (!data.success) return { ok: false, reason: (data['error-codes'] ?? []).join(',') || 'failed' };
    if (data.action !== action) return { ok: false, reason: 'wrong-action' };
    if (data.hostname && !allowedHost(data.hostname)) return { ok: false, reason: 'wrong-hostname' };
    return { ok: true };
  } catch (err) {
    console.error('[turnstile] verify request failed:', err instanceof Error ? err.message : err);
    return { ok: false, reason: 'network' };
  }
}
