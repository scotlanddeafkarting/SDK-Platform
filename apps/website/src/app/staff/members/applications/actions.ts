'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { requireUser } from '@/lib/auth/session';
import { approve, decline, hold, requestInfo, saveSafetyPlan } from '@/lib/membership/staff';

const id = z.string().regex(/^[a-f\d]{24}$/i);
const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === 'string' ? v.trim() : '';
};
const back = (appId: string, kind: 'ok' | 'error', text: string): never =>
  redirect(`/staff/members/applications?id=${appId}&${kind}=${encodeURIComponent(text.slice(0, 200))}`);

/** Each action re-checks permission in lib/membership/staff.ts and is written to the Audit Log. */
async function run(appId: string, ok: string, fn: () => Promise<void>) {
  try {
    await fn();
  } catch (e) {
    if (e && typeof e === 'object' && 'digest' in e) throw e;
    back(appId, 'error', e instanceof Error ? e.message : 'Something went wrong');
  }
  revalidatePath('/staff', 'layout');
  revalidatePath('/portal', 'layout');
  back(appId, 'ok', ok);
}

export async function approveAction(fd: FormData) {
  const u = await requireUser();
  const appId = id.parse(str(fd, 'id'));
  const sg = str(fd, 'method') ? { method: str(fd, 'method'), date: str(fd, 'date'), note: str(fd, 'note') } : undefined;
  await run(appId, 'Approved. The applicant can now see the payment details in their portal.', () => approve(u, appId, sg));
}
export async function infoAction(fd: FormData) {
  const u = await requireUser();
  const appId = id.parse(str(fd, 'id'));
  const items = fd
    .getAll('items')
    .filter((x): x is string => typeof x === 'string')
    .slice(0, 10);
  await run(appId, 'Sent to the applicant’s Member Portal. Status: waiting for applicant.', () => requestInfo(u, appId, items, str(fd, 'message')));
}
export async function declineAction(fd: FormData) {
  const u = await requireUser();
  const appId = id.parse(str(fd, 'id'));
  await run(appId, 'Application declined. The applicant will see your message in their portal.', () =>
    decline(u, appId, str(fd, 'reason'), str(fd, 'message')),
  );
}
export async function holdAction(fd: FormData) {
  const u = await requireUser();
  const appId = id.parse(str(fd, 'id'));
  await run(appId, 'Application held. Your note is private.', () => hold(u, appId, str(fd, 'note')));
}
export async function safetyPlanAction(fd: FormData) {
  const u = await requireUser();
  const appId = id.parse(str(fd, 'id'));
  try {
    await saveSafetyPlan(u, appId, str(fd, 'plan'));
  } catch (e) {
    if (e && typeof e === 'object' && 'digest' in e) throw e;
    redirect(`/staff/members/applications/${appId}/medical?error=${encodeURIComponent(e instanceof Error ? e.message : 'Could not save')}`);
  }
  redirect(`/staff/members/applications/${appId}/medical?ok=1`);
}
