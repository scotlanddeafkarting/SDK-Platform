'use client';
import Link from 'next/link';
import { useState, useTransition } from 'react';
import { Trash2 } from 'lucide-react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { deleteEnquiries } from '../enquiry-actions';

export interface InboxRow { id: string; name: string; topic: string; when: string; preview: string; status: string; method: string; href: string; selected: boolean; canDelete: boolean }

const TONE: Record<string, string> = {
  New: 'bg-blue-50 text-saltire ring-blue-200',
  Replied: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  Closed: 'text-slate-500 ring-slate-200',
};

/** Message list with checkboxes, Select all and one SDK-styled confirm for deleting. */
export function InboxList({ rows, canDelete }: { rows: InboxRow[]; canDelete: boolean }) {
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const deletable = rows.filter((r) => r.canDelete);
  const all = deletable.length > 0 && picked.size === deletable.length;
  const toggle = (id: string) => setPicked((s) => { const x = new Set(s); if (x.has(id)) x.delete(id); else x.add(id); return x; });

  return (
    <>
      {canDelete && (
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input type="checkbox" className="h-4 w-4" checked={all} disabled={deletable.length === 0}
              onChange={() => setPicked(all ? new Set() : new Set(deletable.map((r) => r.id)))} />
            Select all
          </label>
          <button type="button" disabled={picked.size === 0} onClick={() => setOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-md bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-40">
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Delete selected ({picked.size})
          </button>
        </div>
      )}
      {rows.length === 0 ? <p className="p-6 text-sm text-slate-500">No messages here.</p> : (
        <ul className="divide-y divide-slate-100">
          {rows.map((r) => (
            <li key={r.id} className="flex">
              {canDelete && (
                <label className="flex items-center pl-4">
                  <span className="sr-only">Select message from {r.name}</span>
                  <input type="checkbox" className="h-4 w-4" checked={picked.has(r.id)} disabled={!r.canDelete} onChange={() => toggle(r.id)} />
                </label>
              )}
              <Link href={r.href} aria-current={r.selected ? 'true' : undefined}
                className={`block min-w-0 flex-1 px-4 py-3 hover:bg-mist ${r.selected ? 'bg-blue-50 shadow-[inset_3px_0_#58b7ff]' : ''}`}>
                <span className="flex justify-between gap-2"><span className="font-semibold text-ink">{r.name}</span><span className="shrink-0 text-xs text-slate-500">{r.when}</span></span>
                <span className="mt-0.5 block text-xs font-semibold text-saltire">{r.topic}</span>
                <span className="mt-1 block truncate text-sm text-slate-600">{r.preview}</span>
                <span className="mt-2 flex gap-1.5">
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ring-1 ${TONE[r.status] ?? TONE.Closed}`}>{r.status}</span>
                  <span className="rounded-full px-2 py-0.5 text-[11px] font-bold text-slate-600 ring-1 ring-slate-200">{r.method}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog open={open} pending={pending} confirmLabel={`Delete ${picked.size}`}
        title={`Delete ${picked.size} message${picked.size === 1 ? '' : 's'}?`}
        message={<>The selected messages, their staff notes and their Discord alerts will be deleted permanently. This cannot be undone.</>}
        onCancel={() => setOpen(false)}
        onConfirm={() => start(async () => { const fd = new FormData(); for (const id of picked) fd.append('id', id); await deleteEnquiries(fd); setPicked(new Set()); setOpen(false); })} />
    </>
  );
}
