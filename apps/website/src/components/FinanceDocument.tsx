import Image from 'next/image';
import { Fragment } from 'react';
import { formatGBP, isoDate } from '@/lib/finance/money';

/** Printable receipt / invoice layout, shared by the staff and member portals. */
export function FinanceDocument({ kind, number, date, to, rows, total, status, meta }: {
  kind: 'Receipt' | 'Invoice'; number: string; date: Date; to: string;
  rows: { description: string; quantity: number; unitPence: number }[]; total: number; status: string; meta: [string, string][];
}) {
  return (
    <article className="sdk-paper mx-auto max-w-2xl rounded-xl bg-white p-8 text-slate-900 shadow-sm ring-1 ring-slate-200 print:shadow-none print:ring-0" style={{ colorScheme: 'light' }}>
      <header className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <Image src="/brand/sdk-logo-primary.png" alt="Scotland Deaf Karting" width={1200} height={384} className="h-12 w-auto" />
          <p className="mt-2 text-xs text-slate-600">Scotland Deaf Karting (SDK)</p>
        </div>
        <div className="text-right">
          <p className="text-2xl font-black uppercase tracking-wide">{kind}</p>
          <p className="font-mono text-sm">{number}</p>
          <p className="text-sm text-slate-600">{isoDate(date)}</p>
        </div>
      </header>
      <p className="mt-4 text-sm"><span className="text-slate-500">{kind === 'Receipt' ? 'Received from' : 'Bill to'}:</span> <strong>{to || '—'}</strong></p>
      <table className="mt-4 w-full text-left text-sm">
        <thead><tr className="border-b border-slate-300 text-xs uppercase text-slate-500"><th className="py-2">Description</th><th className="py-2 text-right">Qty</th><th className="py-2 text-right">Unit</th><th className="py-2 text-right">Amount</th></tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i} className="border-b border-slate-100"><td className="py-2">{r.description}</td><td className="py-2 text-right">{r.quantity}</td><td className="py-2 text-right">{formatGBP(r.unitPence)}</td><td className="py-2 text-right">{formatGBP(r.quantity * r.unitPence)}</td></tr>)}</tbody>
        <tfoot><tr><td colSpan={3} className="pt-3 text-right font-bold">Total</td><td className="pt-3 text-right text-lg font-black">{formatGBP(total)}</td></tr></tfoot>
      </table>
      <dl className="mt-6 grid grid-cols-2 gap-2 text-sm">
        <dt className="text-slate-500">Status</dt><dd className="font-semibold">{status}</dd>
        {meta.map(([k, v]) => <Fragment key={k}><dt className="text-slate-500">{k}</dt><dd>{v}</dd></Fragment>)}
      </dl>
      <p className="mt-8 border-t border-slate-200 pt-3 text-xs text-slate-500">Drive • Communicate • Belong. · This document contains no bank or card details.</p>
    </article>
  );
}
