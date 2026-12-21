'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth/session';
import { bookEvent, cancelMyPlace, claimEventPaid, joinWaitingList } from '@/lib/event-booking';
import { clearEventDraft, saveEventDraft } from '@/lib/event-draft';
import { createEventRecord, updateEventRecord } from '@/lib/event-create';

const back = (id: string, q: string): never => redirect(`/portal/events?id=${id}&${q}`);
const fail = (id: string, e: unknown): never => {
  if (e && typeof e === 'object' && 'digest' in e) throw e;
  return back(id, `error=${encodeURIComponent(e instanceof Error ? e.message : 'Something went wrong')}`);
};
const str = (fd: FormData, k: string) => (typeof fd.get(k) === 'string' ? (fd.get(k) as string) : '');

export async function bookAction(fd: FormData) {
  const user = await requireUser();
  const id = str(fd, 'id');
  try {
    await bookEvent(user, id, { terms: fd.get('terms') === 'on' });
  } catch (e) {
    fail(id, e);
  }
  revalidatePath('/portal/events');
  back(id, 'ok=booked');
}

export async function waitAction(fd: FormData) {
  const user = await requireUser();
  const id = str(fd, 'id');
  try {
    await joinWaitingList(user, id);
  } catch (e) {
    fail(id, e);
  }
  revalidatePath('/portal/events');
  back(id, 'ok=waiting');
}

export async function paidAction(fd: FormData) {
  const user = await requireUser();
  const id = str(fd, 'id');
  try {
    await claimEventPaid(user, id);
  } catch (e) {
    fail(id, e);
  }
  revalidatePath('/portal/events');
  back(id, 'ok=paid');
}

export async function cancelPlaceAction(fd: FormData) {
  const user = await requireUser();
  const id = str(fd, 'id');
  try {
    await cancelMyPlace(user, id);
  } catch (e) {
    fail(id, e);
  }
  revalidatePath('/portal/events');
  back(id, 'ok=cancelled');
}

/** Active adult member creates a practice session: published straight away. */
export async function createMemberEventAction(fd: FormData) {
  const user = await requireUser();
  try {
    await createEventRecord(user, Object.fromEntries(fd));
  } catch (e) {
    if (e && typeof e === 'object' && 'digest' in e) throw e;
    await saveEventDraft(fd);
    redirect(`/portal/events?error=${encodeURIComponent(e instanceof Error ? e.message : 'Could not create the event')}`);
  }
  await clearEventDraft();
  revalidatePath('/portal/events');
  redirect('/portal/events?ok=created');
}

/** The member who created a practice session edits it. */
export async function editMyEventAction(fd: FormData) {
  const user = await requireUser();
  const id = str(fd, 'id');
  try {
    await updateEventRecord(user, id, Object.fromEntries(fd));
  } catch (e) {
    fail(id, e);
  }
  revalidatePath('/portal/events');
  back(id, 'ok=edited');
}
