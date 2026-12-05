import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Card, DataTable, PageTitle, StatusBadge } from '@/components/dashboard';
import { connectDb } from '@/lib/db';
import { requireFinance } from '@/lib/finance/access';
import { METHOD_LABEL, STATUS_LABEL, categoryLabel } from '@/lib/finance/constants';
import { FinanceTransaction } from '@/lib/finance/models';
import { formatGBP, isoDate } from '@/lib/finance/money';
import { memberOptions } from '@/lib/finance/reports';
import { AuditLog } from '@/lib/models';
import { saveTransaction } from '../../actions';
import { FinanceTabs, Notice, TxForm } from '../../ui';

export default async function TransactionDetail({ params, searchParams }: { params: Promise<{ txId: string }>; searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { access } = await requireFinance('read');
  const { txId } = await params;
  if (!/^FIN-\d{4}-\d{5}$/.test(txId)) notFound();
  await connectDb();
  const t = await FinanceTransaction.findOne({ txId }).lean();
  if (!t) notFound();
  const [history, members] = await Promise.all([
    AuditLog.find({ targetId: txId, action: /^finance\./ }).sort({ createdAt: -1 }).limit(50).lean(),
    access.manage ? memberOptions() : Promise.resolve([]),
  ]);
  const sp = await searchParams;

  return (
    <>
      <PageTitle title={`${t.txId} — ${t.description}`} intro={`${t.type === 'income' ? 'Income' : 'Expenditure'} · ${categoryLabel(t.category)} · financial year ${t.financialYear}`} />
      <FinanceTabs current="/staff/finance/transactions" />
      <Notice ok={sp.ok} error={sp.error} />
      <div className="mb-6 grid gap-6 lg:grid-cols-3">
        <Card title="Summary">
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between"><dt className="text-slate-500">Amount</dt><dd className="font-semibold">{formatGBP(t.amountPence)}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Status</dt><dd><StatusBadge status={STATUS_LABEL[t.status]} /></dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Date</dt><dd>{isoDate(t.date)}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Method</dt><dd>{METHOD_LABEL[t.method]}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Receipt</dt><dd>{t.receiptNo ? <Link className="font-mono text-saltire hover:underline" href={`/staff/finance/receipts/${t.receiptNo}`}>{t.receiptNo}</Link> : '—'}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Invoice</dt><dd>{t.invoiceNo ? <Link className="font-mono text-saltire hover:underline" href={`/staff/finance/invoices/${t.invoiceNo}`}>{t.invoiceNo}</Link> : '—'}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Version</dt><dd>{t.version} ({t.source === 'google_sheets' ? 'last change from Google Sheets' : 'last change on website'})</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">In Google Sheet</dt><dd>{t.sheetSyncedAt ? new Date(t.sheetSyncedAt).toLocaleString('en-GB', { timeZone: 'Europe/London' }) : 'Not synced yet'}</dd></div>
          </dl>
        </Card>
        {access.manage && (
          <Card title="Edit record" className="lg:col-span-2">
            <TxForm action={saveTransaction} members={members} submitLabel="Save changes" values={{ ...t }} />
          </Card>
        )}
      </div>
      <Card title="Change history (audit log)">
        {history.length === 0 ? <p className="text-sm text-slate-600">No history.</p> : (
          <DataTable caption="Change history" headers={['When', 'Action', 'By', 'Before → after']} rows={history.map((h) => [
            new Date(h.createdAt).toLocaleString('en-GB', { timeZone: 'Europe/London' }),
            <span key="a" className="font-mono text-xs">{h.action}</span>,
            <span key="b" className="font-mono text-xs">{h.actorDiscordId ?? h.actorAccountId ?? '—'}</span>,
            <details key="c"><summary className="cursor-pointer text-xs text-saltire">Show</summary><pre className="mt-1 max-w-xl overflow-x-auto whitespace-pre-wrap text-[11px]">{JSON.stringify({ before: h.before, after: h.after, reason: h.reason }, null, 2)}</pre></details>,
          ])} />
        )}
      </Card>
    </>
  );
}
