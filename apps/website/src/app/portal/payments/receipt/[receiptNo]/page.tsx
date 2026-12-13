import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { FinanceDocument } from '@/components/FinanceDocument';
import { PrintButton } from '@/components/PrintButton';
import { requireUser } from '@/lib/auth/session';
import { connectDb } from '@/lib/db';
import { METHOD_LABEL, STATUS_LABEL, categoryLabel } from '@/lib/finance/constants';
import { FinanceTransaction, RECEIPT_RE, normaliseReceiptNo } from '@/lib/finance/models';

export const dynamic = 'force-dynamic';

export default async function MyReceipt({ params }: { params: Promise<{ receiptNo: string }> }) {
  const user = await requireUser();
  const { receiptNo } = await params;
  if (normaliseReceiptNo(receiptNo) !== receiptNo) redirect(`/portal/payments/receipt/${normaliseReceiptNo(receiptNo)}`);
  if (!RECEIPT_RE.test(receiptNo)) notFound();
  await connectDb();
  // Ownership check: the receipt must belong to the signed-in member. Others get "not found".
  const t = await FinanceTransaction.findOne({ receiptNo, memberAccountId: user.accountId, status: { $ne: 'void' } }).lean();
  if (!t) notFound();
  return (
    <>
      <div className="mb-4 flex items-center justify-between print:hidden">
        <Link href="/portal/payments" className="text-sm font-semibold text-saltire hover:underline">← My Payments</Link>
        <PrintButton />
      </div>
      <FinanceDocument kind="Receipt" number={receiptNo} date={t.date} to={t.counterparty || user.displayName} rows={[{ description: t.description, quantity: 1, unitPence: t.amountPence }]} total={t.amountPence}
        status={STATUS_LABEL[t.status]} meta={[['Category', categoryLabel(t.category)], ['Method', METHOD_LABEL[t.method]], ...(t.eventRef ? [['Event', t.eventRef] as [string, string]] : [])]} />
    </>
  );
}
