import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Card, DataTable, PageTitle, StatusBadge } from '@/components/dashboard';
import { ShrinkPhotoInput } from '@/components/ShrinkPhotoInput';
import { connectDb } from '@/lib/db';
import { requireFinance } from '@/lib/finance/access';
import { METHOD_LABEL, STATUS_LABEL, categoryLabel } from '@/lib/finance/constants';
import { FinanceTransaction, TX_ID_RE, normaliseTxId } from '@/lib/finance/models';
import { formatGBP, isoDate } from '@/lib/finance/money';
import { memberOptions } from '@/lib/finance/reports';
import { AuditLog } from '@/lib/models';
import { deleteProof, saveTransaction, uploadProof } from '../../actions';
import { FinanceProof } from '@/lib/finance/models';
import { FinanceTabs, Notice, TxForm } from '../../ui';

export default async function TransactionDetail({
  params,
  searchParams,
}: {
  params: Promise<{ txId: string }>;
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const { access } = await requireFinance('read');
  const { txId } = await params;
  if (normaliseTxId(txId) !== txId) redirect(`/staff/finance/transactions/${normaliseTxId(txId)}`); // old FIN- link
  if (!TX_ID_RE.test(txId)) notFound();
  await connectDb();
  const t = await FinanceTransaction.findOne({ txId }).lean();
  if (!t) notFound();
  const [history, members] = await Promise.all([
    AuditLog.find({ targetId: txId, action: /^finance\./ })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean(),
    access.manage ? memberOptions() : Promise.resolve([]),
  ]);
  const proofs = await FinanceProof.find({ txId }).sort({ createdAt: 1 }).lean();
  const sp = await searchParams;

  return (
    <>
      <PageTitle
        title={`${t.txId} — ${t.description}`}
        intro={`${t.type === 'income' ? 'Income' : 'Expenditure'} · ${categoryLabel(t.category)} · financial year ${t.financialYear}`}
      />
      <FinanceTabs current="/staff/finance/transactions" sync={false} />
      <Notice ok={sp.ok} error={sp.error} />
      <div className="mb-6 grid gap-6 lg:grid-cols-3">
        <Card title="Summary">
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-slate-500">Amount</dt>
              <dd className="font-semibold">{formatGBP(t.amountPence)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Status</dt>
              <dd>
                <StatusBadge status={STATUS_LABEL[t.status]} />
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Date</dt>
              <dd>{isoDate(t.date)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Method</dt>
              <dd>{METHOD_LABEL[t.method]}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Receipt</dt>
              <dd>
                {t.receiptNo ? (
                  <Link className="font-mono text-saltire hover:underline" href={`/staff/finance/receipts/${t.receiptNo}`}>
                    {t.receiptNo}
                  </Link>
                ) : (
                  '—'
                )}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Proof</dt>
              <dd>{proofs.length ? `📎 ${proofs.length}` : t.type === 'expense' ? <span className="text-amber-700">Missing</span> : '—'}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Invoice</dt>
              <dd>
                {t.invoiceNo ? (
                  <Link className="font-mono text-saltire hover:underline" href={`/staff/finance/invoices/${t.invoiceNo}`}>
                    {t.invoiceNo}
                  </Link>
                ) : (
                  '—'
                )}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Version</dt>
              <dd>
                {t.version} ({t.source === 'google_sheets' ? 'last change from Google Sheets' : 'last change on website'})
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">In Google Sheet</dt>
              <dd>{t.sheetSyncedAt ? new Date(t.sheetSyncedAt).toLocaleString('en-GB', { timeZone: 'Europe/London' }) : 'Not synced yet'}</dd>
            </div>
          </dl>
        </Card>
        {access.manage && (
          <div id="edit" className="scroll-mt-4 lg:col-span-2">
            <Card title="Edit record">
              <TxForm action={saveTransaction} members={members} submitLabel="Save changes" values={{ ...t }} />
            </Card>
          </div>
        )}
      </div>
      <Card title={`📎 Proof of payment (${proofs.length})`} className="mb-6">
        {proofs.length === 0 ? (
          <p className="text-sm text-slate-600">
            {t.type === 'expense' ? 'No proof attached yet. Add a photo of the receipt (e.g. Post Office postage receipt).' : 'No proof attached.'}
          </p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {proofs.map((p) => (
              <li key={p.proofNo} className="rounded-lg border border-slate-200 p-2 text-sm">
                <a href={`/api/finance/proof/${p.proofNo}`} target="_blank" rel="noopener" className="block">
                  {p.contentType === 'application/pdf' ? (
                    <span className="flex h-32 items-center justify-center rounded bg-mist font-semibold text-saltire">PDF</span>
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={`/api/finance/proof/${p.proofNo}`} alt={`Proof ${p.proofNo}`} className="h-32 w-full rounded object-cover" />
                  )}
                </a>
                <p className="mt-1 font-mono text-xs">{p.proofNo}</p>
                <p className="text-xs text-slate-500">
                  {Math.round(p.size / 1024)} KB · {p.uploadedByName || '—'} · {new Date(p.createdAt).toLocaleDateString('en-GB')}
                </p>
                {access.manage && (
                  <form action={deleteProof} className="mt-1">
                    <input type="hidden" name="txId" value={t.txId} />
                    <input type="hidden" name="proofNo" value={p.proofNo} />
                    <button type="submit" className="text-xs font-semibold text-red-600 hover:underline">
                      Remove
                    </button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
        {access.manage && (
          <form action={uploadProof} className="mt-4 flex flex-wrap items-end gap-3">
            <input type="hidden" name="txId" value={t.txId} />
            <label className="text-xs font-semibold">
              Photo or PDF (photos are shrunk automatically · PDF max 2 MB)
              <ShrinkPhotoInput
                name="proof"
                required
                accept="image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf"
                className="mt-1 block text-sm"
              />
            </label>
            <button type="submit" className="rounded-md bg-saltire px-4 py-2 text-sm font-semibold text-white hover:bg-saltire-dark">
              Upload proof
            </button>
          </form>
        )}
      </Card>
      <Card title="Change history (audit log)">
        {history.length === 0 ? (
          <p className="text-sm text-slate-600">No history.</p>
        ) : (
          <DataTable
            caption="Change history"
            headers={['When', 'Action', 'By', 'Before → after']}
            rows={history.map((h) => [
              new Date(h.createdAt).toLocaleString('en-GB', { timeZone: 'Europe/London' }),
              <span key="a" className="font-mono text-xs">
                {h.action}
              </span>,
              <span key="b" className="font-mono text-xs">
                {h.actorDiscordId ?? h.actorAccountId ?? '—'}
              </span>,
              <details key="c">
                <summary className="cursor-pointer text-xs text-saltire">Show</summary>
                <pre className="mt-1 max-w-xl overflow-x-auto whitespace-pre-wrap text-[11px]">
                  {JSON.stringify({ before: h.before, after: h.after, reason: h.reason }, null, 2)}
                </pre>
              </details>,
            ])}
          />
        )}
      </Card>
    </>
  );
}
