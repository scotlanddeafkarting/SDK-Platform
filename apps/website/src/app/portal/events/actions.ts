'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth/session';
import { bookEvent, claimEventPaid, joinWaitingList } from '@/lib/event-booking';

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
