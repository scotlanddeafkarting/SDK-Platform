'use client';
import { useState, useTransition } from 'react';
import { Trash2 } from 'lucide-react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { deleteFromWebsite } from './actions';

export function DeleteReportButton({ caseNumber }: { caseNumber: number }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-red-300 px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-50">
        <Trash2 className="h-4 w-4" aria-hidden="true" /> Delete report
      </button>
      <ConfirmDialog open={open} pending={pending} title={`Delete Report Case #${caseNumber}?`}
        message={<>The record, conversation copy, staff notes and the #moderator-logs message will be deleted permanently. This cannot be undone.</>}
        onCancel={() => setOpen(false)}
        onConfirm={() => start(async () => { const fd = new FormData(); fd.set('caseNumber', String(caseNumber)); await deleteFromWebsite(fd); })} />
    </>
  );
}
