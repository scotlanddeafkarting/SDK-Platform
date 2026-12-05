'use client';
import { useEffect, useRef } from 'react';
import { AlertTriangle, Trash2 } from 'lucide-react';

/** SDK-styled confirmation box (replaces the browser pop-up). Cancel is focused first. */
export function ConfirmDialog({ open, title, message, confirmLabel = 'Delete', pending = false, onConfirm, onCancel }: {
  open: boolean; title: string; message: React.ReactNode; confirmLabel?: string; pending?: boolean; onConfirm: () => void; onCancel: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} onCancel={(e) => { e.preventDefault(); onCancel(); }} aria-labelledby="confirm-title"
      className="m-auto w-[min(92vw,28rem)] rounded-xl p-0 shadow-2xl ring-1 ring-slate-200 backdrop:bg-[#0B1628]/70 backdrop:backdrop-blur-sm">
      <div className="h-1.5 bg-red-600" />
      <div className="p-6">
        <div className="flex items-start gap-3">
          <span className="rounded-full bg-red-100 p-2 text-red-600"><AlertTriangle className="h-5 w-5" aria-hidden="true" /></span>
          <div>
            <h2 id="confirm-title" className="text-lg font-bold text-[#0B1628]">{title}</h2>
            <div className="mt-1 text-sm text-slate-600">{message}</div>
          </div>
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" autoFocus onClick={onCancel} className="rounded-md border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-saltire">Cancel</button>
          <button type="button" disabled={pending} onClick={onConfirm} className="inline-flex items-center gap-1.5 rounded-md bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2 disabled:opacity-60">
            <Trash2 className="h-4 w-4" aria-hidden="true" /> {pending ? 'Deleting…' : confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}
