import type { MembershipStatus } from '../rbac';

export type PaymentTone = 'green' | 'amber' | 'red' | 'grey';
export interface PaymentState {
  label: string;
  tone: PaymentTone;
}

const DUE_SOON_DAYS = 30;
const fmt = (d: Date) => new Date(d).toLocaleDateString('en-GB', { timeZone: 'Europe/London' });

/** Paid / due soon / expired indicator from status + dates. Text always carries the meaning, not colour alone. */
export function paymentState(status: MembershipStatus | undefined, paidAt?: Date | null, expiresAt?: Date | null, now = new Date()): PaymentState | null {
  if (!status) return null;
  if (status === 'awaiting_payment') return { label: 'Payment pending', tone: 'amber' };
  if (status === 'expired') return { label: expiresAt ? `Expired ${fmt(expiresAt)}` : 'Expired', tone: 'red' };
  if (status !== 'active') return null;
  if (!expiresAt) return { label: 'Paid · no expiry date set', tone: 'amber' };
  const days = Math.ceil((new Date(expiresAt).getTime() - now.getTime()) / 86_400_000);
  if (days < 0) return { label: `Expired ${fmt(expiresAt)}`, tone: 'red' };
  if (days <= DUE_SOON_DAYS) return { label: `Renewal due · expires ${fmt(expiresAt)} (${days} day${days === 1 ? '' : 's'})`, tone: 'amber' };
  return { label: `Paid${paidAt ? ` ${fmt(paidAt)}` : ''} · expires ${fmt(expiresAt)}`, tone: 'green' };
}
