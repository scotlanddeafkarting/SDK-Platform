import Link from 'next/link';
import { ArrowDownCircle, ArrowUpCircle, Clock, Download, Scale } from 'lucide-react';
import { Card, DataTable, PageTitle, Stat, StatusBadge } from '@/components/dashboard';
import { requireFinance } from '@/lib/finance/access';
import { TX_CATEGORIES, categoryLabel } from '@/lib/finance/constants';
import { formatGBP } from '@/lib/finance/money';
import { PROVIDERS } from '@/lib/finance/providers';
import { cleanFy, financialYears, summary, syncState } from '@/lib/finance/reports';
import { FinanceTabs, FyPicker } from './ui';

export default async function FinanceOverview({ searchParams }: { searchParams: Promise<{ fy?: string }> }) {
  const { access } = await requireFinance('read');
  const years = await financialYears();
  const fy = cleanFy((await searchParams).fy, years);
  const [s, gs] = await Promise.all([summary(fy), syncState('google_sheets')]);
  const google = PROVIDERS.google_sheets.status();
  const budgetRows = TX_CATEGORIES.map((c) => ({ c, budget: s.budgets.find((b) => b.category === c.key)?.amountPence ?? null, actual: s.byCategory.get(c.key) ?? 0 }))
    .filter((r) => r.budget !== null || r.actual > 0);

  return (
    <>
      <PageTitle title="Financial Management" intro={access.manage ? 'Treasurer access: you can add and edit records.' : 'Read-only financial oversight.'}>
        <FyPicker years={years} fy={fy} path="/staff/finance" />
      </PageTitle>
      <FinanceTabs current="/staff/finance" />

      {s.records === 0 ? (
        <Card>
          <p className="font-semibold">No financial records for {fy} yet.</p>
          <p className="mt-1 text-sm text-slate-600">
            {access.manage ? <>Add the first record under <Link href="/staff/finance/transactions" className="font-semibold text-saltire hover:underline">Transactions</Link>, or connect the Google Sheet under <Link href="/staff/finance/integrations" className="font-semibold text-saltire hover:underline">Integrations</Link>.</> : 'Records will appear here once the Treasurer adds them.'}
          </p>
        </Card>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat icon={ArrowDownCircle} label="Income received" value={formatGBP(s.incomePaid)} tone="green" />
            <Stat icon={ArrowUpCircle} label="Expenditure paid" value={formatGBP(s.expensePaid)} tone="red" />
            <Stat icon={Scale} label="Net position" value={formatGBP(s.net)} tone={s.net >= 0 ? 'green' : 'red'} note="Paid income minus paid expenditure" />
            <Stat icon={Clock} label="Outstanding to collect" value={formatGBP(s.outstandingIncome)} tone="amber" note={`${s.outstandingCount} unpaid record(s)`} />
          </div>
          <div className="mt-6 grid gap-6 xl:grid-cols-[2fr_1fr]">
            <Card title={`Budget vs actual — ${fy}`} action={<Link href={`/staff/finance/budgets?fy=${fy}`} className="text-sm font-semibold text-saltire hover:underline">Budgets</Link>}>
              {budgetRows.length === 0 ? <p className="text-sm text-slate-600">No budgets set and no paid records yet.</p> : (
                <DataTable caption="Budget versus actual by category" headers={['Category', 'Type', 'Budget', 'Actual (paid)', 'Difference']} rows={budgetRows.map(({ c, budget, actual }) => [
                  categoryLabel(c.key), c.type === 'income' ? 'Income' : 'Expenditure', budget === null ? '—' : formatGBP(budget), formatGBP(actual),
                  budget === null ? '—' : <span key="d" className={(c.type === 'income' ? actual >= budget : actual <= budget) ? 'text-emerald-700' : 'text-red-600'}>{formatGBP(actual - budget)}</span>,
                ])} />
              )}
            </Card>
            <Card title="Reports">
              <ul className="space-y-2 text-sm">
                <li><a className="inline-flex items-center gap-2 font-semibold text-saltire hover:underline" href={`/api/finance/export?fy=${fy}`}><Download className="h-4 w-4" aria-hidden="true" /> Export all {fy} transactions (CSV)</a></li>
                <li><a className="inline-flex items-center gap-2 font-semibold text-saltire hover:underline" href={`/api/finance/export?fy=${fy}&status=outstanding`}><Download className="h-4 w-4" aria-hidden="true" /> Export outstanding payments (CSV)</a></li>
                <li><a className="inline-flex items-center gap-2 font-semibold text-saltire hover:underline" href={`/api/finance/export?fy=${fy}&report=categories`}><Download className="h-4 w-4" aria-hidden="true" /> Export income & expenditure by category (CSV)</a></li>
              </ul>
            </Card>
          </div>
        </>
      )}

      <Card title="Google Sheets ledger" className="mt-6" action={<Link href="/staff/finance/integrations" className="text-sm font-semibold text-saltire hover:underline">Manage</Link>}>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <StatusBadge status={!google.enabled ? 'Not enabled' : !google.configured ? 'Not configured' : gs.state?.lastError ? 'Error' : gs.state?.verifiedAt ? 'Connected' : 'Not checked'} />
          <span className="text-slate-600">Last successful sync: {gs.state?.lastSuccessAt ? new Date(gs.state.lastSuccessAt).toLocaleString('en-GB', { timeZone: 'Europe/London' }) : 'never'}</span>
          {gs.openConflicts.length > 0 && <StatusBadge status={`${gs.openConflicts.length} to review`} />}
        </div>
      </Card>
    </>
  );
}
