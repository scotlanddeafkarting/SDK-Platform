import Link from 'next/link';
import { Card, DataTable, PageTitle, StatusBadge } from '@/components/dashboard';
import { requireUser } from '@/lib/auth/session';
import { STATUS_LABEL, categoryLabel } from '@/lib/finance/constants';
import { formatGBP, isoDate } from '@/lib/finance/money';
import { memberPayments } from '@/lib/finance/reports';

export const dynamic = 'force-dynamic';

/** A member's OWN payment history and receipts. The query is filtered by their account ID on the server. */
export default async function MyPayments() {
  const user = await requireUser();
  const { txs, invoices } = await memberPayments(user.accountId);
  const outstanding = invoices.filter((i) => i.status === 'issued');

  return (
    <>
      <PageTitle title="My Payments" intro="Your SDK membership and event payments, invoices and receipts." />
      {outstanding.length > 0 && (
        <Card title="To pay" className="mb-6">
          <DataTable caption="Invoices to pay" headers={['Invoice', 'For', 'Due', 'Amount']} rows={outstanding.map((i) => [<span key="n" className="font-mono">{i.invoiceNo}</span>, i.lines.map((l) => l.description).join(', '), isoDate(i.dueDate), formatGBP(i.totalPence)])} />
          <p className="mt-3 text-xs text-slate-600">Please pay using the details the Treasurer gave you. SDK never asks for card or bank details through this website.</p>
        </Card>
      )}
      <Card title="Payment history">
        {txs.length === 0 ? <p className="text-sm text-slate-600">You have no payment records yet.</p> : (
          <DataTable caption="Your payments" headers={['Date', 'For', 'Amount', 'Status', 'Receipt']} rows={txs.map((t) => [
            isoDate(t.date), `${categoryLabel(t.category)}${t.eventRef ? ` — ${t.eventRef}` : ''}`, formatGBP(t.amountPence), <StatusBadge key="s" status={STATUS_LABEL[t.status]} />,
            t.receiptNo ? <Link key="r" href={`/portal/payments/receipt/${t.receiptNo}`} className="font-mono text-saltire hover:underline">{t.receiptNo}</Link> : '—',
          ])} />
        )}
      </Card>
    </>
  );
}
