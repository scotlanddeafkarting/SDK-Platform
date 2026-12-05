'use client';
import { Printer } from 'lucide-react';

export function PrintButton({ label = 'Print or save as PDF' }: { label?: string }) {
  return (
    <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-2 rounded-md border border-slate-300 px-3 py-2 text-sm font-semibold print:hidden">
      <Printer className="h-4 w-4" aria-hidden="true" /> {label}
    </button>
  );
}
