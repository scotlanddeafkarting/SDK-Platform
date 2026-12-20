import Link from 'next/link';
import { Card, PageTitle } from '@/components/dashboard';
import { requireFinance } from '@/lib/finance/access';
import { formatGBP, isoDate, penceToDecimal } from '@/lib/finance/money';
import { NON_REFUNDABLE, paymentQueue, paymentSettings } from '@/lib/membership/payment';
import { FinanceTabs, Notice } from '../ui';
import { confirmPaymentAction, saveBankAction, saveFeesAction } from './actions';

export const dynamic = 'force-dynamic';

const input = 'mt-1 block w-full rounded-md border px-3 py-2 text-sm';
const btn = 'inline-flex h-10 items-center rounded-md bg-saltire px-4 text-sm font-semibold text-white hover:bg-saltire-dark';
const day = (d?: Date | null) =>
  d ? new Date(d).toLocaleDateString('en-GB', { timeZone: 'Europe/London', day: 'numeric', month: 'short', year: 'numeric' }) : '—';

export default async function MembershipPayments({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { access } = await requireFinance('read');
  const sp = await searchParams;
  const [settings, queue] = await Promise.all([paymentSettings(), paymentQueue()]);
  const today = isoDate(new Date());
  const manage = access.manage;

  return (
    <>
      <PageTitle title="Membership payments" intro={`Members pay by bank transfer after approval. ${NON_REFUNDABLE}`} />
      <FinanceTabs current="/staff/finance/membership" sync={false} />
      <Notice ok={sp.ok} error={sp.error} />

      <Card title={`Waiting for payment (${queue.length})`}>
        {queue.length === 0 ? (
          <p className="text-sm text-slate-600">No approved members waiting to pay.</p>
        ) : (
          <ul className="space-y-4">
            {queue.map((q) => {
              const fee = settings.fees[q.category];
              return (
                <li key={q.id} className={`rounded-lg p-4 ring-1 ${q.stage === 'paid_claimed' ? 'ring-amber-400' : 'ring-slate-200'}`}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-bold text-ink">{q.name || '—'}</p>
                      <p className="text-xs text-slate-500">
                        <span className="font-mono">{q.applicationNo}</span> · {q.category === 'junior' ? 'Junior' : 'Adult'}
                        {q.renewal ? ' · RENEWAL' : ''} · approved {day(q.approvedAt)}
                      </p>
                      <p className="mt-1 text-sm">
                        Bank reference: <strong className="font-mono">{q.reference}</strong> · Fee: <strong>{fee ? formatGBP(fee) : 'not set'}</strong>
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-bold ring-1 ${q.stage === 'paid_claimed' ? 'text-amber-700 ring-amber-400' : 'text-slate-500 ring-slate-300'}`}
                    >
                      {q.stage === 'paid_claimed' ? `Says paid · ${day(q.claimedAt)}` : 'Not paid yet'}
                    </span>
                  </div>
                  {manage && (
                    <details className="mt-3">
                      <summary className="cursor-pointer text-sm font-semibold text-saltire">Payment received in the bank</summary>
                      <form action={confirmPaymentAction} className="mt-3 grid gap-3 sm:grid-cols-3">
                        <input type="hidden" name="id" value={q.id} />
                        <label className="text-sm font-semibold">
                          Amount received (£)
                          <input name="amount" required inputMode="decimal" defaultValue={fee ? penceToDecimal(fee) : ''} className={input} />
                        </label>
                        <label className="text-sm font-semibold">
                          Date received
                          <input type="date" name="receivedOn" required max={today} defaultValue={today} className={input} />
                        </label>
                        <label className="text-sm font-semibold">
                          Membership expires on
                          <input type="date" name="expiresOn" required min={today} className={input} />
                        </label>
                        <p className="text-xs text-slate-500 sm:col-span-3">
                          Check the bank first: name and reference must match. Saving creates the Finance record and receipt, and makes the member Active.
                        </p>
                        <div className="sm:col-span-3">
                          <button type="submit" className={btn}>
                            Confirm payment
                          </button>
                        </div>
                      </form>
                    </details>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Card title="Membership fees">
          <form action={saveFeesAction} className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-semibold">
              Adult (18+) £
              <input
                name="adult"
                required
                inputMode="decimal"
                disabled={!manage}
                defaultValue={settings.fees.adult ? penceToDecimal(settings.fees.adult) : ''}
                className={input}
              />
            </label>
            <label className="text-sm font-semibold">
              Junior (14–17) £
              <input
                name="junior"
                required
                inputMode="decimal"
                disabled={!manage}
                defaultValue={settings.fees.junior ? penceToDecimal(settings.fees.junior) : ''}
                className={input}
              />
            </label>
            {manage && (
              <div className="sm:col-span-2">
                <button type="submit" className={btn}>
                  Save fees
                </button>
              </div>
            )}
          </form>
          <p className="mt-3 text-xs text-slate-500">Use the fees approved by the trustees. Changing them does not change payments already recorded.</p>
        </Card>

        <Card title="SDK bank details">
          {manage ? (
            <form action={saveBankAction} className="grid gap-3">
              <label className="text-sm font-semibold">
                Account name
                <input name="name" required maxLength={60} autoComplete="off" defaultValue={settings.bank?.name ?? ''} className={input} />
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-sm font-semibold">
                  Sort code
                  <input name="sortCode" required inputMode="numeric" autoComplete="off" defaultValue={settings.bank?.sortCode ?? ''} className={input} />
                </label>
                <label className="text-sm font-semibold">
                  Account number
                  <input
                    name="account"
                    required
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={8}
                    defaultValue={settings.bank?.account ?? ''}
                    className={input}
                  />
                </label>
              </div>
              <div>
                <button type="submit" className={btn}>
                  Save bank details
                </button>
              </div>
            </form>
          ) : (
            <p className="text-sm text-slate-600">{settings.bank ? 'Bank details are set.' : 'Not set yet.'} Only the Treasurer can see or change them.</p>
          )}
          <p className="mt-3 text-xs text-slate-500">
            Stored encrypted. Shown to members only after their application is approved. Last changed {day(settings.updatedAt)}
            {settings.updatedBy ? ` by ${settings.updatedBy}` : ''}. Changes are recorded in the{' '}
            <Link href="/staff/audit" className="underline">
              Audit Log
            </Link>
            .
          </p>
        </Card>
      </div>
    </>
  );
}
