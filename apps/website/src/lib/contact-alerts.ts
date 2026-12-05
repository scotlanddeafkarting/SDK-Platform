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

function webhookFor(topic: EnquiryTopic): string | null {
  for (const key of [WEBHOOK_ENV[topic], 'CONTACT_WEBHOOK_CHAIRPERSON']) {
    const url = process.env[key]?.trim();
    if (url && WEBHOOK_PATTERN.test(url)) return url;
  }
  return null;
}

/** Best effort: never throws, never blocks the visitor for more than 5 seconds. */
export async function sendContactAlert(topic: EnquiryTopic): Promise<void> {
  const url = webhookFor(topic);
  if (!url) return;
  const to = ENQUIRY_TOPICS.find((t) => t.key === topic)?.to ?? 'SDK staff';
  const portal = `${(process.env.APP_URL ?? 'http://localhost:3000').replace(/\/$/, '')}/staff`;
  try {
    const res = await fetch(url, {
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
    if (!res.ok) console.error(`[contact] Discord alert failed: HTTP ${res.status}`);
  } catch (err) {
    console.error('[contact] Discord alert failed:', err instanceof Error ? err.message : 'unknown error');
  }
}
