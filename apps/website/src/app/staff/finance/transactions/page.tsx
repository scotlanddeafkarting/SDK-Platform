import Link from 'next/link';
import { Download } from 'lucide-react';
import { Card, DataTable, PageTitle, StatusBadge } from '@/components/dashboard';
import { requireFinance } from '@/lib/finance/access';
import { STATUS_LABEL, TX_CATEGORIES, TX_STATUSES, categoryLabel } from '@/lib/finance/constants';
import { formatGBP, isoDate } from '@/lib/finance/money';
import { cleanFy, financialYears, listTransactions, memberOptions } from '@/lib/finance/reports';
import { saveTransaction } from '../actions';
import { FinanceTabs, Notice, TxForm, input } from '../ui';

type SP = { fy?: string; type?: string; status?: string; category?: string; q?: string; proof?: string; ok?: string; error?: string };

export default async function Transactions({ searchParams }: { searchParams: Promise<SP> }) {
  const { access } = await requireFinance('read');
  const sp = await searchParams;
  const years = await financialYears();
  const fy = cleanFy(sp.fy, years);
  const [txs, members] = await Promise.all([listTransactions({ fy, type: sp.type, status: sp.status, category: sp.category, q: sp.q, noProof: sp.proof === 'missing' }), access.manage ? memberOptions() : Promise.resolve([])]);
  const exportQs = new URLSearchParams(Object.entries({ fy, type: sp.type ?? '', status: sp.status ?? '', category: sp.category ?? '', q: sp.q ?? '' }).filter(([, v]) => v)).toString();

  return (
    <>
      <PageTitle title="Transactions" intro="Income and expenditure, membership payments, event fees and outstanding payments." />
      <FinanceTabs current="/staff/finance/transactions" />
      <Notice ok={sp.ok} error={sp.error} />

      {access.manage && <Card title="Add a record" className="mb-6"><TxForm action={saveTransaction} members={members} submitLabel="Add record" /></Card>}

      <Card title={`History — ${fy}`} action={<a href={`/api/finance/export?${exportQs}`} className="inline-flex items-center gap-1 text-sm font-semibold text-saltire hover:underline"><Download className="h-4 w-4" aria-hidden="true" /> CSV</a>}>
        <form method="get" className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-7">
          <label className="text-xs font-semibold">Financial year<select name="fy" defaultValue={fy} className={`mt-1 ${input}`}>{years.map((y) => <option key={y}>{y}</option>)}</select></label>
          <label className="text-xs font-semibold">Type<select name="type" defaultValue={sp.type ?? ''} className={`mt-1 ${input}`}><option value="">All</option><option value="income">Income</option><option value="expense">Expenditure</option></select></label>
          <label className="text-xs font-semibold">Status<select name="status" defaultValue={sp.status ?? ''} className={`mt-1 ${input}`}><option value="">All</option>{TX_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}</select></label>
          <label className="text-xs font-semibold">Category<select name="category" defaultValue={sp.category ?? ''} className={`mt-1 ${input}`}><option value="">All</option>{TX_CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</select></label>
          <label className="text-xs font-semibold">Proof<select name="proof" defaultValue={sp.proof ?? ''} className={`mt-1 ${input}`}><option value="">Any</option><option value="missing">Money out without proof</option></select></label>
          <label className="text-xs font-semibold">Search<input name="q" defaultValue={sp.q ?? ''} maxLength={60} placeholder="Name, event, ID…" className={`mt-1 ${input}`} /></label>
          <div className="flex items-end"><button type="submit" className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-semibold">Filter</button></div>
        </form>
        {txs.length === 0 ? <p className="text-sm text-slate-600">No records match these filters.</p> : (
          <DataTable caption="Transactions" headers={['ID', 'Date', 'Category', 'Description', 'Payer / payee', 'Amount', 'Status', 'Receipt', 'Proof']} rows={txs.map((t) => [
            <Link key="id" href={`/staff/finance/transactions/${t.txId}`} className="font-mono text-saltire hover:underline">{t.txId}</Link>,
            isoDate(t.date), categoryLabel(t.category), t.description, t.counterparty || '—',
            <span key="a" className={`font-semibold ${t.type === 'income' ? 'text-emerald-700' : 'text-red-600'}`}>{t.type === 'income' ? '+' : '−'}{formatGBP(t.amountPence)}</span>,
            <StatusBadge key="s" status={STATUS_LABEL[t.status]} />,
            t.receiptNo ? <Link key="r" href={`/staff/finance/receipts/${t.receiptNo}`} className="font-mono text-xs text-saltire hover:underline">{t.receiptNo}</Link> : '—',
            t.proofNos?.length ? <span key="p" title="Proof attached">📎 {t.proofNos.length}</span> : t.type === 'expense' && !['void', 'refunded'].includes(t.status) ? <span key="p" className="text-xs font-semibold text-amber-700">Missing</span> : '—',
          ])} />
        )}
        {txs.length >= 500 && <p className="mt-2 text-xs text-slate-500">Showing the latest 500. Use filters or the CSV export for everything.</p>}
      </Card>
    </>
  );
}
