import 'server-only';
import { ENQUIRY_TOPICS, type EnquiryTopic } from '@/lib/enquiries';

/**
 * Discord staff alerts for new Contact form messages.
 * Privacy: the alert never contains the sender's name, contact details or message.
 * Staff read the message in the staff portal.
 */

// Which .env webhook each topic uses. Missing webhooks fall back to the Chairperson channel.
const WEBHOOK_ENV: Record<EnquiryTopic, string> = {
  chairperson: 'CONTACT_WEBHOOK_CHAIRPERSON',
  secretary: 'CONTACT_WEBHOOK_SECRETARY',
  membership: 'CONTACT_WEBHOOK_SECRETARY',
  other: 'CONTACT_WEBHOOK_SECRETARY',
  safeguarding: 'CONTACT_WEBHOOK_SAFEGUARDING',
  treasurer: 'CONTACT_WEBHOOK_GENERAL',
  events: 'CONTACT_WEBHOOK_GENERAL',
};

const WEBHOOK_PATTERN = /^https:\/\/(?:canary\.|ptb\.)?discord(?:app)?\.com\/api\/webhooks\/\d+\/[\w-]+$/;

function webhookUrl(key: string): string | null {
  if (!key.startsWith('CONTACT_WEBHOOK_')) return null;
  const url = process.env[key]?.trim();
  return url && WEBHOOK_PATTERN.test(url) ? url : null;
}

function webhookFor(topic: EnquiryTopic): { key: string; url: string } | null {
  for (const key of [WEBHOOK_ENV[topic], 'CONTACT_WEBHOOK_CHAIRPERSON']) {
    const url = webhookUrl(key);
    if (url) return { key, url };
  }
  return null;
}

/** Remove a previously posted alert from Discord. Best effort: never throws. */
export async function deleteContactAlert(webhookKey?: string, messageId?: string): Promise<void> {
  if (!webhookKey || !messageId || !/^\d{5,25}$/.test(messageId)) return;
  const url = webhookUrl(webhookKey);
  if (!url) return;
  try {
    const res = await fetch(`${url}/messages/${messageId}`, { method: 'DELETE', signal: AbortSignal.timeout(5000) });
    if (!res.ok && res.status !== 404) console.error(`[contact] Discord alert delete failed: HTTP ${res.status}`);
  } catch (err) {
    console.error('[contact] Discord alert delete failed:', err instanceof Error ? err.message : 'unknown error');
  }
}

/** Best effort: never throws, never blocks the visitor for more than 5 seconds. */
export async function sendContactAlert(topic: EnquiryTopic): Promise<{ webhookKey: string; messageId: string } | null> {
  const hook = webhookFor(topic);
  if (!hook) return null;
  const to = ENQUIRY_TOPICS.find((t) => t.key === topic)?.to ?? 'SDK staff';
  const portal = `${(process.env.APP_URL ?? 'http://localhost:3000').replace(/\/$/, '')}/staff`;
  try {
    const res = await fetch(`${hook.url}?wait=true`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'SDK Website',
        allowed_mentions: { parse: [] },
        embeds: [{
          title: `📩 ${to} — you have a new message`,
          description: `Please check the staff portal.\n[Open Staff Portal](${portal})`,
          color: 0x0065bd,
          timestamp: new Date().toISOString(),
        }],
      }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) { console.error(`[contact] Discord alert failed: HTTP ${res.status}`); return null; }
    const body = (await res.json()) as { id?: string };
    return body.id ? { webhookKey: hook.key, messageId: body.id } : null;
  } catch (err) {
    console.error('[contact] Discord alert failed:', err instanceof Error ? err.message : 'unknown error');
    return null;
  }
}

/** Safeguarding report alert → safeguarding channel only (falls back to Chairperson = Deputy). No details. */
export async function sendSafeguardingAlert(reference: string): Promise<{ webhookKey: string; messageId: string } | null> {
  const hook = webhookFor('safeguarding');
  if (!hook) return null;
  const portal = `${(process.env.APP_URL ?? 'http://localhost:3000').replace(/\/$/, '')}/staff/safeguarding`;
  try {
    const res = await fetch(`${hook.url}?wait=true`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'SDK Website',
        allowed_mentions: { parse: [] },
        embeds: [{
          title: '🛡️ Safeguarding — new report received',
          description: `Reference **${reference}**. Please check the staff portal as soon as possible.\n[Open Safeguarding Reports](${portal})`,
          color: 0xdc2626,
          timestamp: new Date().toISOString(),
        }],
      }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) { console.error(`[safeguarding] Discord alert failed: HTTP ${res.status}`); return null; }
    const body = (await res.json()) as { id?: string };
    return body.id ? { webhookKey: hook.key, messageId: body.id } : null;
  } catch (err) {
    console.error('[safeguarding] Discord alert failed:', err instanceof Error ? err.message : 'unknown error');
    return null;
  }
}
