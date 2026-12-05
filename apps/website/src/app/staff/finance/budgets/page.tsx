import { Card, PageTitle } from '@/components/dashboard';
import { requireFinance } from '@/lib/finance/access';
import { TX_CATEGORIES } from '@/lib/finance/constants';
import { formatGBP, penceToDecimal } from '@/lib/finance/money';
import { cleanFy, financialYears, summary } from '@/lib/finance/reports';
import { saveBudgets } from '../actions';
import { FinanceTabs, FyPicker, Notice, input } from '../ui';

export default async function Budgets({ searchParams }: { searchParams: Promise<{ fy?: string; ok?: string; error?: string }> }) {
  const { access } = await requireFinance('read');
  const sp = await searchParams;
  const years = await financialYears();
  const fy = cleanFy(sp.fy, years);
  const s = await summary(fy);
  const budgetOf = (k: string) => s.budgets.find((b) => b.category === k)?.amountPence ?? null;

  const section = (type: 'income' | 'expense') => (
    <Card title={type === 'income' ? 'Income budget' : 'Expenditure budget'}>
      <div className="grid gap-3">
        {TX_CATEGORIES.filter((c) => c.type === type).map((c) => {
          const b = budgetOf(c.key);
          const actual = s.byCategory.get(c.key) ?? 0;
          return (
            <div key={c.key} className="grid items-end gap-2 sm:grid-cols-[1fr_140px_140px]">
              <span className="text-sm font-semibold">{c.label}</span>
              {access.manage
                ? <label className="text-xs text-slate-500">Budget £<input name={`budget_${c.key}`} inputMode="decimal" defaultValue={b === null ? '' : penceToDecimal(b)} placeholder="—" className={`mt-1 ${input}`} /></label>
                : <span className="text-sm">{b === null ? '—' : formatGBP(b)}</span>}
              <span className="text-xs text-slate-500">Actual (paid): <strong className="text-sm text-slate-800">{formatGBP(actual)}</strong></span>
            </div>
          );
        })}
      </div>
    </Card>
  );

  const body = <div className="grid gap-6 xl:grid-cols-2">{section('income')}{section('expense')}</div>;
  return (
    <>
      <PageTitle title="Budgets" intro="Set a planned amount per category for each financial year. Leave blank for no budget."><FyPicker years={years} fy={fy} path="/staff/finance/budgets" /></PageTitle>
      <FinanceTabs current="/staff/finance/budgets" />
      <Notice ok={sp.ok} error={sp.error} />
      {access.manage ? (
        <form action={saveBudgets}>
          <input type="hidden" name="fy" value={fy} />
          {body}
          <div className="mt-4 flex justify-end"><button type="submit" className="rounded-md bg-saltire px-5 py-2 text-sm font-semibold text-white hover:bg-saltire-dark">Save {fy} budgets</button></div>
        </form>
      ) : body}
    </>
  );
}
