'use client';
import { useActionState, useState } from 'react';
import { CheckCircle2, Send, TriangleAlert } from 'lucide-react';
import { sendEnquiry, type ContactState } from './actions';

const field = 'mt-1 w-full rounded-md border border-[#42688d] bg-[#071426] px-3 py-2.5 text-white placeholder:text-white/40';

export function ContactForm({ topics, initialTopic }: { topics: { key: string; label: string }[]; initialTopic: string }) {
  const [state, action, pending] = useActionState<ContactState, FormData>(sendEnquiry, { ok: false, message: '' });
  const [method, setMethod] = useState<'email' | 'discord'>('email');
  const err = (k: string) => state.errors?.[k];

  if (state.ok) {
    return (
      <div role="status" className="flex items-start gap-3 rounded-xl border border-emerald-400/50 bg-emerald-500/10 p-6">
        <CheckCircle2 className="h-7 w-7 shrink-0 text-emerald-300" aria-hidden="true" />
        <div><p className="text-lg font-bold">Message sent</p><p className="mt-1 text-white/85">{state.message}</p></div>
      </div>
    );
  }

  return (
    <form action={action} noValidate className="grid gap-4">
      {state.message && (
        <p role="alert" className="flex items-center gap-2 rounded-lg border border-red-400/60 bg-red-500/10 p-3 text-sm text-red-100"><TriangleAlert className="h-4 w-4 shrink-0" aria-hidden="true" />{state.message}</p>
      )}
      <label className="text-sm font-semibold">Who is your message for?
        <select name="topic" defaultValue={initialTopic} className={field} aria-invalid={!!err('topic')}>
          {topics.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
        </select>
        {err('topic') && <span className="mt-1 block text-sm text-red-300">{err('topic')}</span>}
      </label>
      <label className="text-sm font-semibold">Your name
        <input name="name" autoComplete="name" maxLength={80} className={field} aria-invalid={!!err('name')} />
        {err('name') && <span className="mt-1 block text-sm text-red-300">{err('name')}</span>}
      </label>
      <fieldset>
        <legend className="text-sm font-semibold">How should we reply? <span className="font-normal text-white/60">(always in writing)</span></legend>
        <div className="mt-2 flex gap-3">
          {(['email', 'discord'] as const).map((m) => (
            <label key={m} className={`flex cursor-pointer items-center gap-2 rounded-md border px-4 py-2 text-sm font-semibold ${method === m ? 'border-saltire-light bg-saltire/30' : 'border-white/25'}`}>
              <input type="radio" name="replyMethod" value={m} checked={method === m} onChange={() => setMethod(m)} /> {m === 'email' ? 'Email' : 'Discord message'}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="text-sm font-semibold">{method === 'email' ? 'Your email address' : 'Your Discord username'}
        <input name="replyTo" type={method === 'email' ? 'email' : 'text'} autoComplete={method === 'email' ? 'email' : 'off'} maxLength={120} className={field} aria-invalid={!!err('replyTo')} />
        {err('replyTo') && <span className="mt-1 block text-sm text-red-300">{err('replyTo')}</span>}
      </label>
      <label className="text-sm font-semibold">Your message
        <textarea name="message" rows={6} maxLength={2000} className={field} aria-invalid={!!err('message')} />
        {err('message') && <span className="mt-1 block text-sm text-red-300">{err('message')}</span>}
      </label>
      {/* Spam trap: hidden from people and screen readers */}
      <div aria-hidden="true" className="absolute left-[-9999px]"><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
      <p className="text-xs text-white/60">If you are under 18, please ask a parent or guardian to contact SDK with you. Do not include medical or bank details.</p>
      <button type="submit" disabled={pending} className="inline-flex w-fit items-center gap-2 rounded-md bg-saltire px-6 py-3 font-bold hover:bg-saltire-light disabled:opacity-60">
        <Send className="h-5 w-5" aria-hidden="true" /> {pending ? 'Sending…' : 'Send message'}
      </button>
    </form>
  );
}
