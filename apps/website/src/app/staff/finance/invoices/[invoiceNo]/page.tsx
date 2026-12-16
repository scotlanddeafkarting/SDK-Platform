import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Card } from '@/components/dashboard';
import { FinanceDocument } from '@/components/FinanceDocument';
import { PrintButton } from '@/components/PrintButton';
import { connectDb } from '@/lib/db';
import { requireFinance } from '@/lib/finance/access';
import { METHOD_LABEL, TX_METHODS } from '@/lib/finance/constants';
import { FinanceInvoice, INVOICE_RE, normaliseInvoiceNo } from '@/lib/finance/models';
import { isoDate } from '@/lib/finance/money';
import { changeInvoiceStatus } from '../../actions';
import { FinanceTabs, Notice, input } from '../../ui';

const LABEL: Record<string, string> = {
  draft: 'Draft',
  issued: 'Issued',
  paid: 'Paid',
  void: 'Void',
};

export default async function InvoiceDetail({
  params,
  searchParams,
}: {
  params: Promise<{ invoiceNo: string }>;
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const { access } = await requireFinance('read');
  const { invoiceNo } = await params;
  if (normaliseInvoiceNo(invoiceNo) !== invoiceNo) redirect(`/staff/finance/invoices/${normaliseInvoiceNo(invoiceNo)}`);
  if (!INVOICE_RE.test(invoiceNo)) notFound();
  await connectDb();
  const inv = await FinanceInvoice.findOne({ invoiceNo }).lean();
  if (!inv) notFound();
  const sp = await searchParams;
  const btn = 'rounded-md px-4 py-2 text-sm font-semibold';
  return (
    <>
      <div className="print:hidden">
        <FinanceTabs current="/staff/finance/invoices" sync={false} />
        <Notice ok={sp.ok} error={sp.error} />
      </div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href={`/staff/finance/invoices?doc=${inv.invoiceNo}`} className="text-sm font-semibold text-saltire hover:underline">
          ← Invoices & Receipts
        </Link>
        <PrintButton />
      </div>
      <FinanceDocument
        kind="Invoice"
        number={inv.invoiceNo}
        date={inv.issueDate}
        due={inv.dueDate}
        to={inv.billTo}
        rows={inv.lines}
        total={inv.totalPence}
        status={inv.status === 'issued' && inv.dueDate < new Date() ? 'Overdue' : LABEL[inv.status]!}
        meta={[
          ...(inv.eventRef ? [['Event', inv.eventRef] as [string, string]] : []),
          ...(inv.notes ? [['Notes', inv.notes] as [string, string]] : []),
          ...(inv.paidTxId ? [['Payment record', inv.paidTxId] as [string, string]] : []),
        ]}
      />
      {access.manage && inv.status !== 'paid' && inv.status !== 'void' && (
        <Card title="Update invoice" className="mx-auto mt-6 max-w-2xl print:hidden">
          <div className="flex flex-wrap items-end gap-3">
            {inv.status === 'draft' && (
              <form action={changeInvoiceStatus}>
                <input type="hidden" name="invoiceNo" value={inv.invoiceNo} />
                <input type="hidden" name="to" value="issued" />
                <button className={`${btn} bg-saltire text-white`}>Mark as issued</button>
              </form>
            )}
            {inv.status === 'issued' && (
              <form action={changeInvoiceStatus} className="flex flex-wrap items-end gap-2">
                <input type="hidden" name="invoiceNo" value={inv.invoiceNo} />
                <input type="hidden" name="to" value="paid" />
                <label className="text-xs font-semibold">
                  Paid on
                  <input type="date" name="paidOn" required defaultValue={isoDate(new Date())} className={`mt-1 ${input}`} />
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
                <button className={`${btn} bg-emerald-600 text-white`}>Mark as paid (creates income record + receipt)</button>
              </form>
            )}
            <form action={changeInvoiceStatus}>
              <input type="hidden" name="invoiceNo" value={inv.invoiceNo} />
              <input type="hidden" name="to" value="void" />
              <button className={`${btn} border border-red-300 text-red-700`}>Void invoice</button>
            </form>
          </div>
        </Card>
      )}
    </>
  );
}
