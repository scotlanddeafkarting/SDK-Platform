import Link from 'next/link';
import { Download, Plus } from 'lucide-react';
import { Card, DataTable, PageTitle, StatusBadge } from '@/components/dashboard';
import { requireFinance } from '@/lib/finance/access';
import { STATUS_LABEL, TX_CATEGORIES, TX_STATUSES } from '@/lib/finance/constants';
import { formatGBP } from '@/lib/finance/money';
import { cleanFy, financialYears, listTransactions, memberOptions } from '@/lib/finance/reports';
import { treasurerCategory } from '@/lib/finance/sheet-layouts';
import { saveTransaction } from '../actions';
import { FinanceTabs, Notice, TxForm, input } from '../ui';

type SP = {
  fy?: string;
  type?: string;
  status?: string;
  category?: string;
  q?: string;
  proof?: string;
  add?: string;
  ok?: string;
  error?: string;
};

const ukDate = (d: Date) => new Date(d).toLocaleDateString('en-GB', { timeZone: 'UTC' });
const chip = (on: boolean) => `rounded-full px-3 py-1 text-sm font-semibold ${on ? 'bg-saltire text-white' : 'bg-mist text-slate-700 hover:bg-slate-200'}`;

export default async function Transactions({ searchParams }: { searchParams: Promise<SP> }) {
  const { access } = await requireFinance('read');
  const sp = await searchParams;
  const years = await financialYears();
  const fy = cleanFy(sp.fy, years);
  const add = access.manage && (sp.add === 'in' || sp.add === 'out') ? sp.add : null;
  const [txs, members] = await Promise.all([
    listTransactions({
      fy,
      type: sp.type,
      status: sp.status,
      category: sp.category,
      q: sp.q,
      noProof: sp.proof === 'missing',
    }),
    add ? memberOptions() : Promise.resolve([]),
  ]);
  const keep = (over: Record<string, string>) => {
    const q = new URLSearchParams(
      Object.entries({
        fy,
        status: sp.status ?? '',
        category: sp.category ?? '',
        q: sp.q ?? '',
        proof: sp.proof ?? '',
        type: sp.type ?? '',
        ...over,
      }).filter(([, v]) => v),
    );
    return `/staff/finance/transactions?${q.toString()}`;
  };
  const exportQs = new URLSearchParams(
    Object.entries({
      fy,
      type: sp.type ?? '',
      status: sp.status ?? '',
      category: sp.category ?? '',
      q: sp.q ?? '',
    }).filter(([, v]) => v),
  ).toString();

  return (
    <>
      <PageTitle title="Transactions" intro="Every record of money in and out. Each one is also a row in the Treasurer Sheet.">
        {access.manage && !add && (
          <Link
            href={keep({ add: 'in' })}
            className="inline-flex items-center gap-1 rounded-md bg-saltire px-3 py-2 text-sm font-semibold text-white hover:bg-saltire-dark"
          >
            <Plus className="h-4 w-4" aria-hidden="true" /> Add money in / out
          </Link>
        )}
      </PageTitle>
      <FinanceTabs current="/staff/finance/transactions" />
      <Notice ok={sp.ok} error={sp.error} />

      {add && (
        <Card
          title="Add a record"
          className="mb-6"
          action={
            <Link href={keep({})} className="text-sm font-semibold text-slate-600 hover:underline">
              Cancel
            </Link>
          }
        >
          <div className="mb-4 flex gap-2" role="group" aria-label="Money in or out">
            <Link
              href={keep({ add: 'in' })}
              aria-current={add === 'in' ? 'true' : undefined}
              className={`rounded-md px-4 py-2 text-sm font-semibold ${add === 'in' ? 'bg-emerald-700 text-white' : 'border border-slate-300 text-slate-700'}`}
            >
              ⬇ Money in
            </Link>
            <Link
              href={keep({ add: 'out' })}
              aria-current={add === 'out' ? 'true' : undefined}
              className={`rounded-md px-4 py-2 text-sm font-semibold ${add === 'out' ? 'bg-red-700 text-white' : 'border border-slate-300 text-slate-700'}`}
            >
              ⬆ Money out
            </Link>
          </div>
          <TxForm key={add} action={saveTransaction} members={members} dir={add === 'in' ? 'income' : 'expense'} submitLabel="Save — adds to the Sheet" />
          <p className="mt-2 text-xs text-slate-500">
            {add === 'in' ? 'Money in gets a receipt number (SDK-R-…) automatically.' : 'After saving, open the record to attach a photo of the receipt (📎).'}
          </p>
        </Card>
      )}

      <Card
        title={`${txs.length} record${txs.length === 1 ? '' : 's'} — ${fy}`}
        action={
          <a href={`/api/finance/export?${exportQs}`} className="inline-flex items-center gap-1 text-sm font-semibold text-saltire hover:underline">
            <Download className="h-4 w-4" aria-hidden="true" /> CSV
          </a>
        }
      >
        <nav aria-label="Show" className="mb-4 flex flex-wrap gap-2">
          <Link href={keep({ type: '', proof: '' })} className={chip(!sp.type && sp.proof !== 'missing')}>
            All
          </Link>
          <Link href={keep({ type: 'income', proof: '' })} className={chip(sp.type === 'income')}>
            Money in
          </Link>
          <Link href={keep({ type: 'expense', proof: '' })} className={chip(sp.type === 'expense' && sp.proof !== 'missing')}>
            Money out
          </Link>
          <Link href={keep({ type: '', proof: 'missing' })} className={chip(sp.proof === 'missing')}>
            Money out without proof
          </Link>
        </nav>
        <form method="get" className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {sp.type && <input type="hidden" name="type" value={sp.type} />}
          {sp.proof && <input type="hidden" name="proof" value={sp.proof} />}
          <label className="text-xs font-semibold lg:col-span-2">
            Search
            <input name="q" defaultValue={sp.q ?? ''} maxLength={60} placeholder="Description, notes, event, SDK-FIN…" className={`mt-1 ${input}`} />
          </label>
          <label className="text-xs font-semibold">
            Financial year
            <select name="fy" defaultValue={fy} className={`mt-1 ${input}`}>
              {years.map((y) => (
                <option key={y}>{y}</option>
              ))}
            </select>
          </label>
          <label className="text-xs font-semibold">
            Category
            <select name="category" defaultValue={sp.category ?? ''} className={`mt-1 ${input}`}>
              <option value="">All</option>
              {TX_CATEGORIES.map((c) => (
                <option key={c.key} value={c.key}>
                  {treasurerCategory(c.key)}
                </option>
              ))}
            </select>
          </label>
          <div className="flex items-end gap-2">
            <label className="flex-1 text-xs font-semibold">
              Status
              <select name="status" defaultValue={sp.status ?? ''} className={`mt-1 ${input}`}>
                <option value="">All</option>
                {TX_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABEL[s]}
                  </option>
                ))}
              </select>
            </label>
            <button type="submit" className="rounded-md border border-slate-300 px-3 py-2 text-sm font-semibold">
              Show
            </button>
          </div>
        </form>
        {txs.length === 0 ? (
          <p className="text-sm text-slate-600">No records match.</p>
        ) : (
          <DataTable
            caption="Transactions"
            headers={['Date', 'Description', 'Category', 'Amount', 'Entered by', 'Receipt', 'Proof', 'Sheet']}
            rows={txs.map((t) => [
              <span key="d" className="whitespace-nowrap">
                {ukDate(t.date)}
              </span>,
              <span key="desc">
                <Link href={`/staff/finance/transactions/${t.txId}`} className="font-semibold text-saltire hover:underline">
                  {t.description}
                </Link>
                <span className="block text-xs text-slate-500">
                  <span className="font-mono">{t.txId}</span>
                  {t.counterparty ? ` · ${t.counterparty}` : ''}
                  {t.status !== 'paid' ? ` · ${STATUS_LABEL[t.status]}` : ''}
                </span>
              </span>,
              treasurerCategory(t.category),
              <span
                key="a"
                className={`whitespace-nowrap font-semibold ${t.status === 'void' ? 'text-slate-400 line-through' : t.type === 'income' ? 'text-emerald-700' : 'text-red-600'}`}
              >
                {t.type === 'income' ? '+' : '−'}
                {formatGBP(t.amountPence)}
              </span>,
              t.enteredBy || '—',
              t.receiptNo ? (
                <details key="r" className="group">
                  <summary className="flex cursor-pointer list-none items-center gap-1 font-mono text-xs text-saltire hover:underline [&::-webkit-details-marker]:hidden">
                    {t.receiptNo}
                    <span aria-hidden="true" className="transition-transform group-open:rotate-180">
                      ▾
                    </span>
                  </summary>
                  <ul className="mt-1.5 w-max space-y-0.5 rounded-lg bg-mist p-1 text-xs font-semibold ring-1 ring-slate-300">
                    <li>
                      <Link
                        href={`/staff/finance/invoices?kind=rec&fy=${t.financialYear}&doc=${t.receiptNo}`}
                        className="block rounded px-2.5 py-1.5 hover:bg-blue-50"
                      >
                        View receipt
                      </Link>
                    </li>
                    <li>
                      <Link href={`/staff/finance/receipts/${t.receiptNo}`} className="block rounded px-2.5 py-1.5 hover:bg-blue-50">
                        Print / Save PDF
                      </Link>
                    </li>
                    {access.manage && (
                      <li>
                        <Link href={`/staff/finance/transactions/${t.txId}#edit`} className="block rounded px-2.5 py-1.5 hover:bg-blue-50">
                          Edit (name, amount, details)
                        </Link>
                      </li>
                    )}
                  </ul>
                </details>
              ) : (
                '—'
              ),
              t.proofNos?.length ? (
                <Link key="p" href={`/staff/finance/transactions/${t.txId}`} title="Proof attached">
                  📎 {t.proofNos.length}
                </Link>
              ) : t.type === 'expense' && !['void', 'refunded'].includes(t.status) ? (
                <span key="p" className="text-xs font-semibold text-amber-700">
                  Missing
                </span>
              ) : (
                '—'
              ),
              t.status === 'outstanding' ? (
                <span key="s" className="text-xs text-slate-500">
                  Not sent (unpaid)
                </span>
              ) : t.sheetSyncedAt ? (
                <span key="s" className="whitespace-nowrap text-xs font-semibold text-emerald-700">
                  ✔ In Sheet
                </span>
              ) : (
                <StatusBadge key="s" status="Waiting" />
              ),
            ])}
          />
        )}
        {txs.length >= 500 && <p className="mt-2 text-xs text-slate-500">Showing the latest 500. Use search or the CSV export for everything.</p>}
      </Card>
    </>
  );
}
