import Image from 'next/image';
import { Fragment } from 'react';
import { formatGBP } from '@/lib/finance/money';

const ukDate = (d: Date) =>
  new Date(d).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
const STAMP: Record<string, string> = {
  Paid: '#15803d',
  Overdue: '#b91c1c',
  Void: '#64748b',
  Draft: '#64748b',
  Refunded: '#64748b',
};

/**
 * Printable receipt / invoice — always white paper (see .sdk-paper in globals.css), shared by
 * the staff and member portals and by the live preview when writing an invoice.
 */
export function FinanceDocument({
  kind,
  number,
  date,
  due,
  to,
  rows,
  total,
  status,
  meta,
}: {
  kind: 'Receipt' | 'Invoice';
  number: string;
  date: Date;
  due?: Date;
  to: string;
  rows: { description: string; quantity: number; unitPence: number }[];
  total: number;
  status: string;
  meta: [string, string][];
}) {
  const stamp = STAMP[status];
  return (
    <article
      className="sdk-paper relative mx-auto max-w-2xl rounded-xl bg-white p-8 text-slate-900 shadow-lg ring-1 ring-slate-200 print:shadow-none print:ring-0 sm:p-10"
      style={{ colorScheme: 'light' }}
    >
      {stamp && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-10 top-32 -rotate-12 rounded-md border-[3px] px-3.5 py-1 text-2xl font-black tracking-[0.12em] opacity-80"
          style={{ borderColor: stamp, color: stamp }}
        >
          {status.toUpperCase()}
        </span>
      )}
      <header className="flex items-start justify-between gap-4">
        <div>
          <Image src="/brand/sdk-logo-secondary.png" alt="Scotland Deaf Karting" width={320} height={228} className="h-16 w-auto" />
          <p className="mt-2 text-xs text-slate-600">Scotland Deaf Karting (SDK)</p>
        </div>
        <div className="text-right">
          <p className="text-2xl font-extrabold uppercase tracking-[0.08em] text-[#0065bd]">{kind}</p>
          <p className="mt-1 font-mono text-sm">{number}</p>
          <p className="text-sm text-slate-600">{ukDate(date)}</p>
          {due && <p className="text-sm text-slate-600">Due {ukDate(due)}</p>}
        </div>
      </header>
      <hr className="my-5 border-0 border-t-2 border-[#0065bd]" />
      <p className="text-xs uppercase tracking-wide text-slate-500">{kind === 'Receipt' ? 'Received from' : 'Bill to'}</p>
      <p className="mt-1 text-base font-bold">{to || '—'}</p>
      <table className="mt-5 w-full text-left text-sm">
        <thead>
          <tr className="border-b border-slate-300 text-xs uppercase text-slate-500">
            <th className="py-2">Description</th>
            <th className="py-2 text-right">Qty</th>
            <th className="py-2 text-right">Unit</th>
            <th className="py-2 text-right">Amount</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b border-slate-100">
              <td className="py-2.5">{r.description}</td>
              <td className="py-2.5 text-right">{r.quantity}</td>
              <td className="py-2.5 text-right">{formatGBP(r.unitPence)}</td>
              <td className="py-2.5 text-right">{formatGBP(r.quantity * r.unitPence)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={3} className="pt-4 text-right font-bold">
              Total
            </td>
            <td className="pt-4 text-right text-xl font-black">{formatGBP(total)}</td>
          </tr>
        </tfoot>
      </table>
      <dl className="mt-6 grid grid-cols-[120px_1fr] gap-x-4 gap-y-1.5 text-sm">
        <dt className="text-slate-500">Status</dt>
        <dd className="font-semibold">{status}</dd>
        {meta.map(([k, v]) => (
          <Fragment key={k}>
            <dt className="text-slate-500">{k}</dt>
            <dd className={k === 'Record' || k === 'Payment record' ? 'font-mono' : ''}>{v}</dd>
          </Fragment>
        ))}
      </dl>
      <p className="mt-5 rounded-md bg-slate-100 px-3 py-2.5 text-xs text-slate-700">
        {kind === 'Invoice'
          ? `How to pay: by bank transfer — the SDK Treasurer gives the bank details privately. Please use ${number} as the payment reference.`
          : 'Thank you. This receipt confirms SDK received the payment above.'}
      </p>
      <p className="mt-6 border-t border-slate-200 pt-3 text-xs text-slate-500">
        Drive • Communicate • Belong · This document contains no bank or card details.
      </p>
    </article>
  );
}
