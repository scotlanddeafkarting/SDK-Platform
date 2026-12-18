import { Landmark } from 'lucide-react';
import { Card } from '@/components/dashboard';
import type { CurrentUser } from '@/lib/auth/session';
import { connectDb } from '@/lib/db';
import { formatGBP } from '@/lib/finance/money';
import { MembershipApplication } from '@/lib/membership/models';
import { NON_REFUNDABLE, paymentInfo } from '@/lib/membership/payment';
import { claimPaidAction } from './actions';

const day = (d?: Date | null) =>
  d ? new Date(d).toLocaleDateString('en-GB', { timeZone: 'Europe/London', day: 'numeric', month: 'long', year: 'numeric' }) : '—';
const btn = 'mt-4 inline-flex h-11 items-center rounded-md bg-saltire px-5 text-sm font-semibold text-white hover:bg-saltire-dark';

/** Right-hand card on My Membership: what the member needs to do next. */
export async function MembershipPanel({ user, flash }: { user: CurrentUser; flash: { paid?: string; error?: string } }) {
  await connectDb();
  const latest = await MembershipApplication.findOne({ accountId: user.accountId }, { stage: 1, infoRequest: 1, decision: 1 }).sort({ createdAt: -1 }).lean();
  const s = user.membershipStatus;
  const error = flash.error ? (
    <p role="alert" className="mb-3 rounded-lg bg-red-50 p-3 text-sm font-semibold text-red-700 ring-1 ring-red-300">
      {flash.error}
    </p>
  ) : null;

  if (s === 'awaiting_payment' || s === 'active') {
    const p = await paymentInfo(user.accountId);
    if (p && s === 'active' && p.payment) {
      return (
        <Card title="Membership">
          <dl className="grid grid-cols-[140px_1fr] gap-y-2 text-sm">
            <dt className="text-slate-500">Status</dt>
            <dd className="font-semibold text-emerald-700">Active</dd>
            <dt className="text-slate-500">Paid</dt>
            <dd>
              {formatGBP(p.payment.amountPence)} on {day(p.payment.receivedOn)}
            </dd>
            <dt className="text-slate-500">Expires</dt>
            <dd className="font-semibold">{day(p.payment.expiresAt)}</dd>
            {p.payment.receiptNo && (
              <>
                <dt className="text-slate-500">Receipt</dt>
                <dd className="font-mono">{p.payment.receiptNo}</dd>
              </>
            )}
          </dl>
        </Card>
      );
    }
    if (p && s === 'awaiting_payment') {
      const ready = !!p.bank && p.amountPence > 0;
      const claimed = p.stage === 'paid_claimed';
      return (
        <Card title="Approved: next, payment">
          {error}
          {flash.paid && (
            <p role="status" className="mb-3 rounded-lg bg-emerald-50 p-3 text-sm font-semibold text-emerald-800 ring-1 ring-emerald-300">
              ✓ Thank you. The Treasurer has been told and will check the bank.
            </p>
          )}
          {!ready ? (
            <p className="text-sm text-slate-600">Your application is approved. The payment details will appear here soon.</p>
          ) : (
            <>
              <p className="text-sm">Pay by bank transfer, using this reference so the Treasurer can find your payment:</p>
              <div className="mt-3 rounded-lg bg-mist p-4 ring-1 ring-slate-200">
                <p className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-saltire">
                  <Landmark className="h-4 w-4" aria-hidden="true" /> Bank transfer
                </p>
                <dl className="grid grid-cols-[130px_1fr] gap-y-1.5 text-sm">
                  <dt className="text-slate-500">Amount</dt>
                  <dd className="text-lg font-bold">{formatGBP(p.amountPence)}</dd>
                  <dt className="text-slate-500">Account name</dt>
                  <dd className="font-semibold">{p.bank!.name}</dd>
                  <dt className="text-slate-500">Sort code</dt>
                  <dd className="font-mono font-semibold">{p.bank!.sortCode}</dd>
                  <dt className="text-slate-500">Account number</dt>
                  <dd className="font-mono font-semibold">{p.bank!.account}</dd>
                  <dt className="text-slate-500">Reference</dt>
                  <dd className="font-mono text-base font-bold text-saltire">{p.reference}</dd>
                </dl>
              </div>
              <p className="mt-3 text-xs text-slate-500">{NON_REFUNDABLE}</p>
              {claimed ? (
                <p className="mt-4 rounded-lg bg-amber-50 p-3 text-sm ring-1 ring-amber-300">
                  You told us you paid on {day(p.claimedAt)}. The Treasurer will confirm when it reaches the bank (usually within a few days).
                </p>
              ) : (
                <form action={claimPaidAction}>
                  <button type="submit" className={btn}>
                    I have paid
                  </button>
                  <p className="mt-2 text-xs text-slate-500">Tap after you have sent the money. Your membership starts when the Treasurer confirms it.</p>
                </form>
              )}
            </>
          )}
        </Card>
      );
    }
  }

  if (s === 'application_submitted' || s === 'under_review') {
    return (
      <Card title="Membership application">
        <p className="text-sm text-slate-600">Your application has been sent and is being reviewed. You will see updates here.</p>
      </Card>
    );
  }

  // Can apply / continue. Show why, if SDK asked for changes or declined.
  return (
    <Card title="Membership application">
      {error}
      {latest?.stage === 'info' && latest.infoRequest && (
        <div className="mb-4 rounded-lg bg-amber-50 p-4 text-sm ring-1 ring-amber-300">
          <p className="font-bold">SDK has asked you to update your application</p>
          {latest.infoRequest.message && <p className="mt-2 whitespace-pre-wrap">{latest.infoRequest.message}</p>}
          <p className="mt-2">
            Please check: <strong>{latest.infoRequest.items.join(', ')}</strong>
          </p>
        </div>
      )}
      {s === 'rejected' && latest?.stage === 'declined' && latest.decision?.message && (
        <div className="mb-4 rounded-lg bg-slate-50 p-4 text-sm ring-1 ring-slate-300">
          <p className="font-bold">About your application</p>
          <p className="mt-2 whitespace-pre-wrap">{latest.decision.message}</p>
        </div>
      )}
      <p className="text-sm text-slate-600">Apply online as an Adult (18+) or Junior (14–17) member. It takes about 10 minutes and saves as you go.</p>
      <a href="/portal/membership/apply" className={btn}>
        {s === 'application_incomplete' ? (latest?.stage === 'info' ? 'Update my application' : 'Continue my application') : 'Apply for membership'}
      </a>
    </Card>
  );
}
