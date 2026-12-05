'use client';
import { useState, useTransition } from 'react';
import { Trash2 } from 'lucide-react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { deleteManyFromWebsite } from './actions';

/** Checkbox selection (with Select all) for closed reports, then one SDK-styled confirm. */
export function BulkDelete({ rows }: { rows: { caseNumber: number; label: string; closed: string }[] }) {
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const all = rows.length > 0 && selected.size === rows.length;
  const toggle = (n: number) => setSelected((s) => { const x = new Set(s); if (x.has(n)) x.delete(n); else x.add(n); return x; });
  if (rows.length === 0) return <p className="text-sm text-slate-500">No closed reports to delete.</p>;
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input type="checkbox" checked={all} onChange={() => setSelected(all ? new Set() : new Set(rows.map((r) => r.caseNumber)))} className="h-4 w-4" />
          Select all ({rows.length})
        </label>
        <button type="button" disabled={selected.size === 0} onClick={() => setOpen(true)} className="inline-flex items-center gap-1.5 rounded-md bg-red-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-40">
          <Trash2 className="h-4 w-4" aria-hidden="true" /> Delete selected ({selected.size})
        </button>
      </div>
      <ul className="divide-y divide-slate-100 rounded-lg ring-1 ring-slate-200">
        {rows.map((r) => (
          <li key={r.caseNumber}>
            <label className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-mist">
              <input type="checkbox" checked={selected.has(r.caseNumber)} onChange={() => toggle(r.caseNumber)} className="h-4 w-4" />
              <span className="font-semibold">#{r.caseNumber}</span><span className="flex-1 text-slate-600">{r.label}</span><span className="text-xs text-slate-500">Closed {r.closed}</span>
            </label>
          </li>
        ))}
      </ul>
      <ConfirmDialog open={open} pending={pending} confirmLabel={`Delete ${selected.size}`}
        title={`Delete ${selected.size} report${selected.size === 1 ? '' : 's'}?`}
        message={<>Report{selected.size === 1 ? '' : 's'} {[...selected].sort((a, b) => a - b).map((n) => `#${n}`).join(', ')} will be deleted permanently, with their conversation copies, staff notes and #moderator-logs messages. This cannot be undone.</>}
        onCancel={() => setOpen(false)}
        onConfirm={() => start(async () => { const fd = new FormData(); for (const n of selected) fd.append('caseNumber', String(n)); await deleteManyFromWebsite(fd); setSelected(new Set()); setOpen(false); })} />
    </>
  );
}
