import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { FinanceDocument } from '@/components/FinanceDocument';
import { PrintButton } from '@/components/PrintButton';
import { connectDb } from '@/lib/db';
import { requireFinance } from '@/lib/finance/access';
import { METHOD_LABEL, STATUS_LABEL, categoryLabel } from '@/lib/finance/constants';
import { FinanceTransaction, RECEIPT_RE, normaliseReceiptNo } from '@/lib/finance/models';

export default async function StaffReceipt({ params }: { params: Promise<{ receiptNo: string }> }) {
  await requireFinance('read');
  const { receiptNo } = await params;
  if (normaliseReceiptNo(receiptNo) !== receiptNo) redirect(`/staff/finance/receipts/${normaliseReceiptNo(receiptNo)}`);
  if (!RECEIPT_RE.test(receiptNo)) notFound();
  await connectDb();
  const t = await FinanceTransaction.findOne({ receiptNo }).lean();
  if (!t) notFound();
  return (
    <>
      <div className="mb-4 flex items-center justify-between print:hidden">
        <Link href={`/staff/finance/transactions/${t.txId}`} className="text-sm font-semibold text-saltire hover:underline">← {t.txId}</Link>
        <PrintButton />
      </div>
      <FinanceDocument kind="Receipt" number={receiptNo} date={t.date} to={t.counterparty} rows={[{ description: t.description, quantity: 1, unitPence: t.amountPence }]} total={t.amountPence}
        status={STATUS_LABEL[t.status]} meta={[['Category', categoryLabel(t.category)], ['Method', METHOD_LABEL[t.method]], ['Record', t.txId], ...(t.eventRef ? [['Event', t.eventRef] as [string, string]] : [])]} />
    </>
  );
}
