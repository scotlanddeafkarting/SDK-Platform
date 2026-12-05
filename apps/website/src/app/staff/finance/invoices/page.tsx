import Link from 'next/link';
import { Card, DataTable, PageTitle, StatusBadge } from '@/components/dashboard';
import { requireFinance } from '@/lib/finance/access';
import { TX_CATEGORIES } from '@/lib/finance/constants';
import { formatGBP, isoDate } from '@/lib/finance/money';
import { cleanFy, financialYears, listInvoices, memberOptions } from '@/lib/finance/reports';
import { createInvoice } from '../actions';
import { FinanceTabs, FyPicker, Notice, input } from '../ui';

const LABEL: Record<string, string> = { draft: 'Draft', issued: 'Issued', paid: 'Paid', void: 'Void' };

export default async function Invoices({ searchParams }: { searchParams: Promise<{ fy?: string; ok?: string; error?: string }> }) {
  const { access } = await requireFinance('read');
  const sp = await searchParams;
  const years = await financialYears();
  const fy = cleanFy(sp.fy, years);
  const [invoices, members] = await Promise.all([listInvoices(fy), access.manage ? memberOptions() : Promise.resolve([])]);
  const today = isoDate(new Date());
  const due = isoDate(new Date(Date.now() + 14 * 86_400_000));

  return (
    <>
      <PageTitle title="Invoices & Receipts" intro="Receipts are created automatically for every paid income record. Open a transaction to see its receipt."><FyPicker years={years} fy={fy} path="/staff/finance/invoices" /></PageTitle>
      <FinanceTabs current="/staff/finance/invoices" />
      <Notice ok={sp.ok} error={sp.error} />
      {access.manage && (
        <Card title="New invoice" className="mb-6">
          <form action={createInvoice} className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            <label className="text-xs font-semibold">Bill to<input name="billTo" required maxLength={120} className={`mt-1 ${input}`} /></label>
            <label className="text-xs font-semibold">Linked member<select name="memberAccountId" className={`mt-1 ${input}`}><option value="">— Not linked —</option>{members.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select></label>
            <label className="text-xs font-semibold">Issue date<input type="date" name="issueDate" defaultValue={today} required className={`mt-1 ${input}`} /></label>
            <label className="text-xs font-semibold">Due date<input type="date" name="dueDate" defaultValue={due} required className={`mt-1 ${input}`} /></label>
            <label className="text-xs font-semibold">Category<select name="category" className={`mt-1 ${input}`}>{TX_CATEGORIES.filter((c) => c.type === 'income').map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</select></label>
            <label className="text-xs font-semibold">Event (optional)<input name="eventRef" maxLength={120} className={`mt-1 ${input}`} /></label>
            <label className="text-xs font-semibold md:col-span-2">Notes (optional)<input name="notes" maxLength={500} className={`mt-1 ${input}`} /></label>
            <fieldset className="md:col-span-2 xl:col-span-4">
              <legend className="text-xs font-semibold">Lines (fill at least one)</legend>
              {[0, 1, 2].map((i) => (
                <div key={i} className="mt-2 grid gap-2 sm:grid-cols-[1fr_90px_130px]">
                  <input name={`line${i}_description`} placeholder="Description" maxLength={200} className={input} aria-label={`Line ${i + 1} description`} />
                  <input name={`line${i}_quantity`} type="number" min={1} max={999} defaultValue={1} className={input} aria-label={`Line ${i + 1} quantity`} />
                  <input name={`line${i}_unit`} inputMode="decimal" placeholder="Unit £" className={input} aria-label={`Line ${i + 1} unit price`} />
                </div>
              ))}
            </fieldset>
            <div className="flex justify-end md:col-span-2 xl:col-span-4"><button type="submit" className="rounded-md bg-saltire px-5 py-2 text-sm font-semibold text-white hover:bg-saltire-dark">Create draft invoice</button></div>
          </form>
        </Card>
      )}
      <Card title={`Invoices — ${fy}`}>
        {invoices.length === 0 ? <p className="text-sm text-slate-600">No invoices for {fy}.</p> : (
          <DataTable caption="Invoices" headers={['Invoice', 'Bill to', 'Issued', 'Due', 'Total', 'Status']} rows={invoices.map((i) => [
            <Link key="n" href={`/staff/finance/invoices/${i.invoiceNo}`} className="font-mono text-saltire hover:underline">{i.invoiceNo}</Link>,
            i.billTo, isoDate(i.issueDate), isoDate(i.dueDate), formatGBP(i.totalPence),
            <StatusBadge key="s" status={i.status === 'issued' && i.dueDate < new Date() ? 'Overdue' : LABEL[i.status]!} />,
          ])} />
        )}
      </Card>
    </>
  );
}
