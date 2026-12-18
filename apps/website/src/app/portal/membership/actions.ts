'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth/session';
import { claimPaid } from '@/lib/membership/payment';

/** Member: "I have paid". Tells the Treasurer, who checks the bank and confirms. */
export async function claimPaidAction() {
  const user = await requireUser();
  try {
    await claimPaid(user);
  } catch (e) {
    if (e && typeof e === 'object' && 'digest' in e) throw e;
    redirect(`/portal/membership?error=${encodeURIComponent(e instanceof Error ? e.message : 'Something went wrong')}`);
  }
  revalidatePath('/portal/membership');
  redirect('/portal/membership?paid=1');
}
