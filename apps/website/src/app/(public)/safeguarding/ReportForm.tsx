'use client';
import { Turnstile } from '@/components/Turnstile';
import { useActionState, useState } from 'react';
import { CheckCircle2, Send, TriangleAlert } from 'lucide-react';
import { sendSafeguardingReport, type ReportState } from './actions';

const field = 'mt-1 w-full rounded-md border border-[#42688d] bg-[#071426] px-3 py-2.5 text-white placeholder:text-white/40';

export function ReportForm({ roles }: { roles: { key: string; label: string }[] }) {
  const [state, action, pending] = useActionState<ReportState, FormData>(sendSafeguardingReport, { ok: false, message: '' });
  const err = (k: string) => state.errors?.[k];
  const [human, setHuman] = useState(false);
  const [checkError, setCheckError] = useState('');
  const Err = ({ k }: { k: string }) => (err(k) ? <span className="mt-1 block text-sm text-red-300">{err(k)}</span> : null);

  if (state.ok) {
    return (
      <div role="status" className="flex items-start gap-3 rounded-xl border border-emerald-400/50 bg-emerald-500/10 p-6">
        <CheckCircle2 className="h-7 w-7 shrink-0 text-emerald-300" aria-hidden="true" />
        <div>
          <p className="text-lg font-bold">Report sent</p>
          <p className="mt-1 text-white/85">{state.message}</p>
          {state.reference && <p className="mt-2 text-white/85">Your reference: <strong className="font-mono">{state.reference}</strong>. Keep this if you want to follow up.</p>}
        </div>
      </div>
    );
  }

  return (
    <form action={action} noValidate className="grid gap-4">
      {state.message && <p role="alert" className="flex items-center gap-2 rounded-lg border border-red-400/60 bg-red-500/10 p-3 text-sm text-red-100"><TriangleAlert className="h-4 w-4 shrink-0" aria-hidden="true" />{state.message}</p>}
      <div className="grid gap-4 md:grid-cols-2">
        <label className="text-sm font-semibold">Who are you?
          <select name="reporterRole" defaultValue="member" className={field} aria-invalid={!!err('reporterRole')}>
            {roles.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
          </select>
          <Err k="reporterRole" />
        </label>
        <fieldset>
          <legend className="text-sm font-semibold">Is a young person (under 18) involved?</legend>
          <div className="mt-2 flex gap-2">
            {[['yes', 'Yes'], ['no', 'No'], ['unsure', 'Not sure']].map(([v, l]) => (
              <label key={v} className="flex cursor-pointer items-center gap-2 rounded-md border border-white/25 px-3 py-2 text-sm font-semibold has-[:checked]:border-sky-400 has-[:checked]:bg-saltire/30 focus-within:ring-2 focus-within:ring-sky-400">
                <input type="radio" name="involvesUnder18" value={v} className="sr-only" /> {l}
              </label>
            ))}
          </div>
          <Err k="involvesUnder18" />
        </fieldset>
      </div>
      <label className="text-sm font-semibold">What happened? <span className="font-normal text-white/60">(in your own words — spelling and grammar do not matter)</span>
        <textarea name="whatHappened" rows={7} maxLength={4000} className={field} aria-invalid={!!err('whatHappened')} />
        <Err k="whatHappened" />
      </label>
      <div className="grid gap-4 md:grid-cols-3">
        <label className="text-sm font-semibold">Who is the concern about? <span className="font-normal text-white/60">(optional)</span>
          <input name="concernAbout" maxLength={200} className={field} />
        </label>
        <label className="text-sm font-semibold">When? <span className="font-normal text-white/60">(optional)</span>
          <input name="whenHappened" maxLength={100} placeholder="e.g. Saturday 21 Nov, afternoon" className={field} />
        </label>
        <label className="text-sm font-semibold">Where? <span className="font-normal text-white/60">(optional)</span>
          <input name="whereHappened" maxLength={150} placeholder="e.g. Larkhall, Discord" className={field} />
        </label>
      </div>
      <div className="rounded-lg border border-white/15 bg-white/[0.03] p-4">
        <p className="text-sm font-semibold">Your details <span className="font-normal text-white/60">(optional — leave empty to report anonymously)</span></p>
        <p className="mt-1 text-xs text-white/60">If you give your email, the Safeguarding Lead can reply and ask questions. Anonymous reports are harder to follow up.</p>
        <div className="mt-3 grid gap-4 md:grid-cols-2">
          <label className="text-sm font-semibold">Your name<input name="reporterName" autoComplete="name" maxLength={80} className={field} /></label>
          <label className="text-sm font-semibold">Your email<input name="reporterEmail" type="email" autoComplete="email" maxLength={120} className={field} aria-invalid={!!err('reporterEmail')} /><Err k="reporterEmail" /></label>
        </div>
      </div>
      <div aria-hidden="true" className="absolute left-[-9999px]"><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
      <Turnstile action="safeguarding" resetKey={state} onStatusChange={(ok) => { setHuman(ok); if (ok) setCheckError(''); }} onError={setCheckError} />
      {checkError && <p role="alert" className="text-sm text-red-300">{checkError}</p>}
      <button type="submit" disabled={pending || !human} className="inline-flex w-fit items-center gap-2 rounded-md bg-saltire px-6 py-3 font-bold hover:bg-saltire-light disabled:opacity-60">
        <Send className="h-5 w-5" aria-hidden="true" /> {pending ? 'Sending…' : 'Send report securely'}
      </button>
    </form>
  );
}
