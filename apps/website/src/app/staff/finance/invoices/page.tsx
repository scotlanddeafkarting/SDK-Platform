import Link from 'next/link';
import { Plus, Printer } from 'lucide-react';
import { Card, PageTitle } from '@/components/dashboard';
import { FinanceDocument } from '@/components/FinanceDocument';
import { connectDb } from '@/lib/db';
import { requireFinance } from '@/lib/finance/access';
import { METHOD_LABEL, STATUS_LABEL, TX_CATEGORIES, TX_METHODS } from '@/lib/finance/constants';
import { FinanceTransaction } from '@/lib/finance/models';
import { formatGBP, isoDate } from '@/lib/finance/money';
import { cleanFy, financialYears, listInvoices, memberOptions } from '@/lib/finance/reports';
import { treasurerCategory } from '@/lib/finance/sheet-layouts';
import { changeInvoiceStatus, createInvoice } from '../actions';
import { FinanceTabs, FyPicker, Notice, input } from '../ui';
import { InvoiceComposer } from './InvoiceComposer';

type SP = {
  fy?: string;
  kind?: string;
  status?: string;
  q?: string;
  doc?: string;
  new?: string;
  ok?: string;
  error?: string;
};
type Status = 'Draft' | 'Issued' | 'Overdue' | 'Paid' | 'Void' | 'Refunded' | 'Outstanding';

const ukDate = (d: Date) => new Date(d).toLocaleDateString('en-GB', { timeZone: 'UTC' });
const TONE: Record<Status, string> = {
  Draft: 'text-slate-500',
  Issued: 'text-sky-600',
  Overdue: 'text-red-600',
  Paid: 'text-emerald-700',
  Void: 'text-slate-400',
  Refunded: 'text-slate-400',
  Outstanding: 'text-amber-700',
};
const INV_FILTERS = ['All', 'Draft', 'Issued', 'Overdue', 'Paid', 'Void'] as const;
const REC_FILTERS = ['All', 'Paid', 'Void'] as const;

export default async function InvoicesAndReceipts({ searchParams }: { searchParams: Promise<SP> }) {
  const { access } = await requireFinance('read');
  const sp = await searchParams;
  const years = await financialYears();
  const fy = cleanFy(sp.fy, years);
  const kind: 'inv' | 'rec' = sp.kind === 'rec' ? 'rec' : 'inv';
  const creating = access.manage && sp.new === '1';
  const q = (sp.q ?? '').trim().toLowerCase().slice(0, 60);
  await connectDb();
  const [invoices, receiptTx, members] = await Promise.all([
    listInvoices(fy),
    FinanceTransaction.find({
      financialYear: fy,
      receiptNo: { $type: 'string' },
    })
      .sort({ date: -1 })
      .limit(300)
      .lean(),
    creating ? memberOptions() : Promise.resolve([]),
  ]);
  const now = new Date();
  const invStatus = (i: (typeof invoices)[number]): Status =>
    i.status === 'issued' && i.dueDate < now
      ? 'Overdue'
      : (
          {
            draft: 'Draft',
            issued: 'Issued',
            paid: 'Paid',
            void: 'Void',
          } as const
        )[i.status];
  const recStatus = (t: (typeof receiptTx)[number]): Status =>
    t.status === 'void' ? 'Void' : t.status === 'refunded' ? 'Refunded' : t.status === 'outstanding' ? 'Outstanding' : 'Paid';

  const invItems = invoices.map((i) => ({
    no: i.invoiceNo,
    who: i.billTo,
    date: i.issueDate,
    total: i.totalPence,
    status: invStatus(i),
  }));
  const recItems = receiptTx.map((t) => ({
    no: t.receiptNo!,
    who: t.counterparty || t.description,
    date: t.date,
    total: t.amountPence,
    status: recStatus(t),
  }));
  const items = (kind === 'inv' ? invItems : recItems)
    .filter((d) => !sp.status || sp.status === 'All' || d.status === sp.status)
    .filter((d) => !q || `${d.no} ${d.who}`.toLowerCase().includes(q));
  const selNo = creating ? null : sp.doc && items.find((d) => d.no === sp.doc) ? sp.doc : (items[0]?.no ?? null);
  const link = (over: Record<string, string>) =>
    `/staff/finance/invoices?${new URLSearchParams(Object.entries({ fy, kind, status: sp.status ?? '', q: sp.q ?? '', ...over }).filter(([, v]) => v)).toString()}`;

  // Selected document
  const inv = kind === 'inv' && selNo ? invoices.find((i) => i.invoiceNo === selNo) : undefined;
  const rec = kind === 'rec' && selNo ? receiptTx.find((t) => t.receiptNo === selNo) : undefined;
  const btn = 'inline-flex h-10 items-center gap-1.5 rounded-md px-3.5 text-sm font-semibold';
  const filters = kind === 'inv' ? INV_FILTERS : REC_FILTERS;

  return (
    <>
      <PageTitle title="Invoices & Receipts" intro="Invoices ask for money. Receipts prove it was paid. Click any one to see it exactly as the member does.">
        <div className="flex flex-wrap items-end gap-2">
          <FyPicker years={years} fy={fy} path="/staff/finance/invoices" extra={{ kind }} />
          {access.manage && (
            <Link href={link({ kind: 'inv', new: '1' })} className={`${btn} bg-saltire text-white hover:bg-saltire-dark`}>
              <Plus className="h-4 w-4" aria-hidden="true" /> New invoice
            </Link>
          )}
        </div>
      </PageTitle>
      <FinanceTabs current="/staff/finance/invoices" />
      <Notice ok={sp.ok} error={sp.error} />

      {creating && (
        <Card
          title="New invoice"
          className="mb-6"
          action={
            <Link href={link({})} className="text-sm font-semibold text-slate-600 hover:underline">
              Cancel
            </Link>
          }
        >
          <InvoiceComposer
            action={createInvoice}
            members={members}
            categories={TX_CATEGORIES.filter((c) => c.type === 'income').map((c) => ({ key: c.key, label: treasurerCategory(c.key) }))}
            today={isoDate(now)}
            due={isoDate(new Date(now.getTime() + 14 * 86_400_000))}
            nextNo={`SDK-INV-${now.getUTCFullYear()}`}
          />
        </Card>
      )}

      <div className="flex flex-wrap items-start gap-6">
        <section aria-label="Documents" className="min-w-0 flex-[1_1_360px] rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
          <div role="tablist" className="mb-3 grid grid-cols-2 gap-2">
            {(
              [
                ['inv', 'Invoices', invItems.length],
                ['rec', 'Receipts', recItems.length],
              ] as const
            ).map(([k, label, n]) => (
              <Link
                key={k}
                role="tab"
                aria-selected={kind === k}
                href={`/staff/finance/invoices?fy=${fy}&kind=${k}`}
                className={`rounded-md py-2 text-center text-sm font-bold ring-1 ${kind === k ? 'bg-saltire text-white ring-saltire' : 'ring-slate-300 hover:bg-mist'}`}
              >
                {label} <span className="opacity-75">({n})</span>
              </Link>
            ))}
          </div>
          <form method="get" className="mb-2">
            <input type="hidden" name="fy" value={fy} />
            <input type="hidden" name="kind" value={kind} />
            {sp.status && <input type="hidden" name="status" value={sp.status} />}
            <input name="q" defaultValue={sp.q ?? ''} maxLength={60} placeholder="Search name or number…" aria-label="Search" className={input} />
          </form>
          <nav aria-label="Filter by status" className="mb-2 flex flex-wrap gap-1.5">
            {filters.map((f) => (
              <Link
                key={f}
                href={link({ status: f === 'All' ? '' : f, doc: '' })}
                className={`rounded-full px-3 py-1 text-xs font-semibold ring-1 ${(sp.status ?? 'All') === f ? 'bg-saltire text-white ring-saltire' : 'ring-slate-300 hover:bg-mist'}`}
              >
                {f === 'Draft' ? 'Drafts' : f}
              </Link>
            ))}
          </nav>
          {items.length === 0 ? (
            <p className="py-4 text-sm text-slate-600">
              Nothing here for {fy}.{kind === 'rec' ? ' Receipts are made automatically for paid money in.' : ''}
            </p>
          ) : (
            <ul className="space-y-1.5">
              {items.map((d) => {
                const on = d.no === selNo;
                return (
                  <li key={d.no}>
                    <Link
                      href={link({ doc: d.no })}
                      aria-current={on ? 'true' : undefined}
                      className={`flex items-center gap-3 rounded-lg px-3 py-2.5 ring-1 ${on ? 'bg-blue-50 ring-[#58b7ff]' : 'ring-slate-200 hover:ring-[#58b7ff]'}`}
                    >
                      <span className="min-w-0 flex-1">
                        <strong className="block truncate text-sm text-ink">{d.who || '—'}</strong>
                        <span className="text-xs text-slate-500">
                          <span className="font-mono">{d.no}</span> · {ukDate(d.date)}
                        </span>
                      </span>
                      <span className="text-right">
                        <strong className="block text-sm">{formatGBP(d.total)}</strong>
                        <span className={`text-xs font-bold ${TONE[d.status]}`}>{d.status}</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section aria-label="Preview" className="min-w-0 flex-[1.3_1_480px]">
          {inv &&
            (() => {
              const st = invStatus(inv);
              return (
                <>
                  <div className="mb-3 flex flex-wrap items-end gap-2">
                    {access.manage && inv.status === 'draft' && (
                      <form action={changeInvoiceStatus}>
                        <input type="hidden" name="invoiceNo" value={inv.invoiceNo} />
                        <input type="hidden" name="to" value="issued" />
                        <button type="submit" className={`${btn} bg-saltire text-white`}>
                          Issue to member
                        </button>
                      </form>
                    )}
                    {access.manage && inv.status === 'issued' && (
                      <form action={changeInvoiceStatus} className="flex flex-wrap items-end gap-2">
                        <input type="hidden" name="invoiceNo" value={inv.invoiceNo} />
                        <input type="hidden" name="to" value="paid" />
                        <label className="text-xs font-semibold">
                          Paid on
                          <input type="date" name="paidOn" required defaultValue={isoDate(now)} className={`mt-1 ${input}`} />
                        </label>
                        <label className="text-xs font-semibold">
                          Method
                          <select name="method" className={`mt-1 ${input}`}>
                            {TX_METHODS.map((m) => (
                              <option key={m} value={m}>
                                {METHOD_LABEL[m]}
                              </option>
                            ))}
                          </select>
                        </label>
                        <button type="submit" className={`${btn} bg-emerald-600 text-white`}>
                          Mark as paid
                        </button>
                      </form>
                    )}
                    <Link href={`/staff/finance/invoices/${inv.invoiceNo}`} className={`${btn} ring-1 ring-slate-300 hover:bg-mist`}>
                      <Printer className="h-4 w-4" aria-hidden="true" /> Print / Save PDF
                    </Link>
                    {inv.paidTxId && (
                      <Link href={`/staff/finance/transactions/${inv.paidTxId}`} className={`${btn} ring-1 ring-slate-300 hover:bg-mist`}>
                        Open record
                      </Link>
                    )}
                    {access.manage && (inv.status === 'draft' || inv.status === 'issued') && (
                      <form action={changeInvoiceStatus}>
                        <input type="hidden" name="invoiceNo" value={inv.invoiceNo} />
                        <input type="hidden" name="to" value="void" />
                        <button type="submit" className={`${btn} text-red-600 ring-1 ring-red-300`}>
                          {inv.status === 'draft' ? 'Void draft' : 'Cancel invoice'}
                        </button>
                      </form>
                    )}
                  </div>
                  <FinanceDocument
                    kind="Invoice"
                    number={inv.invoiceNo}
                    date={inv.issueDate}
                    due={inv.dueDate}
                    to={inv.billTo}
                    rows={inv.lines}
                    total={inv.totalPence}
                    status={st}
                    meta={[
                      ['Category', treasurerCategory(inv.category)],
                      ...(inv.eventRef ? [['Event', inv.eventRef] as [string, string]] : []),
                      ...(inv.notes ? [['Notes', inv.notes] as [string, string]] : []),
                      ...(inv.paidTxId ? [['Payment record', inv.paidTxId] as [string, string]] : []),
                    ]}
                  />
                </>
              );
            })()}
          {rec && (
            <>
              <div className="mb-3 flex flex-wrap gap-2">
                <Link href={`/staff/finance/receipts/${rec.receiptNo}`} className={`${btn} ring-1 ring-slate-300 hover:bg-mist`}>
                  <Printer className="h-4 w-4" aria-hidden="true" /> Print / Save PDF
                </Link>
                <Link href={`/staff/finance/transactions/${rec.txId}`} className={`${btn} ring-1 ring-slate-300 hover:bg-mist`}>
                  Open record
                </Link>
              </div>
              <FinanceDocument
                kind="Receipt"
                number={rec.receiptNo!}
                date={rec.date}
                to={rec.counterparty}
                rows={[
                  {
                    description: rec.description,
                    quantity: 1,
                    unitPence: rec.amountPence,
                  },
                ]}
                total={rec.amountPence}
                status={STATUS_LABEL[rec.status]}
                meta={[
                  ['Category', treasurerCategory(rec.category)],
                  ['Method', METHOD_LABEL[rec.method]],
                  ['Record', rec.txId],
                  ...(rec.eventRef ? [['Event', rec.eventRef] as [string, string]] : []),
                ]}
              />
            </>
          )}
          {!inv && !rec && !creating && (
            <p className="rounded-xl border border-dashed border-slate-300 p-6 text-sm text-slate-600">Choose an invoice or receipt to preview it.</p>
          )}
          {(inv || rec) && <p className="mt-2 text-center text-xs text-slate-500">This is exactly what the member sees in their portal, and what prints.</p>}
        </section>
      </div>
    </>
  );
}
