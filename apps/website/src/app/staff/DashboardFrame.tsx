'use client';
import { useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import type { LayoutItem } from '@/lib/dashboard-widgets';
import { DashboardCustomiser } from './DashboardCustomiser';

export function DashboardFrame({ options, layout, children, saveDashboard, resetDashboard, lockedHint }: { options: { id: string; title: string; permission: string; allowed: boolean }[]; layout: LayoutItem[]; children: React.ReactNode; saveDashboard: (json: string) => Promise<void>; resetDashboard: () => Promise<void>; lockedHint?: string }) {
  const [editing, setEditing] = useState(false);
  return <>
    <div className="mb-4 flex justify-end">
      <button type="button" aria-expanded={editing} onClick={() => setEditing((e) => !e)} className="inline-flex h-10 items-center gap-2 rounded-md bg-saltire px-4 text-sm font-semibold text-white hover:bg-saltire-dark">
        <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />{editing ? 'Close' : 'Customise'}
      </button>
    </div>
    {editing ? <DashboardCustomiser key={JSON.stringify(layout)} options={options} layout={layout} onDone={() => setEditing(false)} saveDashboard={saveDashboard} resetDashboard={resetDashboard} lockedHint={lockedHint} /> : null}
    {children}
  </>;
}
