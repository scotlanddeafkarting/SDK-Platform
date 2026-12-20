'use server';
import { headers } from 'next/headers';
import { verifyTurnstile } from '@/lib/turnstile';
import { z } from 'zod';
import { audit } from '@/lib/audit';
import { connectDb } from '@/lib/db';
import { sendSafeguardingAlert } from '@/lib/contact-alerts';
import { REPORTER_ROLES, SafeguardingReport, nextReference, type ReporterRole } from '@/lib/safeguarding';

export interface ReportState { ok: boolean; message: string; reference?: string; errors?: Record<string, string> }

const opt = (max: number) => z.string().trim().max(max).optional().transform((v) => v || undefined);

const input = z.object({
  reporterRole: z.enum(REPORTER_ROLES.map((r) => r.key) as [string, ...string[]], { message: 'Choose who you are.' }),
  involvesUnder18: z.enum(['yes', 'no', 'unsure'], { message: 'Tell us if a young person (under 18) is involved.' }),
  whatHappened: z.string().trim().min(10, 'Please describe the concern (10 characters or more).').max(4000, 'Please keep it under 4000 characters.'),
  concernAbout: opt(200),
  whenHappened: opt(100),
  whereHappened: opt(150),
  reporterName: opt(80),
  reporterEmail: z.string().trim().max(120).optional().transform((v) => v || undefined)
    .refine((v) => !v || z.string().email().safeParse(v).success, 'Enter a valid email address, or leave it empty.'),
  website: z.string().max(0).optional(), // spam trap
});

const hits = new Map<string, number[]>();
function allowed(key: string): boolean {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < 600_000);
  if (recent.length >= 3) return false;
  hits.set(key, [...recent, now]);
  return true;
}

export async function sendSafeguardingReport(_prev: ReportState, formData: FormData): Promise<ReportState> {
  const parsed = input.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const i of parsed.error.issues) errors[String(i.path[0] ?? 'form')] ??= i.message;
    return { ok: false, message: 'Please fix the highlighted fields.', errors };
  }
  if (parsed.data.website) return { ok: true, message: 'Thank you.' };
  const ip = (await headers()).get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'local';
  if (!allowed(ip)) return { ok: false, message: 'Too many reports from this connection. Please wait 10 minutes, or email the Safeguarding Lead directly.' };
  const human = await verifyTurnstile(formData.get('cf-turnstile-response'), ip, 'safeguarding');
  if (!human.ok)
    return { ok: false, message: 'The human check did not pass. Please complete it again, then send. If you cannot, contact the Safeguarding Lead directly. If someone is in danger now, call 999.' };
  try {
    await connectDb();
    const { website: _ignored, ...data } = parsed.data;
    const reference = await nextReference();
    const doc = await SafeguardingReport.create({ ...data, reporterRole: data.reporterRole as ReporterRole, reference });
    // Audit: reference only, never the content.
    await audit({ actorAccountId: null, action: 'safeguarding.report_received', targetId: String(doc._id), after: reference });
    const alert = await sendSafeguardingAlert(reference);
    if (alert) await SafeguardingReport.updateOne({ _id: doc._id }, { alertMessageId: alert.messageId, alertWebhookKey: alert.webhookKey }).catch(() => undefined);
    return { ok: true, reference, message: 'Your report has been sent securely to the SDK Safeguarding Lead.' };
  } catch (err) {
    console.error('[safeguarding] could not save report:', err instanceof Error ? err.message : 'unknown error');
    return { ok: false, message: 'Sorry, your report could not be sent. Please try again, or contact the Safeguarding Lead directly. If someone is in danger now, call 999.' };
  }
}
