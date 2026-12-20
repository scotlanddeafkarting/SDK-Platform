'use client';
import { Turnstile } from '@/components/Turnstile';
import { useActionState, useState } from 'react';
import { CheckCircle2, Mail, MessageCircle, Send, TriangleAlert } from 'lucide-react';

const METHODS = [
  { key: 'email', label: 'Email', Icon: Mail },
  { key: 'whatsapp', label: 'WhatsApp', Icon: MessageCircle },
] as const;
import { sendEnquiry, type ContactState } from './actions';

const field = 'mt-1 w-full rounded-md border border-[#42688d] bg-[#071426] px-3 py-2.5 text-white placeholder:text-white/40';

export function ContactForm({ topics, initialTopic }: { topics: { key: string; label: string }[]; initialTopic: string }) {
  const [state, action, pending] = useActionState<ContactState, FormData>(sendEnquiry, { ok: false, message: '' });
  const err = (k: string) => state.errors?.[k];
  const [human, setHuman] = useState(false);
  const [checkError, setCheckError] = useState('');
  const [method, setMethod] = useState<(typeof METHODS)[number]['key']>('email');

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
      <label className="text-sm font-semibold">Your email address
        <input name="replyTo" type="email" autoComplete="email" maxLength={120} className={field} aria-invalid={!!err('replyTo')} />
        {err('replyTo') && <span className="mt-1 block text-sm text-red-300">{err('replyTo')}</span>}
      </label>
      <fieldset>
        <legend className="text-sm font-semibold">How should we reply? <span className="font-normal text-white/60">(always in writing)</span></legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {METHODS.map(({ key, label, Icon }) => (
            <label key={key} className={`flex cursor-pointer items-center gap-2 rounded-md border px-4 py-2 text-sm font-semibold focus-within:ring-2 focus-within:ring-sky-400 ${method === key ? 'border-sky-400 bg-saltire/30' : 'border-white/25 hover:border-white/50'}`}>
              <input type="radio" name="replyMethod" value={key} checked={method === key} onChange={() => setMethod(key)} className="sr-only" />
              <Icon className="h-4 w-4" aria-hidden="true" /> {label}
            </label>
          ))}
        </div>
      </fieldset>
      {method !== 'email' && (
        <label className="text-sm font-semibold">Your mobile number <span className="font-normal text-white/60">(UK mobile with WhatsApp — used only to reply to this message)</span>
          <input name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="07700 900123" maxLength={20} className={field} aria-invalid={!!err('phone')} />
          {err('phone') && <span className="mt-1 block text-sm text-red-300">{err('phone')}</span>}
        </label>
      )}
      <label className="text-sm font-semibold">Your message
        <textarea name="message" rows={6} maxLength={2000} className={field} aria-invalid={!!err('message')} />
        {err('message') && <span className="mt-1 block text-sm text-red-300">{err('message')}</span>}
      </label>
      {/* Spam trap: hidden from people and screen readers */}
      <div aria-hidden="true" className="absolute left-[-9999px]"><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
      <p className="text-xs text-white/60">If you are under 18, please ask a parent or guardian to contact SDK with you. Do not include medical or bank details.</p>
      <Turnstile action="contact" resetKey={state} onStatusChange={(ok) => { setHuman(ok); if (ok) setCheckError(''); }} onError={setCheckError} />
      {checkError && <p role="alert" className="text-sm text-red-300">{checkError}</p>}
      <button type="submit" disabled={pending || !human} className="inline-flex w-fit items-center gap-2 rounded-md bg-saltire px-6 py-3 font-bold hover:bg-saltire-light disabled:opacity-60">
        <Send className="h-5 w-5" aria-hidden="true" /> {pending ? 'Sending…' : 'Send message'}
      </button>
    </form>
  );
}
