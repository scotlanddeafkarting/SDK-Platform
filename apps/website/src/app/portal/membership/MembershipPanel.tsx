import { Landmark } from 'lucide-react';
import { Card } from '@/components/dashboard';
import type { CurrentUser } from '@/lib/auth/session';
import { connectDb } from '@/lib/db';
import { formatGBP } from '@/lib/finance/money';
import { MembershipApplication } from '@/lib/membership/models';
import { Account } from '@/lib/models';
import { NON_REFUNDABLE, paymentInfo } from '@/lib/membership/payment';
import { canRenew, lastMembership } from '@/lib/membership/service';
import { claimPaidAction } from './actions';

const day = (d?: Date | null) =>
  d ? new Date(d).toLocaleDateString('en-GB', { timeZone: 'Europe/London', day: 'numeric', month: 'long', year: 'numeric' }) : '—';
const btn = 'mt-4 inline-flex h-11 items-center rounded-md bg-saltire px-5 text-sm font-semibold text-white hover:bg-saltire-dark';
type Flash = { paid?: string; error?: string };

function Alerts({ flash }: { flash: Flash }) {
  return (
    <>
      {flash.error && (
        <p role="alert" className="mb-3 rounded-lg bg-red-50 p-3 text-sm font-semibold text-red-700 ring-1 ring-red-300">
          {flash.error}
        </p>
      )}
      {flash.paid && (
        <p role="status" className="mb-3 rounded-lg bg-emerald-50 p-3 text-sm font-semibold text-emerald-800 ring-1 ring-emerald-300">
          ✓ Thank you. The Treasurer has been told and will check the bank.
        </p>
      )}
    </>
  );
}

/** Bank transfer box + "I have paid", shown after approval (new members and renewals). */
async function PaymentBox({ accountId }: { accountId: string }) {
  const p = await paymentInfo(accountId);
  if (!p || !['approved', 'paid_claimed'].includes(p.stage)) return null;
  if (!p.bank || p.amountPence <= 0) return <p className="text-sm text-slate-600">Approved. The payment details will appear here soon.</p>;
  return (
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
          <dd className="font-semibold">{p.bank.name}</dd>
          <dt className="text-slate-500">Sort code</dt>
          <dd className="font-mono font-semibold">{p.bank.sortCode}</dd>
          <dt className="text-slate-500">Account number</dt>
          <dd className="font-mono font-semibold">{p.bank.account}</dd>
          <dt className="text-slate-500">Reference</dt>
          <dd className="font-mono text-base font-bold text-saltire">{p.reference}</dd>
        </dl>
      </div>
      <p className="mt-3 text-xs text-slate-500">{NON_REFUNDABLE}</p>
      {p.stage === 'paid_claimed' ? (
        <p className="mt-4 rounded-lg bg-amber-50 p-3 text-sm ring-1 ring-amber-300">
          You told us you paid on {day(p.claimedAt)}. The Treasurer will confirm when it reaches the bank (usually within a few days).
        </p>
      ) : (
        <form action={claimPaidAction}>
          <button type="submit" className={btn}>
            I have paid
          </button>
          <p className="mt-2 text-xs text-slate-500">Tap after you have sent the money. It counts once the Treasurer confirms it.</p>
        </form>
      )}
    </>
  );
}

/** SDK's message when it asked for changes, or declined. */
function Messages({
  latest,
}: {
  latest: { stage: string; infoRequest?: { items: string[]; message: string } | null; decision?: { message: string } | null } | null;
}) {
  if (latest?.stage === 'info' && latest.infoRequest)
    return (
      <div className="mb-4 rounded-lg bg-amber-50 p-4 text-sm ring-1 ring-amber-300">
        <p className="font-bold">SDK has asked you to update your application</p>
        {latest.infoRequest.message && <p className="mt-2 whitespace-pre-wrap">{latest.infoRequest.message}</p>}
        <p className="mt-2">
          Please check: <strong>{latest.infoRequest.items.join(', ')}</strong>
        </p>
      </div>
    );
  if (latest?.stage === 'declined' && latest.decision?.message)
    return (
      <div className="mb-4 rounded-lg bg-slate-50 p-4 text-sm ring-1 ring-slate-300">
        <p className="font-bold">About your application</p>
        <p className="mt-2 whitespace-pre-wrap">{latest.decision.message}</p>
      </div>
    );
  return null;
}

/** Right-hand card on My Membership: what the member needs to do next. */
export async function MembershipPanel({ user, flash }: { user: CurrentUser; flash: Flash }) {
  await connectDb();
  const latest = await MembershipApplication.findOne({ accountId: user.accountId }, { kind: 1, stage: 1, infoRequest: 1, decision: 1 })
    .sort({ createdAt: -1 })
    .lean();
  const s = user.membershipStatus;

  // Active member: membership details, plus renewal when it is due.
  if (s === 'active') {
    const last = await lastMembership(user.accountId);
    const paid = last?.payment;
    const expiresAt = (await Account.findOne({ sdkAccountId: user.accountId }, { membershipExpiresAt: 1 }).lean())?.membershipExpiresAt ?? null;
    const renewing = latest?.kind === 'renewal' && latest.stage !== 'active' && latest.stage !== 'declined' && latest.stage !== 'withdrawn' ? latest : null;
    const due = !renewing && (await canRenew(user.accountId));
    return (
      <Card title="Membership">
        <Alerts flash={flash} />
        <dl className="grid grid-cols-[140px_1fr] gap-y-2 text-sm">
          <dt className="text-slate-500">Status</dt>
          <dd className="font-semibold text-emerald-700">Active</dd>
          {paid && (
            <>
              <dt className="text-slate-500">Paid</dt>
              <dd>
                {formatGBP(paid.amountPence)} on {day(paid.receivedOn)}
              </dd>
            </>
          )}
          <dt className="text-slate-500">Expires</dt>
          <dd className="font-semibold">{day(expiresAt)}</dd>
          {paid?.receiptNo && (
            <>
              <dt className="text-slate-500">Receipt</dt>
              <dd className="font-mono">{paid.receiptNo}</dd>
            </>
          )}
        </dl>
        {due && (
          <div className="mt-4 rounded-lg bg-amber-50 p-4 text-sm ring-1 ring-amber-300">
            <p className="font-bold">Your membership expires on {day(expiresAt)}.</p>
            <p className="mt-1">Renew now to stay a member. Renewals are reviewed by SDK, then paid by bank transfer.</p>
            <a href="/portal/membership/apply" className={btn}>
              Renew my membership
            </a>
          </div>
        )}
        {renewing && (
          <div className="mt-4 border-t border-slate-200 pt-4">
            <p className="mb-2 font-bold">Your renewal</p>
            <Messages latest={renewing} />
            {['draft', 'info'].includes(renewing.stage) && (
              <a href="/portal/membership/apply" className={btn}>
                {renewing.stage === 'info' ? 'Update my renewal' : 'Continue my renewal'}
              </a>
            )}
            {renewing.stage === 'submitted' && <p className="text-sm text-slate-600">Sent. SDK is reviewing your renewal.</p>}
            {['approved', 'paid_claimed'].includes(renewing.stage) && <PaymentBox accountId={user.accountId} />}
          </div>
        )}
      </Card>
    );
  }

  // New member, approved: pay.
  if (s === 'awaiting_payment') {
    return (
      <Card title="Approved: next, payment">
        <Alerts flash={flash} />
        <PaymentBox accountId={user.accountId} />
      </Card>
    );
  }

  if (s === 'application_submitted' || s === 'under_review') {
    return (
      <Card title="Membership application">
        <p className="text-sm text-slate-600">Your application has been sent and is being reviewed. You will see updates here.</p>
      </Card>
    );
  }

  // Can apply / continue / renew. Show why, if SDK asked for changes or declined.
  const wasMember = !!(await lastMembership(user.accountId));
  const renewal = latest?.kind === 'renewal';
  return (
    <Card title={wasMember ? 'Renew your membership' : 'Membership application'}>
      <Alerts flash={flash} />
      {s === 'expired' && <p className="mb-3 font-semibold text-red-700">Your membership has expired.</p>}
      <Messages latest={latest} />
      <p className="text-sm text-slate-600">
        {wasMember
          ? 'Check your details, sign the declaration again, and SDK will review your renewal.'
          : 'Apply online as an Adult (18+) or Junior (14–17) member. It takes about 10 minutes and saves as you go.'}
      </p>
      <a href="/portal/membership/apply" className={btn}>
        {s === 'application_incomplete'
          ? latest?.stage === 'info'
            ? `Update my ${renewal ? 'renewal' : 'application'}`
            : `Continue my ${renewal ? 'renewal' : 'application'}`
          : wasMember
            ? 'Renew my membership'
            : 'Apply for membership'}
      </a>
    </Card>
  );
}
