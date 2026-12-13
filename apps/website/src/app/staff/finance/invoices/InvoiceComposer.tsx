'use client';
import { useState } from 'react';
import { FinanceDocument } from '@/components/FinanceDocument';
import { parsePence } from '@/lib/finance/money';

interface Line {
  description: string;
  quantity: string;
  unit: string;
}
const input = 'w-full rounded-md border border-slate-300 px-3 py-2 text-sm';

/** New-invoice form with a live paper preview. Saving is done by the createInvoice server action. */
export function InvoiceComposer({
  action,
  members,
  categories,
  today,
  due,
  nextNo,
}: {
  action: (fd: FormData) => Promise<void>;
  members: { id: string; label: string }[];
  categories: { key: string; label: string }[];
  today: string;
  due: string;
  nextNo: string;
}) {
  const [billTo, setBillTo] = useState('');
  const [issue, setIssue] = useState(today);
  const [dueOn, setDueOn] = useState(due);
  const [lines, setLines] = useState<Line[]>([{ description: '', quantity: '1', unit: '' }]);
  const setLine = (i: number, k: keyof Line, v: string) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, [k]: v } : l)));
  const rows = lines
    .filter((l) => l.description.trim())
    .map((l) => ({
      description: l.description,
      quantity: Math.max(1, Number.parseInt(l.quantity, 10) || 1),
      unitPence: parsePence(l.unit) ?? 0,
    }));
  const total = rows.reduce((s, r) => s + r.quantity * r.unitPence, 0);
  const asDate = (v: string) => new Date(`${v || today}T12:00:00Z`);

  return (
    <div className="flex flex-wrap items-start gap-6">
      <form action={action} className="grid min-w-0 flex-[1_1_380px] gap-3 sm:grid-cols-2">
        <label className="text-xs font-semibold sm:col-span-2">
          Bill to
          <input name="billTo" required maxLength={120} value={billTo} onChange={(e) => setBillTo(e.target.value)} className={`mt-1 ${input}`} />
        </label>
        <label className="text-xs font-semibold">
          Linked member
          <select name="memberAccountId" className={`mt-1 ${input}`}>
            <option value="">— Not linked —</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-semibold">
          Category
          <select name="category" className={`mt-1 ${input}`}>
            {categories.map((c) => (
              <option key={c.key} value={c.key}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-semibold">
          Issue date
          <input type="date" name="issueDate" required value={issue} onChange={(e) => setIssue(e.target.value)} className={`mt-1 ${input}`} />
        </label>
        <label className="text-xs font-semibold">
          Due date
          <input type="date" name="dueDate" required value={dueOn} onChange={(e) => setDueOn(e.target.value)} className={`mt-1 ${input}`} />
        </label>
        <label className="text-xs font-semibold">
          Event (optional)
          <input name="eventRef" maxLength={120} className={`mt-1 ${input}`} />
        </label>
        <label className="text-xs font-semibold">
          Notes (optional)
          <input name="notes" maxLength={500} className={`mt-1 ${input}`} />
        </label>
        <fieldset className="sm:col-span-2">
          <legend className="text-xs font-semibold">Lines</legend>
          {lines.map((l, i) => (
            <div key={i} className="mt-2 grid gap-2 grid-cols-[1fr_70px_100px]">
              <input
                name={`line${i}_description`}
                value={l.description}
                onChange={(e) => setLine(i, 'description', e.target.value)}
                placeholder="Description"
                maxLength={200}
                className={input}
                aria-label={`Line ${i + 1} description`}
              />
              <input
                name={`line${i}_quantity`}
                type="number"
                min={1}
                max={999}
                value={l.quantity}
                onChange={(e) => setLine(i, 'quantity', e.target.value)}
                className={input}
                aria-label={`Line ${i + 1} quantity`}
              />
              <input
                name={`line${i}_unit`}
                inputMode="decimal"
                value={l.unit}
                onChange={(e) => setLine(i, 'unit', e.target.value)}
                placeholder="Unit £"
                className={input}
                aria-label={`Line ${i + 1} unit price`}
              />
            </div>
          ))}
          {lines.length < 5 && (
            <button
              type="button"
              onClick={() => setLines((ls) => [...ls, { description: '', quantity: '1', unit: '' }])}
              className="mt-2 text-sm font-semibold text-saltire hover:underline"
            >
              + Add line
            </button>
          )}
        </fieldset>
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <button type="submit" className="rounded-md bg-saltire px-5 py-2 text-sm font-semibold text-white hover:bg-saltire-dark">
            Save draft
          </button>
          <span className="text-xs text-slate-500">Drafts can be changed. Issuing shows it in the member’s portal.</span>
        </div>
      </form>
      <div className="min-w-0 flex-[1.2_1_440px]">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Live preview</p>
        <FinanceDocument
          kind="Invoice"
          number={`${nextNo} (draft)`}
          date={asDate(issue)}
          due={asDate(dueOn)}
          to={billTo}
          rows={rows.length ? rows : [{ description: '—', quantity: 1, unitPence: 0 }]}
          total={total}
          status="Draft"
          meta={[]}
        />
      </div>
    </div>
  );
}
