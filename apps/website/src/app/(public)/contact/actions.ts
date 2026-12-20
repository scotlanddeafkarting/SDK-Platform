'use server';
import { headers } from 'next/headers';
import { z } from 'zod';
import { connectDb } from '@/lib/db';
import { ENQUIRY_TOPICS, Enquiry, type EnquiryTopic } from '@/lib/enquiries';
import { sendContactAlert } from '@/lib/contact-alerts';
import { verifyTurnstile } from '@/lib/turnstile';

export interface ContactState { ok: boolean; message: string; errors?: Record<string, string> }

const input = z
  .object({
    topic: z.enum(ENQUIRY_TOPICS.map((t) => t.key) as [string, ...string[]], { message: 'Choose who your message is for.' }),
    name: z.string().trim().min(2, 'Enter your name.').max(80),
    replyMethod: z.enum(['email', 'whatsapp'], { message: 'Choose how we should reply.' }).default('email'),
    phone: z.string().trim().max(20).optional().transform((v) => (v ? v.replace(/[\s()-]/g, '') : undefined)),
    replyTo: z.string().trim().min(2, 'Enter your email address.').max(120),
    message: z.string().trim().min(10, 'Your message is too short (10 characters or more).').max(2000, 'Your message is too long (2000 characters maximum).'),
    website: z.string().max(0).optional(), // hidden spam trap — people never fill it in
  })
  .refine((d) => z.string().email().safeParse(d.replyTo).success, { path: ['replyTo'], message: 'Enter a valid email address.' })
  .refine((d) => d.replyMethod === 'email' || /^(?:\+44|0)7\d{9}$/.test(d.phone ?? ''), { path: ['phone'], message: 'Enter a UK mobile number, for example 07700 900123.' });

// Simple in-memory limit: 5 messages per address per 10 minutes.
const hits = new Map<string, number[]>();
function allowed(key: string): boolean {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < 600_000);
  if (recent.length >= 5) return false;
  hits.set(key, [...recent, now]);
  return true;
}

export async function sendEnquiry(_prev: ContactState, formData: FormData): Promise<ContactState> {
  const parsed = input.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const i of parsed.error.issues) errors[String(i.path[0] ?? 'form')] ??= i.message;
    return { ok: false, message: 'Please fix the highlighted fields.', errors };
  }
  if (parsed.data.website) return { ok: true, message: 'Thank you. Your message has been sent.' };
  const ip = (await headers()).get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'local';
  if (!allowed(ip)) return { ok: false, message: 'Too many messages. Please wait 10 minutes and try again.' };
  const human = await verifyTurnstile(formData.get('cf-turnstile-response'), ip, 'contact');
  if (!human.ok) return { ok: false, message: 'The human check did not pass. Please complete it again, then send.' };
  try {
    await connectDb();
    const { website: _ignored, ...rest } = parsed.data;
    // Only keep the phone number if they asked for a text or WhatsApp reply (data minimisation).
    const data = { ...rest, phone: rest.replyMethod === 'email' ? undefined : rest.phone };
    const doc = await Enquiry.create({ ...data, topic: data.topic as EnquiryTopic });
    const alert = await sendContactAlert(data.topic as EnquiryTopic);
    if (alert) await Enquiry.updateOne({ _id: doc._id }, { alertMessageId: alert.messageId, alertWebhookKey: alert.webhookKey }).catch(() => undefined);
    return { ok: true, message: 'Thank you. Your message has been sent to SDK. We will reply in writing.' };
  } catch (err) {
    console.error('[contact] could not save enquiry:', err);
    return { ok: false, message: 'Sorry, your message could not be sent right now. Please try again later.' };
  }
}
