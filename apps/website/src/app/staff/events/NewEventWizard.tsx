'use client';

import Link from 'next/link';
import { useRef, useState, type ReactNode } from 'react';

/**
 * New event, steps 2–4 (step 1, the type, is picked before this opens).
 * All boxes sit in one form; only the current step is shown. "Next" checks the boxes of the
 * current step first, so nobody reaches "Save" with a missing box.
 */
const STEPS = ['Type', 'Details', 'Payment', 'Check & save'] as const;

export function Stepper({ at }: { at: number }) {
  return (
    <ol className="mt-4 flex flex-wrap gap-x-6 gap-y-2" aria-label="Steps">
      {STEPS.map((s, i) => (
        <li key={s} className="flex items-center gap-2 text-sm font-bold" aria-current={i === at ? 'step' : undefined}>
          <span
            className={`flex h-7 w-7 items-center justify-center rounded-full text-xs ${i <= at ? 'bg-saltire text-white' : 'text-slate-500 ring-1 ring-slate-300'}`}
          >
            {i < at ? '✓' : i + 1}
          </span>
          <span className={i <= at ? 'text-ink' : 'text-slate-500'}>{s}</span>
        </li>
      ))}
    </ol>
  );
}

const SUMMARY: [string, string][] = [
  ['name', 'Name'],
  ['circuit', 'Circuit'],
  ['startsAt', 'When (UK)'],
  ['capacity', 'Places'],
  ['hostClub', 'Host club'],
  ['country', 'Country'],
  ['fee', 'Entry fee £'],
  ['feeText', 'Entry fee'],
  ['payInfo', 'Link / how to pay'],
];

export function NewEventWizard({
  action,
  typeLabel,
  backHref,
  details,
  payment,
  payLabels,
  canPublish,
  startPublic,
}: {
  action: (fd: FormData) => Promise<void>;
  typeLabel: string;
  backHref: string;
  details: ReactNode;
  payment: ReactNode;
  payLabels: Record<string, string>;
  canPublish: boolean;
  startPublic: boolean;
}) {
  const [step, setStep] = useState(1);
  const [summary, setSummary] = useState<[string, string][]>([]);
  const form = useRef<HTMLFormElement>(null);
  const panes = useRef<(HTMLDivElement | null)[]>([]);

  const next = () => {
    const pane = panes.current[step];
    const boxes = pane ? Array.from(pane.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('input, select, textarea')) : [];
    const bad = boxes.find((b) => !b.checkValidity());
    if (bad) {
      bad.reportValidity();
      return;
    }
    if (step === 2 && form.current) {
      const fd = new FormData(form.current);
      const rows: [string, string][] = [['Type', typeLabel]];
      for (const [k, label] of SUMMARY) {
        const v = fd.get(k);
        if (k === 'capacity') rows.push([label, typeof v === 'string' && v ? v : 'No limit']);
        else if (typeof v === 'string' && v) rows.push([label, k === 'startsAt' ? v.replace('T', ' at ') : v]);
      }
      const pay = fd.get('payMethod');
      if (typeof pay === 'string') rows.push(['How people pay', payLabels[pay] ?? pay]);
      setSummary(rows);
    }
    setStep(step + 1);
  };

  return (
    <form ref={form} action={action}>
      <Stepper at={step} />
      <div className="mt-5">
        <div ref={(el) => void (panes.current[1] = el)} hidden={step !== 1} className="grid gap-3 sm:grid-cols-2">
          {details}
        </div>
        <div ref={(el) => void (panes.current[2] = el)} hidden={step !== 2} className="grid gap-3 sm:grid-cols-2">
          {payment}
        </div>
        <div hidden={step !== 3}>
          <dl className="divide-y divide-slate-200 text-sm">
            {summary.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 py-2">
                <dt className="text-slate-500">{k}</dt>
                <dd className="text-right font-semibold text-ink">{v}</dd>
              </div>
            ))}
          </dl>
          {canPublish ? (
            <fieldset className="mt-4 rounded-lg border border-[#2f6db3] p-4">
              <legend className="px-1 text-sm font-bold text-saltire">Who can see this event?</legend>
              {(
                [
                  ['0', 'Members only', 'Member Portal and Discord. Not on the public website.'],
                  ['1', 'Members and public website', 'Visitors also see the name, type, date, time, venue and status.'],
                ] as const
              ).map(([value, label, hint]) => (
                <label
                  key={value}
                  className="mt-2 flex cursor-pointer items-start gap-3 rounded-lg p-3 ring-1 ring-slate-200 has-[:checked]:outline-2 has-[:checked]:outline-[#58b7ff]"
                >
                  <input type="radio" name="showOnWebsite" value={value} defaultChecked={(value === '1') === startPublic} className="mt-0.5 h-5 w-5 shrink-0" />
                  <span>
                    <span className="block text-sm font-bold text-ink">{label}</span>
                    <span className="mt-0.5 block text-sm text-slate-600">{hint}</span>
                  </span>
                </label>
              ))}
            </fieldset>
          ) : (
            <p className="mt-4 rounded-lg bg-mist p-3 text-sm">
              <strong>Members only.</strong> Staff who can publish events can also show it on the public website later.
            </p>
          )}
          <p className="mt-3 text-xs text-slate-500">
            Saved as <strong>Draft</strong>. Nothing shows to members, visitors or Discord until you press Publish. If saving fails, what you typed stays in the form.
          </p>
        </div>
      </div>
      <div className="mt-6 flex justify-between gap-2">
        {step === 1 ? (
          <Link href={backHref} className="inline-flex h-10 items-center rounded-md px-4 text-sm font-semibold ring-1 ring-slate-300">
            ‹ Back
          </Link>
        ) : (
          <button type="button" onClick={() => setStep(step - 1)} className="h-10 rounded-md px-4 text-sm font-semibold ring-1 ring-slate-300">
            ‹ Back
          </button>
        )}
        {step < 3 ? (
          <button type="button" onClick={next} className="h-10 rounded-md bg-saltire px-5 text-sm font-semibold text-white hover:bg-saltire-dark">
            Next ›
          </button>
        ) : (
          <button type="submit" className="h-10 rounded-md bg-saltire px-5 text-sm font-semibold text-white hover:bg-saltire-dark">
            Save as draft
          </button>
        )}
      </div>
    </form>
  );
}
