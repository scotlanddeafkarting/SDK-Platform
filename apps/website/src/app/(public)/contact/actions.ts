'use server';
import { headers } from 'next/headers';
import { z } from 'zod';
import { connectDb } from '@/lib/db';
import { ENQUIRY_TOPICS, Enquiry, type EnquiryTopic } from '@/lib/enquiries';
import { sendContactAlert } from '@/lib/contact-alerts';

export interface ContactState { ok: boolean; message: string; errors?: Record<string, string> }

const input = z
  .object({
    topic: z.enum(ENQUIRY_TOPICS.map((t) => t.key) as [string, ...string[]], { message: 'Choose who your message is for.' }),
    name: z.string().trim().min(2, 'Enter your name.').max(80),
    replyMethod: z.enum(['email', 'discord'], { message: 'Choose how we should reply.' }),
    replyTo: z.string().trim().min(2, 'Enter your email address or Discord username.').max(120),
    message: z.string().trim().min(10, 'Your message is too short (10 characters or more).').max(2000, 'Your message is too long (2000 characters maximum).'),
    website: z.string().max(0).optional(), // hidden spam trap — people never fill it in
  })
  .refine((d) => d.replyMethod !== 'email' || z.string().email().safeParse(d.replyTo).success, { path: ['replyTo'], message: 'Enter a valid email address.' });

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
  try {
    await connectDb();
    const { website: _ignored, ...data } = parsed.data;
    await Enquiry.create({ ...data, topic: data.topic as EnquiryTopic });
    await sendContactAlert(data.topic as EnquiryTopic);
    return { ok: true, message: 'Thank you. Your message has been sent to SDK. We will reply in writing.' };
  } catch (err) {
    console.error('[contact] could not save enquiry:', err);
    return { ok: false, message: 'Sorry, your message could not be sent right now. Please try again later or ask in the SDK Discord.' };
  }
}
