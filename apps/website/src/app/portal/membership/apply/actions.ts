'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { requireUser } from '@/lib/auth/session';
import type { ApplicationForm, StepKey } from '@/lib/membership/form';
import { saveGuardianSignature, saveStep, startApplication, startRenewal, submitApplication } from '@/lib/membership/service';

/** Every action checks the signed-in person; the service checks the application belongs to them and can be changed. */

export async function startAction(form: FormData): Promise<void> {
  const user = await requireUser();
  const category = z.enum(['adult', 'junior']).parse(form.get('category'));
  await startApplication(user, category);
  redirect('/portal/membership/apply');
}

/** Renew: a new application prefilled from the last membership. */
export async function startRenewalAction(): Promise<void> {
  const user = await requireUser();
  try {
    await startRenewal(user);
  } catch (e) {
    if (e && typeof e === 'object' && 'digest' in e) throw e;
    redirect(`/portal/membership?error=${encodeURIComponent(e instanceof Error ? e.message : 'Could not start renewal')}`);
  }
  redirect('/portal/membership/apply');
}

const STEP = z.enum(['details', 'contacts', 'medical', 'rules', 'declaration', 'guardian']);

export async function saveStepAction(step: StepKey, form: ApplicationForm): Promise<{ errors: Record<string, string> }> {
  const user = await requireUser();
  try {
    return { errors: await saveStep(user, STEP.parse(step), form) };
  } catch (e) {
    return { errors: { _: e instanceof Error ? e.message : 'Could not save' } };
  }
}

export async function submitAction(): Promise<{ errors: Record<string, string> }> {
  const user = await requireUser();
  const errors = await submitApplication(user);
  if (Object.keys(errors).length) return { errors };
  revalidatePath('/portal/membership');
  redirect('/portal/membership?sent=1');
}

/** Drawn signature from the signature box (PNG data URL, max ~300 KB). */
export async function signatureAction(dataUrl: string): Promise<{ ok: boolean; error?: string }> {
  const user = await requireUser();
  const m = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!m || m[1]!.length > 400_000) return { ok: false, error: 'The signature could not be read. Clear it and sign again.' };
  try { await saveGuardianSignature(user, 'screen', Buffer.from(m[1]!, 'base64')); return { ok: true }; }
  catch (e) { return { ok: false, error: e instanceof Error ? e.message : 'Could not save the signature' }; }
}

/** Photo or PDF of the signed consent page (max 5 MB in). */
export async function uploadConsentAction(form: FormData): Promise<{ ok: boolean; error?: string; name?: string }> {
  const user = await requireUser();
  const file = form.get('page');
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: 'Choose a photo or PDF first.' };
  if (file.size > 4 * 1024 * 1024) return { ok: false, error: 'The file is too large. Take the photo again at a lower size.' };
  try { await saveGuardianSignature(user, 'upload', Buffer.from(await file.arrayBuffer())); return { ok: true, name: file.name.slice(0, 80) }; }
  catch (e) { return { ok: false, error: e instanceof Error ? e.message : 'Upload failed' }; }
}
