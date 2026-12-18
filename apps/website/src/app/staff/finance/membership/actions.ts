'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireFinance } from '@/lib/finance/access';
import { parseIsoDate, parsePence } from '@/lib/finance/money';
import { confirmPayment, saveBank, saveFees } from '@/lib/membership/payment';

const BACK = '/staff/finance/membership';
const str = (fd: FormData, k: string) => (typeof fd.get(k) === 'string' ? (fd.get(k) as string) : '');
const go = (q: string): never => redirect(`${BACK}?${q}`);
const msg = (e: unknown) => (e && typeof e === 'object' && 'digest' in e ? null : e instanceof Error ? e.message : 'Something went wrong');

export async function saveBankAction(fd: FormData) {
  const { user } = await requireFinance('manage');
  try {
    await saveBank(user, { name: str(fd, 'name'), sortCode: str(fd, 'sortCode'), account: str(fd, 'account') });
  } catch (e) {
    const m = msg(e);
    if (m === null) throw e;
    go(`error=${encodeURIComponent(m)}`);
  }
  revalidatePath(BACK);
  go('ok=Bank details saved');
}

export async function saveFeesAction(fd: FormData) {
  const { user } = await requireFinance('manage');
  const adult = parsePence(str(fd, 'adult'));
  const junior = parsePence(str(fd, 'junior'));
  if (adult === null || junior === null) go('error=Enter both fees, for example 25.00');
  try {
    await saveFees(user, { adult: adult!, junior: junior! });
  } catch (e) {
    const m = msg(e);
    if (m === null) throw e;
    go(`error=${encodeURIComponent(m)}`);
  }
  revalidatePath(BACK);
  go('ok=Fees saved');
}

export async function confirmPaymentAction(fd: FormData) {
  const { user } = await requireFinance('manage');
  const amountPence = parsePence(str(fd, 'amount'));
  const receivedOn = parseIsoDate(str(fd, 'receivedOn'));
  const expiresOn = parseIsoDate(str(fd, 'expiresOn'));
  if (amountPence === null || !receivedOn || !expiresOn) go('error=Enter the amount, the date received and the expiry date');
  let txId = '';
  try {
    txId = await confirmPayment(user, str(fd, 'id'), { amountPence: amountPence!, receivedOn: receivedOn!, expiresOn: expiresOn! });
  } catch (e) {
    const m = msg(e);
    if (m === null) throw e;
    go(`error=${encodeURIComponent(m)}`);
  }
  revalidatePath(BACK);
  revalidatePath('/staff/finance');
  go(`ok=${encodeURIComponent(`Payment recorded as ${txId}. The member is now active.`)}`);
}
