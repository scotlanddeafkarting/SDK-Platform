'use client';
import { useEffect, useState } from 'react';
import { BellOff, BellRing, Share, SquarePlus } from 'lucide-react';

type Type = 'membership' | 'events' | 'announcements' | 'staff';
type State = 'loading' | 'unsupported' | 'install' | 'denied' | 'off' | 'on';

function keyBytes(base64: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}
const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes('Mac') && navigator.maxTouchPoints > 1);
const isInstalled = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
const deviceName = () => (isIos() ? 'iPhone / iPad' : /Android/.test(navigator.userAgent) ? 'Android' : 'Computer');

async function api(method: string, body?: unknown, query = '') {
  const r = await fetch(`/api/push${query}`, {
    method,
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = (await r.json().catch(() => ({}))) as { error?: string; types?: Type[] | null };
  if (!r.ok) throw new Error(data.error ?? 'Something went wrong. Try again.');
  return data;
}

export function PushSettings({ publicKey, labels }: { publicKey: string; labels: Partial<Record<Type, string>> }) {
  const choices = Object.keys(labels) as Type[];
  const [state, setState] = useState<State>('loading');
  const [types, setTypes] = useState<Type[]>(choices.filter((t) => t !== 'staff' || choices.includes('staff')));
  const [endpoint, setEndpoint] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      if (!publicKey) return setState('unsupported');
      if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window))
        return setState(isIos() && !isInstalled() ? 'install' : 'unsupported');
      if (Notification.permission === 'denied') return setState('denied');
      const reg = await navigator.serviceWorker.getRegistration('/');
      const sub = await reg?.pushManager.getSubscription();
      if (!sub) return setState('off');
      const r = await api('GET', undefined, `?endpoint=${encodeURIComponent(sub.endpoint)}`).catch(() => ({ types: null }));
      if (!r.types) return setState('off'); // set up for another account on this phone, or removed
      setEndpoint(sub.endpoint);
      setTypes(r.types);
      setState('on');
    })().catch(() => setState('unsupported'));
  }, [publicKey]);

  const run = (fn: () => Promise<void>) => {
    setBusy(true);
    setMsg('');
    fn()
      .catch((e: unknown) => setMsg(e instanceof Error ? e.message : 'Something went wrong. Try again.'))
      .finally(() => setBusy(false));
  };

  const turnOn = () =>
    run(async () => {
      const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setState(permission === 'denied' ? 'denied' : 'off');
        return;
      }
      await navigator.serviceWorker.ready;
      const sub =
        (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) }));
      const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
      await api('POST', { subscription: { endpoint: json.endpoint, keys: json.keys }, types, device: deviceName() });
      setEndpoint(json.endpoint);
      setState('on');
      setMsg('✓ Notifications are on for this device.');
    });

  const turnOff = () =>
    run(async () => {
      const reg = await navigator.serviceWorker.getRegistration('/');
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await api('DELETE', { endpoint: sub.endpoint }).catch(() => undefined);
        await sub.unsubscribe();
      }
      setEndpoint('');
      setState('off');
      setMsg('Notifications are off for this device.');
    });

  const toggle = (t: Type, on: boolean) => {
    const next = on ? [...types, t] : types.filter((x) => x !== t);
    setTypes(next);
    if (state === 'on') run(async () => void (await api('PATCH', { endpoint, types: next })));
  };

  const test = () =>
    run(async () => {
      const r = await fetch('/api/push/test', { method: 'POST' });
      const d = (await r.json().catch(() => ({}))) as { sent?: number; error?: string };
      if (!r.ok) throw new Error(d.error ?? 'Could not send a test.');
      setMsg(d.sent ? '✓ Test sent. It should appear in a few seconds.' : 'No device received it. Turn notifications off and on again.');
    });

  return (
    <section aria-labelledby="push-h" className="mb-6 rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
      <h2 id="push-h" className="flex items-center gap-2 font-display text-sm font-bold uppercase tracking-wide text-ink">
        <BellRing className="h-4 w-4" aria-hidden="true" /> Phone notifications
      </h2>
      <p className="mt-1 text-sm text-slate-600">A short alert on your phone&apos;s lock screen. No sound needed. Details stay in the Member Portal.</p>

      {state === 'loading' && <p className="mt-3 text-sm text-slate-500">Checking this device…</p>}
      {state === 'unsupported' && (
        <p className="mt-3 text-sm text-slate-600">This browser can&apos;t show notifications. Everything is still shown here in the Member Portal.</p>
      )}
      {state === 'install' && (
        <div className="mt-3 rounded-lg bg-mist p-4 text-sm">
          <p className="font-semibold">On iPhone or iPad, add SDK to your Home Screen first:</p>
          <ol className="mt-2 list-decimal space-y-1.5 pl-5">
            <li>
              In Safari, tap <Share className="inline h-4 w-4 align-text-bottom" aria-label="Share" /> <strong>Share</strong>.
            </li>
            <li>
              Tap <SquarePlus className="inline h-4 w-4 align-text-bottom" aria-hidden="true" /> <strong>Add to Home Screen</strong>, then <strong>Add</strong>.
            </li>
            <li>
              Open <strong>SDK</strong> from your Home Screen, sign in, and come back to this page.
            </li>
          </ol>
        </div>
      )}
      {state === 'denied' && (
        <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm ring-1 ring-amber-300">
          Notifications are blocked for SDK on this device. Turn them on in your phone&apos;s <strong>Settings → Notifications</strong> (or the browser&apos;s
          site settings), then reload this page.
        </p>
      )}

      {(state === 'off' || state === 'on') && (
        <>
          <fieldset className="mt-3">
            <legend className="text-sm font-semibold">Send me</legend>
            {choices.map((t) => (
              <label key={t} className="mt-2 flex items-center gap-2 text-sm">
                <input type="checkbox" className="h-4 w-4" checked={types.includes(t)} disabled={busy} onChange={(e) => toggle(t, e.target.checked)} />
                {labels[t]}
              </label>
            ))}
          </fieldset>
          <div className="mt-4 flex flex-wrap gap-2">
            {state === 'off' ? (
              <button
                type="button"
                onClick={turnOn}
                disabled={busy}
                className="inline-flex h-10 items-center gap-2 rounded-md bg-saltire px-4 text-sm font-semibold text-white disabled:opacity-50"
              >
                <BellRing className="h-4 w-4" aria-hidden="true" /> {busy ? 'Turning on…' : 'Turn on for this device'}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={test}
                  disabled={busy}
                  className="h-10 rounded-md px-4 text-sm font-semibold ring-1 ring-slate-300 disabled:opacity-50"
                >
                  Send a test
                </button>
                <button
                  type="button"
                  onClick={turnOff}
                  disabled={busy}
                  className="inline-flex h-10 items-center gap-2 rounded-md px-4 text-sm font-semibold text-red-600 ring-1 ring-red-300 disabled:opacity-50"
                >
                  <BellOff className="h-4 w-4" aria-hidden="true" /> Turn off for this device
                </button>
              </>
            )}
          </div>
          <p className="mt-2 text-xs text-slate-500">Each phone or computer is set up separately.</p>
        </>
      )}
      {msg && (
        <p role="status" className={`mt-2 text-sm font-semibold ${msg.startsWith('✓') ? 'text-emerald-700' : 'text-slate-700'}`}>
          {msg}
        </p>
      )}
    </section>
  );
}
