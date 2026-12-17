'use client';
import { useEffect, useRef, useState, useTransition } from 'react';
import { CheckCircle2, Lock, TriangleAlert } from 'lucide-react';
import { checkStep, STEPS, type ApplicationForm, type StepKey } from '@/lib/membership/form';
import {
  COMMUNICATION, CONTACT_METHODS, COUNTRIES, EVENT_SUPPORT, formatDob, formatMobile, MEDIA_ITEMS, MEDICAL_QUESTIONS, RULE_PARTS, type Category,
} from '@/lib/membership/rules';
import { saveStepAction, signatureAction, submitAction, uploadConsentAction } from './actions';

const input = 'mt-1 block w-full rounded-md border px-3 py-2.5 text-base';
const card = 'mt-5 rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200';
const h2 = 'mb-3 font-display text-sm font-bold uppercase tracking-wide text-ink';

/** Immutable set by path, e.g. setIn(form, 'contacts.nok.mobile', '+44 7…'). */
function setIn<T>(obj: T, path: string, value: unknown): T {
  const [k, ...rest] = path.split('.');
  const o = obj as Record<string, unknown>;
  return { ...o, [k!]: rest.length ? setIn(o[k!], rest.join('.'), value) : value } as T;
}
function getIn(obj: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], obj);
}

export function ApplyWizard({ category, initial, editable, hasSignature, signatureKind, resubmit, discordName }: {
  category: Category; initial: ApplicationForm; editable: string[]; hasSignature: boolean; signatureKind: 'screen' | 'upload'; resubmit: boolean; discordName: string;
}) {
  const steps = STEPS[category];
  const firstEditable = Math.max(0, steps.findIndex((s) => editable.includes(s.key)));
  const [f, setF] = useState(initial);
  const [i, setI] = useState(firstEditable);
  const [tried, setTried] = useState<Record<string, boolean>>({});
  const [server, setServer] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState('');
  const [signed, setSigned] = useState(hasSignature);
  const [sigKind, setSigKind] = useState(signatureKind);
  const [pending, start] = useTransition();
  const step = steps[i]!;
  const locked = !editable.includes(step.key);
  const live = checkStep(step.key, f, category);
  const last = i === steps.length - 1;

  const set = (path: string, value: unknown) => { setF((o) => setIn(o, path, value)); setServer((s) => { const n = { ...s }; delete n[path]; return n; }); };
  /** Format problems show while typing; "required" only after pressing Next. */
  const err = (key: string) => {
    const e = server[key] || live[key];
    if (!e) return '';
    return tried[step.key] || !e.endsWith('is required') ? e : '';
  };
  const toggle = (path: string, item: string) => { const list = (getIn(f, path) as string[]) ?? []; set(path, list.includes(item) ? list.filter((x) => x !== item) : [...list, item]); };

  const go = (to: number) => { setI(to); setMsg(''); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const next = () => {
    setTried((t) => ({ ...t, [step.key]: true }));
    if (locked) { const n = steps.findIndex((s, k) => k > i && editable.includes(s.key)); return n >= 0 ? go(n) : finish(); }
    const errs = Object.keys(live).length ? live : {};
    if (step.key === 'guardian' && !signed) errs['guardian.signature'] = sigKind === 'screen' ? 'Please sign in the box and press “Use this signature”' : 'Upload the signed consent page first';
    if (Object.keys(errs).length) { setMsg('Please check: ' + [...new Set(Object.values(errs))].slice(0, 4).join(' · ')); return; }
    start(async () => {
      const res = await saveStepAction(step.key, f);
      if (Object.keys(res.errors).length) { setServer(res.errors); setMsg(res.errors._ ?? 'Please check the highlighted boxes.'); return; }
      if (last) return finish();
      const n = steps.findIndex((s, k) => k > i && editable.includes(s.key));
      if (n >= 0) go(n); else finish();
    });
  };
  const finish = () => start(async () => {
    const res = await submitAction();
    if (res && Object.keys(res.errors).length) { setServer(res.errors); setMsg(res.errors._ ?? 'Some parts still need checking: ' + Object.values(res.errors).slice(0, 3).join(' · ')); }
  });
  const back = () => { const p = [...steps.keys()].reverse().find((k) => k < i && editable.includes(steps[k]!.key)); if (p !== undefined) go(p); };

  /* ── Small building blocks ── */
  const Field = ({ label, path, span, type = 'text', hint, fmt, optional, upper }: { label: string; path: string; span?: boolean; type?: string; hint?: string; fmt?: (v: string) => string; optional?: boolean; upper?: boolean }) => {
    const e = err(path);
    return (
      <label className={`block text-sm font-semibold ${span ? 'sm:col-span-2' : ''}`}>
        {label}{optional && <span className="font-normal text-slate-500"> (optional)</span>}
        <input type={type} value={(getIn(f, path) as string) ?? ''} aria-invalid={!!e} inputMode={type === 'tel' ? 'tel' : undefined}
          onChange={(ev) => { const v = ev.target.value; set(path, fmt ? fmt(v) : upper ? v.toUpperCase() : v); }}
          className={`${input} ${e ? 'border-2 border-red-500' : ''}`} />
        {hint && <span className="mt-1 block text-xs font-normal text-slate-500">{hint}</span>}
        {e && <span className="mt-1 block text-xs font-semibold text-red-600">{e}</span>}
      </label>
    );
  };
  const CountrySelect = ({ path }: { path: string }) => (
    <label className="block text-sm font-semibold">Country
      <select value={(getIn(f, path) as string) ?? 'United Kingdom'} onChange={(ev) => set(path, ev.target.value)} className={input}>{COUNTRIES.map((c) => <option key={c}>{c}</option>)}</select>
    </label>
  );
  const Chips = ({ path, options }: { path: string; options: readonly string[] }) => (
    <div className="mt-2 flex flex-wrap gap-2">{options.map((o) => { const on = ((getIn(f, path) as string[]) ?? []).includes(o); return <button key={o} type="button" aria-pressed={on} onClick={() => toggle(path, o)} className={`rounded-full px-4 py-2 text-sm font-semibold ring-1 ${on ? 'bg-blue-50 ring-2 ring-[#58b7ff]' : 'ring-slate-300'}`}>{on && '✓ '}{o}</button>; })}</div>
  );
  const YesNo = ({ value, onYes, onNo }: { value: boolean | null | undefined; onYes: () => void; onNo: () => void }) => (
    <span className="flex shrink-0 gap-1.5">
      <button type="button" aria-pressed={value === true} onClick={onYes} className={`min-h-9 rounded-md px-4 text-sm font-bold ring-1 ${value === true ? 'bg-amber-600 text-white ring-amber-600' : 'ring-slate-300'}`}>Yes</button>
      <button type="button" aria-pressed={value === false} onClick={onNo} className={`min-h-9 rounded-md px-4 text-sm font-bold ring-1 ${value === false ? 'bg-emerald-700 text-white ring-emerald-700' : 'ring-slate-300'}`}>No</button>
    </span>
  );

  const g2 = 'mt-3 grid gap-4 sm:grid-cols-2';
  const anyYes = f.medical.answers.some((a) => a === true);
  const mediaCount = MEDIA_ITEMS.filter(([k]) => typeof f.guardian.media[k] === 'boolean').length;

  return (
    <div className="flex flex-wrap items-start gap-6">
      <ol aria-label="Application steps" className="w-full rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200 md:w-60">
        <li className={`mb-2 text-xs font-extrabold tracking-widest ${category === 'junior' ? 'text-amber-700' : 'text-saltire'}`}>{category === 'junior' ? 'JUNIOR MEMBER (14–17)' : 'ADULT MEMBER (18+)'}</li>
        {steps.map((s, k) => {
          const cur = k === i; const done = k < i; const lock = !editable.includes(s.key);
          return (
            <li key={s.key}>
              <button type="button" aria-current={cur ? 'step' : undefined} disabled={lock || k > i} onClick={() => go(k)}
                className={`mt-1 flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm font-semibold ${cur ? 'bg-blue-50' : ''} ${lock ? 'opacity-50' : ''}`}>
                <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-extrabold text-white ${done ? 'bg-emerald-700' : cur ? 'bg-saltire' : 'bg-slate-400'}`}>{lock ? <Lock className="h-3 w-3" aria-hidden="true" /> : done ? '✓' : k + 1}</span>{s.label}
              </button>
            </li>
          );
        })}
        <li className="mt-3 text-xs text-slate-500">Saved after each step · finish later</li>
      </ol>

      <div className="min-w-0 flex-1">
        {msg && <p role="alert" className="mb-2 flex items-start gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-700 ring-1 ring-red-300"><TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />{msg}</p>}
        {locked && <p className="mb-2 rounded-lg bg-mist p-3 text-sm"><Lock className="mr-1 inline h-4 w-4" aria-hidden="true" />This part is locked. Only the parts SDK asked you to update can be changed.</p>}

        <fieldset disabled={locked || pending} className="min-w-0">
          {step.key === 'details' && (<>
            <section className={card}>
              <h2 className={h2}>1 · About you</h2>
              <p className="text-sm text-slate-600">Signed in with Discord as <strong>@{discordName}</strong>. Your Discord account is linked to this application.</p>
              <div className={g2}>
                {Field({ label: "First name", path: "details.first" })}{Field({ label: "Middle name", path: "details.middle", optional: true })}
                {Field({ label: "Surname", path: "details.surname" })}{Field({ label: "Date of birth (DD/MM/YYYY)", path: "details.dob", fmt: formatDob, hint: category === 'junior' ? 'You must be 14 to 17 on the day you apply.' : 'You must be 18 or over.' })}
                {Field({ label: "Email", path: "details.email", type: "email" })}
                {Field({ label: "Mobile / text number", path: "details.mobile", type: "tel", fmt: formatMobile, hint: "UK: +44 7… · Other countries: type the country code first (Latvia +371)" })}
                {Field({ label: "Address", path: "details.address", span: true })}{Field({ label: "Town / city", path: "details.town" })}
                {Field({ label: "Postcode", path: "details.postcode", upper: true })}{CountrySelect({ path: "details.country" })}
              </div>
            </section>
            <section className={card}>
              <h2 className={h2}>How should SDK contact you?</h2>
              <p className="text-sm text-slate-600">Choose all that work for you. SDK never uses voice-only phone calls.</p>
              {Chips({ path: "details.contactBy", options: CONTACT_METHODS })}
              {err('details.contactBy') && <p className="mt-1 text-xs font-semibold text-red-600">{err('details.contactBy')}</p>}
              <p className="mt-4 rounded-lg bg-mist p-3 text-sm text-slate-600">{category === 'junior' ? 'Junior members can race in all championships but do not vote at general meetings.' : 'Adult members can vote at general meetings.'} Membership is subject to approval under the SDK constitution.</p>
            </section>
          </>)}

          {step.key === 'contacts' && (<>
            <section className={card}>
              <h2 className={h2}>2 · Next of kin</h2>
              <div className={g2}>
                {Field({ label: "First name", path: "contacts.nok.first" })}{Field({ label: "Surname", path: "contacts.nok.surname" })}
                {Field({ label: "Relationship to you", path: "contacts.nok.rel" })}{Field({ label: "Mobile / text number", path: "contacts.nok.mobile", type: "tel", fmt: formatMobile })}
                {Field({ label: "Address", path: "contacts.nok.address", span: true })}{Field({ label: "Town / city", path: "contacts.nok.town" })}
                {Field({ label: "Postcode", path: "contacts.nok.postcode", upper: true })}{Field({ label: "County", path: "contacts.nok.county", optional: true })}{CountrySelect({ path: "contacts.nok.country" })}
              </div>
            </section>
            <section className={card}>
              <h2 className={h2}>Emergency contact</h2>
              <Tick checked={f.contacts.emergencySame} onChange={(v) => set('contacts.emergencySame', v)}><strong>Same as next of kin</strong></Tick>
              {!f.contacts.emergencySame && (
                <div className={g2}>
                  {Field({ label: "Full name", path: "contacts.emergency.name" })}{Field({ label: "Relationship", path: "contacts.emergency.rel" })}
                  {Field({ label: "Mobile / text number", path: "contacts.emergency.mobile", type: "tel", fmt: formatMobile })}{Field({ label: "Email", path: "contacts.emergency.email", type: "email", optional: true })}
                  {Field({ label: "Address", path: "contacts.emergency.address", span: true })}{Field({ label: "Town / city", path: "contacts.emergency.town" })}
                  {Field({ label: "Postcode", path: "contacts.emergency.postcode", upper: true })}{CountrySelect({ path: "contacts.emergency.country" })}
                  {Field({ label: "Alternative contact", path: "contacts.emergency.alt", optional: true })}
                </div>
              )}
              <p className="mt-3 text-sm text-slate-600">Please tell your next of kin and emergency contact that you have given their details to SDK.</p>
            </section>
            {category === 'junior' && (
              <section className={`${card} ring-amber-400`}>
                <h2 className={h2}>Parent or legal guardian <span className="text-amber-700">(required for under 18)</span></h2>
                <p className="text-sm text-slate-600">Your parent or guardian signs at the end of this application: <strong>on this device</strong>, or by <strong>uploading a photo of a signed consent page</strong>. The Safeguarding Officer then contacts them and approves your membership.</p>
                <div className={g2}>
                  {Field({ label: "Parent / guardian full name", path: "contacts.guardian.full" })}{Field({ label: "Relationship", path: "contacts.guardian.rel" })}
                  {Field({ label: "Mobile / text number", path: "contacts.guardian.mobile", type: "tel", fmt: formatMobile })}{Field({ label: "Email", path: "contacts.guardian.email", type: "email", optional: true })}
                </div>
                <Tick checked={f.contacts.guardian.sameAddress} onChange={(v) => set('contacts.guardian.sameAddress', v)}><strong>Lives at the same address as me</strong></Tick>
                {!f.contacts.guardian.sameAddress && (
                  <div className={g2}>{Field({ label: "Address", path: "contacts.guardian.address", span: true })}{Field({ label: "Town / city", path: "contacts.guardian.town" })}{Field({ label: "Postcode", path: "contacts.guardian.postcode", upper: true })}{CountrySelect({ path: "contacts.guardian.country" })}</div>
                )}
              </section>
            )}
          </>)}

          {step.key === 'medical' && (<>
            <p className="mt-5 rounded-xl bg-amber-50 p-4 text-sm leading-relaxed ring-1 ring-amber-300">🔒 <strong>Confidential.</strong> Your medical answers are encrypted. Only the Safeguarding Officer can open them, and every view is recorded. A “Yes” does not stop you joining. It helps us keep you safe.</p>
            <section className={card}>
              <h2 className={h2}>3 · Communication and accessibility</h2>
              <p className="text-sm text-slate-600">How do you communicate? Choose all that apply.</p>
              {Chips({ path: "medical.communication", options: COMMUNICATION })}
              <p className="mt-4 text-sm text-slate-600">Support at events</p>
              {Chips({ path: "medical.support", options: EVENT_SUPPORT })}
              <div className="mt-3">{Field({ label: "Other adjustments", path: "medical.otherAdjustments", optional: true })}</div>
            </section>
            <section className={card}>
              <h2 className={h2}>Medical and safety questions</h2>
              <p className="text-sm text-slate-600">One answer per line. Not sure? Choose Yes and explain below, or ask for a private chat.</p>
              {err('medical.answers') && <p className="mt-2 text-xs font-semibold text-red-600">{err('medical.answers')}</p>}
              <ul className="mt-2 divide-y divide-slate-100">
                {MEDICAL_QUESTIONS.map((q, k) => (
                  <li key={q} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">{q}
                    {YesNo({ value: f.medical.answers[k], onYes: () => set('medical.answers', f.medical.answers.map((a, j) => (j === k ? true : a))), onNo: () => set('medical.answers', f.medical.answers.map((a, j) => (j === k ? false : a))) })}
                  </li>
                ))}
              </ul>
              {anyYes && (
                <div className="mt-4 rounded-lg bg-blue-50 p-4 ring-1 ring-blue-200">
                  <label className="block text-sm font-semibold">Tell us only what we need to keep you safe: the condition, triggers, adjustments and what to do in an emergency.
                    <textarea rows={4} maxLength={2000} value={f.medical.details} onChange={(ev) => set('medical.details', ev.target.value)} className={`${input} leading-relaxed`} />
                  </label>
                  <div className={g2}>{Field({ label: "Medication / emergency medication", path: "medical.medication", optional: true })}{Field({ label: "Where is the medication kept?", path: "medical.medicationLocation", optional: true })}{Field({ label: "Emergency instructions", path: "medical.emergencyPlan", span: true, optional: true })}</div>
                </div>
              )}
              <Tick checked={f.medical.privateChat} onChange={(v) => set('medical.privateChat', v)}>I would prefer to discuss my medical information privately with the Safeguarding Officer.</Tick>
              <details className="mt-4"><summary className="cursor-pointer text-sm font-semibold">GP / medical practice (optional)</summary>
                <div className={g2}>{Field({ label: "GP name", path: "medical.gp.name", optional: true })}{Field({ label: "Practice name", path: "medical.gp.practice", optional: true })}{Field({ label: "Practice address", path: "medical.gp.address", span: true, optional: true })}{Field({ label: "Telephone", path: "medical.gp.phone", optional: true })}</div>
                <p className="mt-2 text-xs text-slate-500">This does not let SDK get your medical records or contact your GP routinely. In an emergency, call 999 first.</p>
              </details>
            </section>
            <section className={`${card} ring-blue-200`}>
              <h2 className={h2}>Permission to use your medical information</h2>
              <p className="text-sm text-slate-600">SDK will keep it safe and confidential, use it only to keep you safe at events and arrange support, and share it only with authorised SDK staff, circuit staff, first aiders or emergency services when needed. It is never shared with other members or the public. You can withdraw permission at any time.</p>
              <Tick checked={f.medical.permission} onChange={(v) => set('medical.permission', v)} error={err('medical.permission')}><strong>I give permission</strong> for SDK to use my medical information as described above.</Tick>
              <Tick checked={f.medical.accurate} onChange={(v) => set('medical.accurate', v)} error={err('medical.accurate')}>My answers are correct. I will tell SDK about changes before racing. This form is not medical clearance.</Tick>
            </section>
          </>)}

          {step.key === 'rules' && (
            <section className={card}>
              <h2 className={h2}>4 · Racing, rules and safety</h2>
              <p className="text-sm text-slate-600">Open each part, read it, and press “I have read this”.</p>
              {RULE_PARTS.map(([k, title, points]) => {
                const read = !!f.declaration.readAt[k];
                return (
                  <details key={k} className="mt-3 rounded-lg p-4 ring-1 ring-slate-200">
                    <summary className="flex cursor-pointer justify-between gap-3 font-bold">{title}<span className={`text-sm ${read ? 'text-emerald-700' : 'text-amber-700'}`}>{read ? '✓ Read' : 'Not read yet'}</span></summary>
                    <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{points.map((p) => <li key={p}>{p}</li>)}</ul>
                    {!read && <button type="button" onClick={() => set(`declaration.readAt.${k}`, new Date().toISOString())} className="mt-3 rounded-md bg-saltire px-4 py-2 text-sm font-semibold text-white">I have read this ✓</button>}
                  </details>
                );
              })}
              {err('rules') && <p className="mt-2 text-xs font-semibold text-red-600">{err('rules')}</p>}
            </section>
          )}

          {step.key === 'declaration' && (
            <section className={`${card} ring-blue-200`}>
              <h2 className={h2}>5 · {category === 'junior' ? 'Your declaration' : 'Declaration'}</h2>
              <ul className="list-disc space-y-1 pl-5 text-sm">
                <li>My information is accurate and I will tell SDK about changes.</li>
                <li>I have read the SDK Constitution, Code of Conduct, Safeguarding Policy and rules, and I agree to follow them.</li>
                <li>I understand the risks of karting and will follow venue safety rules.</li>
                <li>I have read the privacy notice, membership terms and complaints procedure.</li>
                <li>The membership fee is paid in one bank transfer after approval. It is not transferable. Race fees are separate.</li>
              </ul>
              <Tick checked={f.declaration.agreed} onChange={(v) => set('declaration.agreed', v)} error={err('declaration.agreed')}><strong>I agree</strong> to the membership declaration.</Tick>
              <div className={g2}>{Field({ label: "Type your full name to sign", path: "declaration.signName" })}<label className="block text-sm font-semibold">Date<input readOnly value={new Date().toLocaleDateString('en-GB')} className={input} /></label></div>
              {category === 'junior' && <p className="mt-4 rounded-lg bg-amber-50 p-3 text-sm ring-1 ring-amber-300"><strong>Next: your parent or guardian.</strong> After you agree, press Next and hand the device to your parent or guardian.</p>}
            </section>
          )}

          {step.key === 'guardian' && (<>
            <p className="mt-5 rounded-xl border-2 border-amber-500 bg-amber-50 p-4 font-bold">Please hand this device to your parent or guardian.</p>
            <section className={`${card} ring-amber-300`}>
              <h2 className={h2}>6 · Photos and media</h2>
              <p className="text-sm"><strong className="text-amber-700">Answer Yes or No on every line ({mediaCount} of 5 answered).</strong> Saying No never affects membership or racing. SDK never publishes contact details, home addresses or medical information.</p>
              <ul className="mt-2 divide-y divide-slate-100">
                {MEDIA_ITEMS.map(([k, label]) => (
                  <li key={k} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">{label}
                    {YesNo({ value: f.guardian.media[k], onYes: () => { set(`guardian.media.${k}`, true); if (f.guardian.media[k] !== true) set('guardian.confirmed', false); }, onNo: () => { set(`guardian.media.${k}`, false); if (f.guardian.media[k] !== false) set('guardian.confirmed', false); } })}
                  </li>
                ))}
              </ul>
              {err('guardian.media') && <p className="mt-1 text-xs font-semibold text-red-600">{err('guardian.media')}</p>}
            </section>
            <section className={`${card} ring-amber-300`}>
              <h2 className={h2}>Guardian declaration</h2>
              <p className="text-sm text-slate-600">I am the parent or legal guardian of the junior applicant. I confirm the declarations in this application, the photo and media choices above, and give permission for age-appropriate participation, subject to venue requirements and SDK safeguarding arrangements.</p>
              <Tick checked={f.guardian.confirmed} disabled={mediaCount < 5} onChange={(v) => set('guardian.confirmed', v)} error={err('guardian.confirmed')}>
                <strong>I confirm</strong> the guardian declaration, including my photo and media choices above.
                <span className="block text-xs text-slate-500">{mediaCount < 5 ? 'Answer all 5 photo and media questions above first.' : 'If you change a photo or media answer, you will need to confirm again.'}</span>
              </Tick>
              <h3 className="mt-5 text-sm font-bold">How would you like to sign?</h3>
              <div role="radiogroup" className="mt-2 flex flex-wrap gap-2">
                {(['screen', 'upload'] as const).map((m) => (
                  <button key={m} type="button" role="radio" aria-checked={sigKind === m} onClick={() => { setSigKind(m); set('guardian.method', m); setSigned(false); }}
                    className={`rounded-md px-4 py-2.5 text-sm font-bold ring-2 ${sigKind === m ? 'bg-blue-50 ring-[#58b7ff]' : 'ring-slate-300'}`}>{m === 'screen' ? 'Sign on screen' : 'Upload a signed page'}</button>
                ))}
              </div>
              {sigKind === 'screen'
                ? <><SignaturePad saved={signed} onSaved={() => setSigned(true)} onCleared={() => setSigned(false)} /><div className={g2}>{Field({ label: "Parent / guardian full name (to sign)", path: "guardian.signName" })}</div></>
                : <ConsentUpload saved={signed} onSaved={() => setSigned(true)} />}
              {err('guardian.signature') && <p className="mt-2 text-xs font-semibold text-red-600">{err('guardian.signature')}</p>}
              <p className="mt-4 rounded-lg bg-mist p-3 text-sm">Next, our <strong>Safeguarding Officer</strong> will contact you to confirm, and to answer any questions, before the membership is approved.</p>
            </section>
          </>)}
        </fieldset>

        <div className="mt-5 flex items-center gap-3">
          <button type="button" onClick={back} disabled={pending || i === firstEditable} className="h-11 rounded-md border px-4 text-sm font-semibold disabled:opacity-40">← Back</button>
          <span className="ml-auto text-sm text-slate-500">Step {i + 1} of {steps.length}</span>
          <button type="button" onClick={next} disabled={pending} className="h-11 rounded-md bg-saltire px-5 text-sm font-semibold text-white hover:bg-saltire-dark disabled:opacity-60">
            {pending ? 'Saving…' : last ? (resubmit ? 'Send updated application' : 'Submit application') : 'Next →'}
          </button>
        </div>
      </div>
    </div>
  );
}

function Tick({ checked, onChange, children, error, disabled }: { checked: boolean; onChange: (v: boolean) => void; children: React.ReactNode; error?: string; disabled?: boolean }) {
  return (
    <label className={`mt-3 flex items-start gap-3 text-sm leading-relaxed ${disabled ? 'opacity-60' : 'cursor-pointer'}`}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(ev) => onChange(ev.target.checked)} className="mt-0.5 h-5 w-5 shrink-0" />
      <span>{children}{error && <span className="block text-xs font-semibold text-red-600">{error}</span>}</span>
    </label>
  );
}

/** Draw with finger or mouse; "Use this signature" saves it as a PNG. */
function SignaturePad({ saved, onSaved, onCleared }: { saved: boolean; onSaved: () => void; onCleared: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState('');
  const [pending, start] = useTransition();
  useEffect(() => { const c = ref.current!.getContext('2d')!; c.fillStyle = '#fff'; c.fillRect(0, 0, 900, 240); c.lineWidth = 3; c.lineCap = 'round'; c.strokeStyle = '#0f172a'; }, []);
  const pos = (e: React.PointerEvent) => { const r = ref.current!.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * 900, ((e.clientY - r.top) / r.height) * 240] as const; };
  const clear = () => { const c = ref.current!.getContext('2d')!; c.fillStyle = '#fff'; c.fillRect(0, 0, 900, 240); setDirty(false); onCleared(); };
  return (
    <div className="mt-3">
      <canvas ref={ref} width={900} height={240} aria-label="Signature box: sign with your finger or mouse" className="h-44 w-full touch-none rounded-lg border-2 border-dashed border-[#58b7ff] bg-white"
        onPointerDown={(e) => { drawing.current = true; e.currentTarget.setPointerCapture(e.pointerId); const c = ref.current!.getContext('2d')!; const [x, y] = pos(e); c.beginPath(); c.moveTo(x, y); }}
        onPointerMove={(e) => { if (!drawing.current) return; const c = ref.current!.getContext('2d')!; const [x, y] = pos(e); c.lineTo(x, y); c.stroke(); setDirty(true); }}
        onPointerUp={() => { drawing.current = false; }} />
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button type="button" onClick={clear} className="h-10 rounded-md border px-3 text-sm font-semibold">Clear</button>
        <button type="button" disabled={!dirty || pending} onClick={() => start(async () => { const r = await signatureAction(ref.current!.toDataURL('image/png')); if (r.ok) { setError(''); onSaved(); } else setError(r.error ?? 'Could not save'); })} className="h-10 rounded-md bg-saltire px-4 text-sm font-semibold text-white disabled:opacity-50">{pending ? 'Saving…' : 'Use this signature'}</button>
        {saved && <span className="flex items-center gap-1 text-sm font-semibold text-emerald-700"><CheckCircle2 className="h-4 w-4" aria-hidden="true" /> Signature saved</span>}
        {error && <span className="text-sm font-semibold text-red-600">{error}</span>}
      </div>
    </div>
  );
}

/** Upload limit per request is 4.5 MB on Vercel, so photos are shrunk in the browser first. PDFs must already be small. */
const MAX_SEND = 4 * 1024 * 1024;
async function shrinkForUpload(file: File): Promise<File> {
  if (file.type === 'application/pdf') {
    if (file.size > 2 * 1024 * 1024) throw new Error('PDFs must be under 2 MB. Take a photo of the page instead.');
    return file;
  }
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext('2d')?.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    bmp.close();
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/jpeg', 0.85));
    if (blob) return new File([blob], 'consent.jpg', { type: 'image/jpeg' });
  } catch {
    /* browser can't read it (e.g. HEIC on some phones): send as it is if small enough */
  }
  if (file.size > MAX_SEND) throw new Error('That photo is too large. Take it again at a lower size, or use a JPG.');
  return file;
}

function ConsentUpload({ saved, onSaved }: { saved: boolean; onSaved: () => void }) {
  const [msg, setMsg] = useState('');
  const [pending, start] = useTransition();
  return (
    <div className="mt-3">
      <ol className="list-decimal space-y-1 pl-5 text-sm"><li>Open the consent page. The junior’s name and application are already on it.</li><li>Print it, tick the media choices and sign it.</li><li>Take a clear photo of it, or scan it, and upload it here.</li></ol>
      <a href="/portal/membership/apply/consent" target="_blank" rel="noopener" className="mt-3 inline-flex h-10 items-center rounded-md border px-4 text-sm font-semibold">Open consent page to print</a>
      <form className="mt-3 flex flex-wrap items-center gap-3" action={(fd) => start(async () => { const file = fd.get('page'); if (!(file instanceof File) || file.size === 0) { setMsg('Choose a photo or PDF first.'); return; } let page: File; try { page = await shrinkForUpload(file); } catch (e) { setMsg(e instanceof Error ? e.message : 'Upload failed'); return; } const send = new FormData(); send.set('page', page, file.name); const r = await uploadConsentAction(send); if (r.ok) { setMsg(`✓ ${r.name} uploaded`); onSaved(); } else setMsg(r.error ?? 'Upload failed'); })}>
        <input type="file" name="page" required accept="image/jpeg,image/png,image/webp,image/heic,application/pdf" className="text-sm" />
        <button type="submit" disabled={pending} className="h-10 rounded-md bg-saltire px-4 text-sm font-semibold text-white disabled:opacity-50">{pending ? 'Uploading…' : 'Upload'}</button>
      </form>
      <p className="mt-1 text-xs text-slate-500">Photo (JPG or PNG) or PDF up to 2 MB. Only the Safeguarding Officer and Membership Officer can see it.</p>
      {(msg || saved) && <p className={`mt-1 text-sm font-semibold ${msg && !msg.startsWith('✓') ? 'text-red-600' : 'text-emerald-700'}`}>{msg || '✓ Signed page uploaded'}</p>}
    </div>
  );
}
