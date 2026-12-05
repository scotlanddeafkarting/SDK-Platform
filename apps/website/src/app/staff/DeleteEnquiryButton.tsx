'use client';
import { useRef } from 'react';
import { useFormStatus } from 'react-dom';
import { AlertTriangle, Trash2 } from 'lucide-react';
import { deleteEnquiry } from './enquiry-actions';

function ConfirmButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="inline-flex items-center gap-1.5 rounded-md bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2 disabled:opacity-60">
      <Trash2 className="h-4 w-4" aria-hidden="true" /> {pending ? 'Deleting…' : 'Delete message'}
    </button>
  );
}

/** Delete button with an SDK-styled confirmation box (replaces the browser pop-up). */
export function DeleteEnquiryButton({ id, from }: { id: string; from?: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = `del-title-${id}`;
  return (
    <>
      <button type="button" onClick={() => dialog.current?.showModal()} className="inline-flex items-center gap-1 rounded border border-red-300 px-3 py-1 text-xs font-semibold text-red-700 hover:bg-red-50 focus:outline-none focus:ring-2 focus:ring-red-500">
        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Delete
      </button>
      <dialog ref={dialog} aria-labelledby={titleId} className="m-auto w-[min(92vw,26rem)] rounded-xl p-0 shadow-2xl ring-1 ring-slate-200 backdrop:bg-[#0B1628]/70 backdrop:backdrop-blur-sm">
        <div className="h-1.5 bg-red-600" />
        <div className="p-6">
          <div className="flex items-start gap-3">
            <span className="rounded-full bg-red-100 p-2 text-red-600"><AlertTriangle className="h-5 w-5" aria-hidden="true" /></span>
            <div>
              <h2 id={titleId} className="text-lg font-bold text-[#0B1628]">Delete this message?</h2>
              <p className="mt-1 text-sm text-slate-600">
                {from ? <>The message from <strong>{from}</strong> will be deleted permanently.</> : 'This message will be deleted permanently.'} This cannot be undone.
              </p>
            </div>
          </div>
          <form action={deleteEnquiry} className="mt-6 flex justify-end gap-2">
            <input type="hidden" name="id" value={id} />
            <button type="button" autoFocus onClick={() => dialog.current?.close()} className="rounded-md border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-saltire">
              Cancel
            </button>
            <ConfirmButton />
          </form>
        </div>
      </dialog>
    </>
  );
}
