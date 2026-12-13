import Link from "next/link";
import {
  ArrowDownCircle,
  ArrowUpCircle,
  Clock,
  Download,
  Landmark,
  Plus,
} from "lucide-react";
import { Card, PageTitle, Stat } from "@/components/dashboard";
import { requireFinance } from "@/lib/finance/access";
import { TX_CATEGORIES } from "@/lib/finance/constants";
import { formatGBP } from "@/lib/finance/money";
import {
  cleanFy,
  currentBalance,
  financialYears,
  monthly,
  summary,
} from "@/lib/finance/reports";
import { treasurerCategory } from "@/lib/finance/sheet-layouts";
import { FinanceTabs, FyPicker } from "./ui";

export default async function FinanceOverview({
  searchParams,
}: {
  searchParams: Promise<{ fy?: string }>;
}) {
  const { access } = await requireFinance("read");
  const years = await financialYears();
  const fy = cleanFy((await searchParams).fy, years);
  const [s, months, balance] = await Promise.all([
    summary(fy),
    monthly(fy),
    currentBalance(),
  ]);
  const peak = Math.max(1, ...months.flatMap((m) => [m.income, m.expense]));
  const cats = TX_CATEGORIES.map((c) => ({
    ...c,
    total: s.byCategory.get(c.key) ?? 0,
  }))
    .filter((c) => c.total > 0)
    .sort((a, b) => b.total - a.total);
  const catPeak = Math.max(1, ...cats.map((c) => c.total));

  return (
    <>
      <PageTitle
        title="Financial Management"
        intro={
          access.manage
            ? "Treasurer access: you can add and edit records."
            : "Read-only financial oversight."
        }
      >
        <div className="flex flex-wrap items-end gap-2">
          <FyPicker years={years} fy={fy} path="/staff/finance" />
          {access.manage && (
            <Link
              href="/staff/finance/transactions?add=in"
              className="inline-flex items-center gap-1 rounded-md bg-saltire px-3 py-2 text-sm font-semibold text-white hover:bg-saltire-dark"
            >
              <Plus className="h-4 w-4" aria-hidden="true" /> Add money in / out
            </Link>
          )}
        </div>
      </PageTitle>
      <FinanceTabs current="/staff/finance" />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          icon={Landmark}
          label="Current balance"
          value={formatGBP(balance)}
          tone={balance >= 0 ? "blue" : "red"}
          note="All paid money in minus money out"
        />
        <Stat
          icon={ArrowDownCircle}
          label={`Money in (${fy})`}
          value={formatGBP(s.incomePaid)}
          tone="green"
        />
        <Stat
          icon={ArrowUpCircle}
          label={`Money out (${fy})`}
          value={formatGBP(s.expensePaid)}
          tone="red"
        />
        <Stat
          icon={Clock}
          label="Owed to SDK"
          value={formatGBP(s.outstandingIncome)}
          tone="amber"
          note={`${s.outstandingCount} unpaid record(s)`}
        />
      </div>

      {s.records === 0 ? (
        <Card className="mt-6">
          <p className="font-semibold">No records for {fy} yet.</p>
          <p className="mt-1 text-sm text-slate-600">
            {access.manage
              ? 'Add one with "Add money in / out", or add rows to the Treasurer Sheet and click Sync now.'
              : "Records will appear here once the Treasurer adds them."}
          </p>
        </Card>
      ) : (
        <div className="mt-6 grid gap-6 xl:grid-cols-[3fr_2fr]">
          <Card title={`Month by month — ${fy}`}>
            <table className="w-full text-sm">
              <caption className="sr-only">Money in and out per month</caption>
              <thead>
                <tr className="text-left text-xs uppercase text-slate-500">
                  <th className="py-1 font-semibold">Month</th>
                  <th className="py-1 font-semibold" aria-hidden="true"></th>
                  <th className="py-1 text-right font-semibold">In</th>
                  <th className="py-1 text-right font-semibold">Out</th>
                  <th className="py-1 text-right font-semibold">Net</th>
                </tr>
              </thead>
              <tbody>
                {months.map((m) => (
                  <tr key={m.label} className="border-t border-slate-100">
                    <td className="py-1.5 pr-2 whitespace-nowrap">{m.label}</td>
                    <td className="w-1/2 py-1.5 pr-3" aria-hidden="true">
                      <span
                        className="block h-2 rounded bg-emerald-500"
                        style={{ width: `${(m.income / peak) * 100}%` }}
                      />
                      <span
                        className="mt-1 block h-2 rounded bg-red-400"
                        style={{ width: `${(m.expense / peak) * 100}%` }}
                      />
                    </td>
                    <td className="py-1.5 text-right text-emerald-700">
                      {m.income ? formatGBP(m.income) : "—"}
                    </td>
                    <td className="py-1.5 text-right text-red-600">
                      {m.expense ? formatGBP(m.expense) : "—"}
                    </td>
                    <td className="py-1.5 text-right font-semibold">
                      {m.income || m.expense
                        ? formatGBP(m.income - m.expense)
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-xs text-slate-500">
              <span className="text-emerald-700">■ In</span> ·{" "}
              <span className="text-red-600">■ Out</span> · Paid records only,
              same figures as the Summary tab in the Sheet.
            </p>
          </Card>
          <div className="space-y-6">
            <Card title="By category">
              {cats.length === 0 ? (
                <p className="text-sm text-slate-600">No paid records yet.</p>
              ) : (
                <ul className="space-y-2.5 text-sm">
                  {cats.map((c) => (
                    <li key={c.key}>
                      <div className="flex justify-between gap-2">
                        <span>{treasurerCategory(c.key)}</span>
                        <span
                          className={`font-semibold ${c.type === "income" ? "text-emerald-700" : "text-red-600"}`}
                        >
                          {c.type === "income" ? "+" : "−"}
                          {formatGBP(c.total)}
                        </span>
                      </div>
                      <span
                        aria-hidden="true"
                        className={`mt-1 block h-1.5 rounded ${c.type === "income" ? "bg-emerald-500" : "bg-red-400"}`}
                        style={{ width: `${(c.total / catPeak) * 100}%` }}
                      />
                    </li>
                  ))}
                </ul>
              )}
              <Link
                href={`/staff/finance/budgets?fy=${fy}`}
                className="mt-4 inline-block text-sm font-semibold text-saltire hover:underline"
              >
                Budget vs actual →
              </Link>
            </Card>
            <Card title="Reports">
              <ul className="space-y-2 text-sm">
                <li>
                  <a
                    className="inline-flex items-center gap-2 font-semibold text-saltire hover:underline"
                    href={`/api/finance/export?fy=${fy}`}
                  >
                    <Download className="h-4 w-4" aria-hidden="true" /> All {fy}{" "}
                    records (CSV)
                  </a>
                </li>
                <li>
                  <a
                    className="inline-flex items-center gap-2 font-semibold text-saltire hover:underline"
                    href={`/api/finance/export?fy=${fy}&status=outstanding`}
                  >
                    <Download className="h-4 w-4" aria-hidden="true" /> Owed to
                    SDK (CSV)
                  </a>
                </li>
                <li>
                  <a
                    className="inline-flex items-center gap-2 font-semibold text-saltire hover:underline"
                    href={`/api/finance/export?fy=${fy}&report=categories`}
                  >
                    <Download className="h-4 w-4" aria-hidden="true" /> Totals
                    by category (CSV)
                  </a>
                </li>
              </ul>
            </Card>
          </div>
        </div>
      )}
    </>
  );
}
