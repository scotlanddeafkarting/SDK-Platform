import Link from 'next/link';
import { CheckCircle2, RefreshCw, TriangleAlert } from 'lucide-react';
import { getCurrentUser } from '@/lib/auth/session';
import { financeAccess } from '@/lib/finance/access';
import { PROVIDERS } from '@/lib/finance/providers';
import { syncState } from '@/lib/finance/reports';
import { syncGoogleSheets } from './actions';
import { TX_CATEGORIES, TX_METHODS, TX_STATUSES, METHOD_LABEL, STATUS_LABEL } from '@/lib/finance/constants';
import { isoDate, penceToDecimal } from '@/lib/finance/money';
import { treasurerCategory } from '@/lib/finance/sheet-layouts';

export const input = 'w-full rounded-md border border-slate-300 px-3 py-2 text-sm';

export const FINANCE_TABS = [
  { href: '/staff/finance', label: 'Overview' },
  { href: '/staff/finance/transactions', label: 'Transactions' },
  { href: '/staff/finance/invoices', label: 'Invoices & Receipts' },
  { href: '/staff/finance/membership', label: 'Membership payments' },
  { href: '/staff/finance/budgets', label: 'Budgets' },
  { href: '/staff/finance/integrations', label: 'Google Sheet' },
];

/** Finance section tabs. The Google Sheet bar shows on the main lists only, not on single records. */
export function FinanceTabs({ current, sync = true }: { current: string; sync?: boolean }) {
  return (
    <>
    {sync && <SyncBar current={current} />}
    <nav aria-label="Finance sections" className="mb-6 flex flex-wrap gap-2 border-b border-slate-200 pb-3">
      {FINANCE_TABS.map((t) => {
        const on = t.href === current;
        return <Link key={t.href} href={t.href} aria-current={on ? 'page' : undefined} className={`rounded-md px-3 py-1.5 text-sm font-semibold ${on ? 'bg-saltire text-white' : 'text-slate-600 hover:bg-mist'}`}>{t.label}</Link>;
      })}
    </nav>
    </>
  );
}

const when = (d: Date | null | undefined) => (d ? new Date(d).toLocaleString('en-GB', { timeZone: 'Europe/London', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'never');

/** Google Sheet status shown at the top of every finance page, with Sync now for the Treasurer. */
async function SyncBar({ current }: { current: string }) {
  const g = PROVIDERS.google_sheets.status();
  if (!g.enabled) return null;
  const [{ state, openConflicts }, user] = await Promise.all([syncState('google_sheets'), getCurrentUser()]);
  const canSync = !!user && financeAccess(user).manage && g.configured;
  const tone = !g.configured || state?.lastError ? 'red' : openConflicts.length ? 'amber' : 'green';
  const styles = { green: 'border-emerald-300 bg-emerald-50 text-emerald-900', amber: 'border-amber-300 bg-amber-50 text-amber-900', red: 'border-red-300 bg-red-50 text-red-800' }[tone];
  const text = !g.configured ? 'Google Sheet not set up' : state?.lastError ? 'Google Sheet sync failed' : openConflicts.length ? `Google Sheet: ${openConflicts.length} to review` : 'Google Sheet in sync';
  return (
    <div role="status" className={`mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border px-4 py-2.5 text-sm ${styles}`}>
      <span className="font-semibold">● {text}</span>
      <span className="opacity-80">Last sync {when(state?.lastSuccessAt)}</span>
      {openConflicts.length > 0 && <Link href="/staff/finance/integrations" className="font-semibold underline">Review</Link>}
      {canSync && (
        <form action={syncGoogleSheets} className="ml-auto">
          <input type="hidden" name="returnTo" value={current} />
          <button type="submit" className="inline-flex min-h-8 items-center gap-1.5 rounded-md border border-current px-3 text-xs font-semibold"><RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Sync now</button>
        </form>
      )}
    </div>
  );
}

/** Shows the result of the last action (from ?ok= / ?error= in the address). */
export function Notice({ ok, error }: { ok?: string; error?: string }) {
  if (error) return <p role="alert" className="mb-4 flex items-start gap-2 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800"><TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />{error}</p>;
  if (ok) return <p role="status" className="mb-4 flex items-start gap-2 rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-900"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />{ok}</p>;
  return null;
}

export function FyPicker({ years, fy, path, extra = {} }: { years: string[]; fy: string; path: string; extra?: Record<string, string> }) {
  return (
    <form method="get" action={path} className="flex items-end gap-2">
      {Object.entries(extra).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <label className="text-xs font-semibold">Financial year
        <select name="fy" defaultValue={fy} className={`mt-1 ${input}`}>{years.map((y) => <option key={y} value={y}>{y}</option>)}</select>
      </label>
      <button type="submit" className="rounded-md border border-slate-300 px-3 py-2 text-sm font-semibold">Show</button>
    </form>
  );
}

export interface TxFormValues {
  txId?: string; version?: number; category?: string; amountPence?: number; date?: Date; description?: string;
  counterparty?: string; memberAccountId?: string | null; eventRef?: string | null; method?: string; status?: string;
}

/** Create/edit form for a transaction. Server-side validation happens in actions.ts. */
export function TxForm({ action, values = {}, members, submitLabel, dir }: { action: (fd: FormData) => Promise<void>; values?: TxFormValues; members: { id: string; label: string }[]; submitLabel: string; dir?: 'income' | 'expense' }) {
  const show = (t: string) => !dir || dir === t;
  return (
    <form action={action} className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
      {values.txId && <><input type="hidden" name="txId" value={values.txId} /><input type="hidden" name="version" value={values.version} /></>}
      <label className="text-xs font-semibold">Category (sets income or expense)
        <select name="category" required defaultValue={values.category ?? (dir === 'expense' ? 'stationery' : 'membership_new')} className={`mt-1 ${input}`}>
          {show('income') && <optgroup label="Money in">{TX_CATEGORIES.filter((c) => c.type === 'income').map((c) => <option key={c.key} value={c.key}>{treasurerCategory(c.key)}</option>)}</optgroup>}
          {show('expense') && <optgroup label="Money out">{TX_CATEGORIES.filter((c) => c.type === 'expense').map((c) => <option key={c.key} value={c.key}>{treasurerCategory(c.key)}</option>)}</optgroup>}
        </select>
      </label>
      <label className="text-xs font-semibold">Amount (£)
        <input name="amount" required inputMode="decimal" pattern="^£?\d{1,7}(\.\d{1,2})?$" placeholder="25.00" defaultValue={values.amountPence ? penceToDecimal(values.amountPence) : ''} className={`mt-1 ${input}`} />
      </label>
      <label className="text-xs font-semibold">Date
        <input type="date" name="date" required defaultValue={values.date ? isoDate(values.date) : isoDate(new Date())} className={`mt-1 ${input}`} />
      </label>
      <label className="text-xs font-semibold">Status
        <select name="status" defaultValue={values.status ?? 'paid'} className={`mt-1 ${input}`}>{TX_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}</select>
      </label>
      <label className="text-xs font-semibold md:col-span-2">Description
        <input name="description" required maxLength={300} defaultValue={values.description ?? ''} className={`mt-1 ${input}`} />
      </label>
      <label className="text-xs font-semibold">Notes (who paid / who was paid)
        <input name="counterparty" maxLength={120} defaultValue={values.counterparty ?? ''} className={`mt-1 ${input}`} />
      </label>
      <label className="text-xs font-semibold">Method
        <select name="method" defaultValue={values.method ?? 'bank_transfer'} className={`mt-1 ${input}`}>{TX_METHODS.map((m) => <option key={m} value={m}>{METHOD_LABEL[m]}</option>)}</select>
      </label>
      <label className="text-xs font-semibold md:col-span-2">Linked member (shows in their portal)
        <select name="memberAccountId" defaultValue={values.memberAccountId ?? ''} className={`mt-1 ${input}`}>
          <option value="">— Not linked —</option>
          {members.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
        </select>
      </label>
      <label className="text-xs font-semibold md:col-span-2">Event (for event fees)
        <input name="eventRef" maxLength={120} placeholder="e.g. 2027 Round 1 — Larkhall" defaultValue={values.eventRef ?? ''} className={`mt-1 ${input}`} />
      </label>
      <p className="text-xs text-slate-500 md:col-span-2 xl:col-span-3">Never enter bank account numbers or card details. Records cannot be deleted — set the status to Void instead.</p>
      <div className="flex justify-end"><button type="submit" className="rounded-md bg-saltire px-5 py-2 text-sm font-semibold text-white hover:bg-saltire-dark">{submitLabel}</button></div>
    </form>
  );
}
