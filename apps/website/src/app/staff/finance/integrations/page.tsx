import { Card, DataTable, PageTitle, StatusBadge } from '@/components/dashboard';
import { requireFinance } from '@/lib/finance/access';
import { PROVIDERS } from '@/lib/finance/providers';
import { SHEET_HEADERS } from '@/lib/finance/sheet-mapping';
import { syncState } from '@/lib/finance/reports';
import { dismissAllConflicts, resolveConflict, syncGoogleSheets, verifyGoogleSheets } from '../actions';
import { TREASURER_CATEGORY_NAMES } from '@/lib/finance/sheet-layouts';
import { financeConfig } from '@/lib/finance/config';
import { FinanceTabs, Notice } from '../ui';

const when = (d: Date | null | undefined) => (d ? new Date(d).toLocaleString('en-GB', { timeZone: 'Europe/London' }) : 'Never');

export default async function Integrations({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { access } = await requireFinance('read');
  const sp = await searchParams;
  const g = PROVIDERS.google_sheets.status();
  const x = PROVIDERS.xero.status();
  const { state, openConflicts } = await syncState('google_sheets');
  // "Connected" only after a real successful request, and only if the last attempt did not fail.
  const gLabel = !g.enabled ? 'Not enabled' : !g.configured ? 'Not configured' : state?.running ? 'Sync running' : state?.lastError ? 'Error' : state?.verifiedAt ? 'Connected' : 'Not checked';
  const btn = 'rounded-md px-4 py-2 text-sm font-semibold disabled:opacity-50';
  const fc = financeConfig();
  const treasurer = fc.GOOGLE_SHEETS_LAYOUT === 'treasurer';

  return (
    <>
      <PageTitle title="Integrations" intro="Google Sheets is SDK's financial ledger. Xero is prepared but stays off until SDK approves it." />
      <FinanceTabs current="/staff/finance/integrations" />
      <Notice ok={sp.ok} error={sp.error} />

      <div className="grid gap-6 xl:grid-cols-2">
        <Card title="Google Sheets">
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between gap-4"><dt className="text-slate-500">Status</dt><dd><StatusBadge status={gLabel} /></dd></div>
            <div className="flex justify-between gap-4"><dt className="text-slate-500">Spreadsheet</dt><dd>{state?.sheetTitle ?? '—'}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-slate-500">Last verified connection</dt><dd>{when(state?.verifiedAt)}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-slate-500">Last successful sync</dt><dd>{when(state?.lastSuccessAt)}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-slate-500">Last attempt</dt><dd>{when(state?.lastAttemptAt)}</dd></div>
            {state?.lastResult && <div className="flex justify-between gap-4"><dt className="text-slate-500">Last result</dt><dd>{state.lastResult.pushed} sent · {state.lastResult.pulled} updated · {state.lastResult.created} new · {state.lastResult.conflicts} to review</dd></div>}
          </dl>
          {(g.problem && g.enabled) && <p className="mt-3 rounded-md bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-300">{g.problem}</p>}
          {state?.lastError && <p role="alert" className="mt-3 rounded-md bg-red-50 p-3 text-sm text-red-800 ring-1 ring-red-300">Last error: {state.lastError}</p>}
          {!g.enabled && <p className="mt-3 text-sm text-slate-600">Set <code>GOOGLE_SHEETS_ENABLED=true</code> and the Google settings in <code>.env</code>. See <code>docs/FINANCE.md</code>.</p>}
          {access.manage && (
            <div className="mt-4 flex flex-wrap gap-2">
              <form action={verifyGoogleSheets}><button disabled={!g.configured} className={`${btn} border border-slate-300`}>Test connection</button></form>
              <form action={syncGoogleSheets}><button disabled={!g.configured} className={`${btn} bg-saltire text-white hover:bg-saltire-dark`}>Sync now</button></form>
            </div>
          )}
          <details className="mt-4 text-sm" open={treasurer}>
            <summary className="cursor-pointer font-semibold text-saltire">How the sync works</summary>
            {treasurer ? <ul className="mt-2 list-disc space-y-1 pl-5 text-slate-600">
              <li>The website uses the Treasurer&apos;s <strong>“{fc.GOOGLE_SHEETS_TAB}”</strong> tab directly. Columns A–J are the Treasurer&apos;s; column <strong>K = SDK ID</strong> links each row to the website. The Summary tab keeps working.</li>
              <li><strong>Automatic:</strong> a record saved on the website is written to the Sheet straight away. New or changed rows in the Sheet are picked up whenever someone opens Finance (at most every 2 minutes), or press Sync now.</li>
              <li>New rows typed in the Sheet (column K empty) are checked, added to the website once, and given an SDK ID and a receipt number.</li>
              <li>If a row changed on both sides since the last sync, nothing is overwritten — it appears below for the Treasurer to decide.</li>
              <li>Outstanding (unpaid) records stay on the website until paid. A voided record shows as “[VOID] …” with £0 in the Sheet.</li>
              <li>Category names used in the Sheet: {TREASURER_CATEGORY_NAMES.join(' · ')}</li>
            </ul> : <ul className="mt-2 list-disc space-y-1 pl-5 text-slate-600">
              <li>Every record has a permanent ID in column A. Rows with an ID are matched, never duplicated.</li>
              <li>New rows typed in the Sheet (column A empty) are checked, imported once, and given an ID.</li>
              <li>If a record changed on both the website and the Sheet since the last sync, nothing is overwritten — it appears below for the Treasurer to decide.</li>
              <li>Records cannot be deleted from the website; set the status to <code>void</code>.</li>
              <li>Columns: {SHEET_HEADERS.join(' · ')}</li>
            </ul>}
          </details>
        </Card>

        <Card title="Xero Accounting">
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between gap-4"><dt className="text-slate-500">Status</dt><dd><StatusBadge status="Not enabled" /></dd></div>
          </dl>
          <p className="mt-3 text-sm text-slate-600">{x.problem}</p>
          <p className="mt-2 text-sm text-slate-600">The finance system is built so Xero can be added later without changing these pages. Nothing is sent to Xero.</p>
        </Card>
      </div>


      <Card title={`Needs review (${openConflicts.length})`} className="mt-6" action={access.manage && openConflicts.length > 1 ? <form action={dismissAllConflicts}><button className="rounded border border-slate-300 px-3 py-1.5 text-xs font-semibold">Dismiss all — I fixed the Sheet</button></form> : undefined}>
        {openConflicts.length === 0 ? <p className="text-sm text-slate-600">Nothing to review.</p> : (
          <DataTable caption="Sync items that need review" headers={['Record', 'Problem', 'Sheet values', 'Found', ...(access.manage ? ['Decision'] : [])]} rows={openConflicts.map((c) => [
            c.txId ?? `Row ${c.rowNumber}`, c.reason,
            <details key="v"><summary className="cursor-pointer text-xs text-saltire">Show</summary><p className="mt-1 max-w-md break-words text-xs">{c.sheetValues.filter(Boolean).join(' | ')}</p></details>,
            when(c.createdAt),
            ...(access.manage ? [
              <form key="f" action={resolveConflict} className="flex flex-wrap gap-1">
                <input type="hidden" name="id" value={String(c._id)} />
                {c.txId && c.reason.startsWith('Changed on both') && <>
                  <button name="choice" value="keep_website" className="rounded border border-slate-300 px-2 py-1 text-xs font-semibold">Keep website</button>
                  <button name="choice" value="keep_sheet" className="rounded border border-slate-300 px-2 py-1 text-xs font-semibold">Keep Sheet</button>
                </>}
                <button name="choice" value="dismissed" className="rounded border border-slate-300 px-2 py-1 text-xs font-semibold">I fixed it in the Sheet</button>
              </form>,
            ] : []),
          ])} />
        )}
      </Card>
    </>
  );
}
