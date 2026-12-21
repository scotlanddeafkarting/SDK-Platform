import Link from 'next/link';
import { isValidObjectId } from 'mongoose';
import { CalendarDays, MapPin } from 'lucide-react';
import { PageTitle } from '@/components/dashboard';
import { requireUser } from '@/lib/auth/session';
import { redirect } from 'next/navigation';
import { connectDb } from '@/lib/db';
import { formatGBP } from '@/lib/finance/money';
import { CATEGORY_LABEL, Driver, EVENT_STATUS_LABEL, EVENT_TYPE_LABEL, KartEvent, PAY_METHOD_LABEL, type EventStatus } from '@/lib/karting';
import { Account } from '@/lib/models';
import { cancelEventAction, decideJuniorAction, deleteEventAction, createEvent, registerDriver, setEventStatus, updateRegistration } from './actions';

export const dynamic = 'force-dynamic';

const card = 'rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200';
const h2 = 'font-display text-sm font-bold uppercase tracking-wide text-ink';
const field = 'mt-1 block h-10 w-full rounded-md border px-2 text-sm';
const TONE: Record<EventStatus, string> = {
  awaiting_approval: 'bg-amber-50 text-amber-800 ring-amber-300',
  draft: 'text-slate-500 ring-slate-200',
  upcoming: 'bg-blue-50 text-saltire ring-blue-200',
  postponed: 'bg-amber-50 text-amber-700 ring-amber-200',
  cancelled: 'bg-red-50 text-red-700 ring-red-300',
  finished: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
};
const TABS = [
  ['', 'All'],
  ['awaiting_approval', 'To approve'],
  ['upcoming', 'Upcoming'],
  ['draft', 'Draft'],
  ['postponed', 'Postponed'],
  ['cancelled', 'Cancelled'],
  ['finished', 'Finished'],
] as const;
const tz = { timeZone: 'Europe/London' } as const;

function Toggle({ id, driverId, f, on, labels }: { id: string; driverId: string; f: 'paid' | 'checkedIn'; on: boolean; labels: [string, string] }) {
  return (
    <form action={updateRegistration}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="driverId" value={driverId} />
      <input type="hidden" name="field" value={f} />
      <button
        type="submit"
        aria-pressed={on}
        className={`h-8 rounded-md px-2.5 text-xs font-bold ring-1 ${on ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : f === 'paid' ? 'bg-red-50 text-red-700 ring-red-300' : 'text-slate-600 ring-slate-300'}`}
      >
        {on ? labels[0] : labels[1]}
      </button>
    </form>
  );
}

export default async function EventsPage({ searchParams }: { searchParams: Promise<{ s?: string; id?: string; ok?: string; error?: string }> }) {
  // Fixture & Event Officer / staff manage events; the Safeguarding Officer opens it to confirm junior places.
  const user = await requireUser();
  if (!user.permissions.includes('events.update') && !user.permissions.includes('safeguarding.manage')) redirect('/portal?denied=1');
  const isSO = user.permissions.includes('safeguarding.manage');
  const canCreate = user.permissions.includes('events.create');
  const canPublish = user.permissions.includes('events.publish');
  const { s = '', id, ok, error } = await searchParams;
  await connectDb();
  const [events, drivers] = await Promise.all([
    KartEvent.find().sort({ startsAt: -1 }).limit(200).lean(),
    Driver.find({ active: true }).sort({ number: 1 }).lean(),
  ]);
  const byId = new Map(drivers.map((d) => [String(d._id), d]));
  // Member bookings use "acc:<accountId>"; names for the waiting list come from the account.
  const accKeys = [...new Set(events.flatMap((e) => e.waitingList.filter((w) => w.startsWith('acc:')).map((w) => w.slice(4))))];
  const accName = new Map(
    (await Account.find({ sdkAccountId: { $in: accKeys } }, { sdkAccountId: 1, discordDisplayName: 1, discordUsername: 1 }).lean()).map((a) => [
      `acc:${a.sdkAccountId}`,
      a.discordDisplayName || a.discordUsername,
    ]),
  );
  const nameOf = (k: string, n?: string | null) => n || byId.get(k)?.name || accName.get(k) || 'Removed';
  const list = events.filter((e) => !s || e.status === s);
  const sel = (id && isValidObjectId(id) ? events.find((e) => String(e._id) === id) : undefined) ?? list[0];
  const counts = Object.fromEntries(TABS.map(([k]) => [k, k ? events.filter((e) => e.status === k).length : events.length]));

  return (
    <>
      <PageTitle
        title="Event Management"
        intro="Plan race days, manage registrations and check drivers in on the day. SDK software never replaces circuit safety briefings, marshals or official timing."
      />
      {ok && (
        <p role="status" className="mb-4 rounded-lg bg-emerald-50 p-3 text-sm font-semibold text-emerald-800 ring-1 ring-emerald-300">
          {ok}
        </p>
      )}
      {error && (
        <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm font-semibold text-red-700 ring-1 ring-red-300">
          {error}
        </p>
      )}
      <div className="mb-4 flex flex-wrap gap-2">
        {TABS.map(([k, l]) => (
          <Link
            key={k}
            href={k ? `/staff/events?s=${k}` : '/staff/events'}
            aria-current={s === k ? 'page' : undefined}
            className={`rounded-md px-3 py-2 text-sm font-semibold ring-1 ${s === k ? 'bg-saltire text-white ring-saltire' : 'bg-white text-slate-700 ring-slate-200 hover:bg-mist'}`}
          >
            {l} <span className="opacity-75">{counts[k]}</span>
          </Link>
        ))}
      </div>
      <div className="flex flex-wrap items-start gap-5">
        <div className="w-full max-w-md flex-[1_1_340px] space-y-3">
          {list.length === 0 && <p className={`${card} text-sm text-slate-500`}>No events here.</p>}
          {list.map((e) => {
            const active = sel && String(sel._id) === String(e._id);
            const dt = new Date(e.startsAt);
            return (
              <Link
                key={String(e._id)}
                href={`/staff/events?${s ? `s=${s}&` : ''}id=${String(e._id)}`}
                aria-current={active ? 'true' : undefined}
                className={`flex items-center gap-4 rounded-xl p-4 shadow-sm ring-1 ${active ? 'bg-blue-50 ring-2 ring-[#58b7ff]' : 'bg-white ring-slate-200 hover:bg-mist'}`}
              >
                <span className="w-14 shrink-0 rounded-lg bg-saltire py-1.5 text-center text-white">
                  <span className="block text-[11px] font-bold uppercase">{dt.toLocaleDateString('en-GB', { ...tz, month: 'short' })}</span>
                  <span className="block text-2xl font-extrabold leading-tight">{dt.toLocaleDateString('en-GB', { ...tz, day: 'numeric' })}</span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-bold text-ink">{e.name}</span>
                  <span className="block text-sm text-slate-500">{e.circuit}</span>
                  <span className="mt-2 flex flex-wrap gap-1.5">
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ring-1 ${TONE[e.status]}`}>{EVENT_STATUS_LABEL[e.status]}</span>
                    <span className="rounded-full px-2 py-0.5 text-[11px] font-bold text-slate-600 ring-1 ring-slate-200">
                      {e.registrations.length} / {e.capacity} places
                    </span>
                  </span>
                </span>
              </Link>
            );
          })}
        </div>

        <div className="min-w-0 flex-[999_1_520px] space-y-5">
          {sel &&
            (() => {
              const sid = String(sel._id);
              const regIds = new Set([...sel.registrations.map((r) => r.driverId), ...sel.waitingList]);
              const pct = Math.min(100, Math.round((sel.registrations.length / sel.capacity) * 100));
              return (
                <>
                  <section className={card}>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wide text-saltire">{EVENT_TYPE_LABEL[sel.type]}</p>
                        <h2 className="mt-1 text-2xl font-bold text-ink">{sel.name}</h2>
                        <p className="mt-1 flex flex-wrap gap-x-4 text-sm text-slate-600">
                          <span className="flex items-center gap-1.5">
                            <CalendarDays className="h-4 w-4" aria-hidden="true" />
                            {new Date(sel.startsAt).toLocaleString('en-GB', { ...tz, dateStyle: 'full', timeStyle: 'short' })}
                          </span>
                          <span className="flex items-center gap-1.5">
                            <MapPin className="h-4 w-4" aria-hidden="true" />
                            {sel.circuit}
                          </span>
                        </p>
                        {sel.feePence != null && (
                          <p className="mt-1 text-sm text-slate-600">
                            Entry fee: <strong className="text-ink">{formatGBP(sel.feePence)}</strong>
                          </p>
                        )}
                      </div>
                      <form action={setEventStatus} className="flex items-end gap-2">
                        <input type="hidden" name="id" value={sid} />
                        <label className="text-sm font-semibold">
                          Status
                          <select name="status" defaultValue={sel.status} className="mt-1 block h-10 rounded-md border px-2 text-sm">
                            {Object.entries(EVENT_STATUS_LABEL).map(([k, v]) => (
                              <option key={k} value={k} disabled={k === 'upcoming' && !canPublish && sel.status !== 'upcoming'}>
                                {k === 'upcoming' ? 'Upcoming (published)' : v}
                              </option>
                            ))}
                          </select>
                        </label>
                        <button type="submit" className="h-10 rounded-md bg-saltire px-3 text-sm font-semibold text-white hover:bg-saltire-dark">
                          Save
                        </button>
                      </form>
                    </div>
                    {sel.details && <p className="mt-3 whitespace-pre-wrap text-sm text-slate-600">{sel.details}</p>}
                    <p className="mt-2 text-sm text-slate-600">
                      Payment: <strong className="text-ink">{PAY_METHOD_LABEL[sel.payMethod ?? 'sdk_bank']}</strong>
                      {sel.payInfo ? ` · ${sel.payInfo}` : ''}
                      {sel.createdBy ? ` · Created by ${sel.createdBy.name}${sel.createdBy.staff ? ' (staff)' : ' (member)'}` : ''}
                    </p>
                    {sel.status === 'awaiting_approval' && (
                      <p role="status" className="mt-3 rounded-lg bg-amber-50 p-3 text-sm ring-1 ring-amber-300">
                        <strong>Created by a member.</strong> Check the details, then set the status to <strong>Upcoming</strong> to publish it on the website
                        and Discord. Members pay the circuit directly for their events; SDK takes no money.
                      </p>
                    )}
                    <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                      {(
                        [
                          ['Registered', sel.registrations.length],
                          ['Places', sel.capacity],
                          ['Waiting list', sel.waitingList.length],
                          ['Paid', sel.registrations.filter((r) => r.paid).length],
                        ] as const
                      ).map(([l, n]) => (
                        <div key={l} className="rounded-lg bg-mist p-3">
                          <p className="text-[11px] font-bold uppercase text-slate-500">{l}</p>
                          <p className="mt-1 text-2xl font-bold text-ink">{n}</p>
                        </div>
                      ))}
                    </div>
                    <div
                      role="img"
                      aria-label={`${sel.registrations.length} of ${sel.capacity} places taken`}
                      className="mt-3 h-2.5 overflow-hidden rounded-full bg-mist ring-1 ring-slate-200"
                    >
                      <div className="h-full bg-saltire" style={{ width: `${pct}%` }} />
                    </div>
                    {sel.cancelled && (
                      <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm ring-1 ring-amber-300">
                        <strong>
                          {sel.status === 'cancelled' ? 'Cancelled' : 'Postponed'} by {sel.cancelled.by}:
                        </strong>{' '}
                        {sel.cancelled.reason}
                        {sel.cancelled.movedTo
                          ? ` Places moved to ${events.find((x) => String(x._id) === sel.cancelled!.movedTo)?.name ?? 'another event'}.`
                          : ' New date to be confirmed.'}
                      </p>
                    )}
                    {['upcoming', 'postponed', 'draft'].includes(sel.status) && (
                      <details className="mt-4">
                        <summary className="cursor-pointer text-sm font-semibold text-red-700">Cancel event…</summary>
                        <form action={cancelEventAction} className="mt-3 space-y-3 rounded-lg p-4 ring-2 ring-red-300">
                          <input type="hidden" name="id" value={sid} />
                          <p className="text-sm">
                            Fees are non-refundable. When <strong>SDK</strong> cancels, every booked member&apos;s place and payment{' '}
                            <strong>moves to another SDK event</strong>. Members get a phone notification and a message in the Member Portal.
                          </p>
                          <label className="block text-sm font-semibold">
                            Move places to
                            <select name="target" required className="mt-1 block h-10 w-full rounded-md border px-2 text-sm">
                              <option value="tbc">New date to be confirmed (keep places on this event)</option>
                              {events
                                .filter((x) => String(x._id) !== sid && ['upcoming', 'draft'].includes(x.status) && new Date(x.startsAt) > new Date())
                                .map((x) => (
                                  <option key={String(x._id)} value={String(x._id)}>
                                    {x.name} · {new Date(x.startsAt).toLocaleDateString('en-GB', { ...tz, day: 'numeric', month: 'short' })} (
                                    {x.capacity - x.registrations.length} places free)
                                  </option>
                                ))}
                            </select>
                          </label>
                          <label className="block text-sm font-semibold">
                            Reason (shown to members)
                            <input name="reason" required minLength={3} maxLength={300} className="mt-1 block w-full rounded-md border px-3 py-2 text-sm" />
                          </label>
                          <button type="submit" className="h-10 rounded-md bg-red-700 px-4 text-sm font-semibold text-white">
                            Cancel event and move places
                          </button>
                        </form>
                      </details>
                    )}
                    {user.permissions.includes('events.publish') && (
                      <details className="mt-3">
                        <summary className="cursor-pointer text-sm font-semibold text-red-700">Delete event…</summary>
                        <form action={deleteEventAction} className="mt-3 space-y-3 rounded-lg p-4 ring-2 ring-red-300">
                          <input type="hidden" name="id" value={sid} />
                          <p className="text-sm">
                            Removes the event from the website and its posts from Discord. <strong>This cannot be undone.</strong> Only for test events or
                            mistakes. If anyone has paid, use “Cancel event” instead.
                          </p>
                          <label className="block text-sm font-semibold">
                            Type DELETE to confirm
                            <input
                              name="confirm"
                              required
                              pattern="DELETE"
                              autoComplete="off"
                              className="mt-1 block w-40 rounded-md border px-3 py-2 text-sm"
                            />
                          </label>
                          <button type="submit" className="h-10 rounded-md bg-red-700 px-4 text-sm font-semibold text-white">
                            Delete event
                          </button>
                        </form>
                      </details>
                    )}
                  </section>
                  {(() => {
                    const ms = new Date(sel.startsAt).getTime() - Date.now();
                    const unpaid = sel.registrations.filter((r) => !r.paid && r.state !== 'pending_so');
                    if (sel.status !== 'upcoming' || !(sel.feePence ?? 0) || ms <= 0 || ms > 2 * 86400000 || !unpaid.length) return null;
                    return (
                      <p role="alert" className="rounded-xl bg-amber-50 p-4 text-sm ring-2 ring-amber-400">
                        <strong>Event in 2 days: {unpaid.length} not paid yet.</strong> {unpaid.map((r) => nameOf(r.driverId, r.name)).join(', ')}. Contact
                        them, or mark Paid if they pay on the day.
                      </p>
                    );
                  })()}

                  <section className={card}>
                    <h2 className={h2}>Registrations &amp; check-in</h2>
                    {sel.registrations.length === 0 ? (
                      <p className="mt-3 text-sm text-slate-500">Nobody registered yet.</p>
                    ) : (
                      <div className="mt-3 overflow-x-auto">
                        <table className="w-full min-w-[640px] text-left text-sm">
                          <caption className="sr-only">Registered drivers</caption>
                          <thead>
                            <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                              <th scope="col" className="px-2 py-2">
                                #
                              </th>
                              <th scope="col" className="px-2 py-2">
                                Driver
                              </th>
                              <th scope="col" className="px-2 py-2">
                                Category
                              </th>
                              <th scope="col" className="px-2 py-2">
                                Heat
                              </th>
                              <th scope="col" className="px-2 py-2">
                                Safeguarding
                              </th>
                              <th scope="col" className="px-2 py-2">
                                Fee
                              </th>
                              <th scope="col" className="px-2 py-2">
                                Check-in
                              </th>
                              <th scope="col" className="px-2 py-2">
                                <span className="sr-only">Remove</span>
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {sel.registrations.map((r) => {
                              const d = byId.get(r.driverId);
                              return (
                                <tr key={r.driverId}>
                                  <td className="px-2 py-2 font-bold text-saltire">{d?.number ?? '—'}</td>
                                  <td className="px-2 py-2 text-ink">
                                    {nameOf(r.driverId, r.name)}
                                    {r.driverId.startsWith('acc:') && (
                                      <span className="ml-1 text-[10px] font-bold uppercase text-slate-500">booked online</span>
                                    )}
                                    {r.movedFrom && <span className="block text-[11px] text-amber-700">moved from {r.movedFrom}</span>}
                                  </td>
                                  <td className="px-2 py-2">{d ? CATEGORY_LABEL[d.category] : r.category ? CATEGORY_LABEL[r.category] : '—'}</td>
                                  <td className="px-2 py-2">
                                    <form action={updateRegistration} className="flex gap-1">
                                      <input type="hidden" name="id" value={sid} />
                                      <input type="hidden" name="driverId" value={r.driverId} />
                                      <input type="hidden" name="field" value="heat" />
                                      <label className="sr-only" htmlFor={`heat-${r.driverId}`}>
                                        Heat
                                      </label>
                                      <input
                                        id={`heat-${r.driverId}`}
                                        name="value"
                                        defaultValue={r.heat ?? ''}
                                        maxLength={30}
                                        placeholder="—"
                                        className="h-8 w-20 rounded border px-2 text-xs"
                                      />
                                      <button type="submit" className="h-8 rounded bg-saltire px-2 text-xs font-semibold text-white">
                                        Set
                                      </button>
                                    </form>
                                  </td>
                                  <td className="px-2 py-2 text-xs">
                                    {r.state === 'pending_so' ? (
                                      isSO ? (
                                        <div className="flex flex-wrap gap-1">
                                          {(['approve', 'decline'] as const).map((d) => (
                                            <form key={d} action={decideJuniorAction}>
                                              <input type="hidden" name="id" value={sid} />
                                              <input type="hidden" name="key" value={r.driverId} />
                                              <input type="hidden" name="decision" value={d} />
                                              <button
                                                type="submit"
                                                className={`h-7 rounded px-2 text-xs font-semibold ${d === 'approve' ? 'bg-saltire text-white' : 'text-red-700 ring-1 ring-red-300'}`}
                                              >
                                                {d === 'approve' ? 'Parent checked: confirm' : 'Decline'}
                                              </button>
                                            </form>
                                          ))}
                                        </div>
                                      ) : (
                                        <span className="font-bold text-amber-700">Junior · SO to check</span>
                                      )
                                    ) : r.soApproved ? (
                                      <span className="font-bold text-emerald-700">Junior · SO confirmed</span>
                                    ) : (
                                      '—'
                                    )}
                                  </td>
                                  <td className="px-2 py-2">
                                    <Toggle id={sid} driverId={r.driverId} f="paid" on={r.paid} labels={['Paid', 'Unpaid']} />
                                    {!r.paid && r.claimedAt && <span className="mt-1 block text-[11px] font-bold text-amber-700">says paid</span>}
                                  </td>
                                  <td className="px-2 py-2">
                                    <Toggle id={sid} driverId={r.driverId} f="checkedIn" on={r.checkedIn} labels={['Checked in', 'Check in']} />
                                  </td>
                                  <td className="px-2 py-2 text-right">
                                    <form action={updateRegistration}>
                                      <input type="hidden" name="id" value={sid} />
                                      <input type="hidden" name="driverId" value={r.driverId} />
                                      <input type="hidden" name="field" value="remove" />
                                      <button type="submit" className="text-xs font-semibold text-red-700 hover:underline">
                                        Remove
                                      </button>
                                    </form>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                    {sel.waitingList.length > 0 && (
                      <p className="mt-3 text-sm text-slate-600">
                        <strong>Waiting list:</strong> {sel.waitingList.map((w) => nameOf(w)).join(', ')}. When a place frees up, the first person moves up
                        automatically.
                      </p>
                    )}
                    <form action={registerDriver} className="mt-4 flex flex-wrap items-end gap-2">
                      <input type="hidden" name="id" value={sid} />
                      <label className="text-sm font-semibold">
                        Add a driver
                        <select name="driverId" required className="mt-1 block h-10 min-w-[240px] rounded-md border px-2 text-sm">
                          <option value="">Choose…</option>
                          {drivers
                            .filter((d) => !regIds.has(String(d._id)))
                            .map((d) => (
                              <option key={String(d._id)} value={String(d._id)}>
                                #{d.number} {d.name}
                              </option>
                            ))}
                        </select>
                      </label>
                      <button type="submit" className="h-10 rounded-md bg-saltire px-4 text-sm font-semibold text-white hover:bg-saltire-dark">
                        {sel.registrations.length >= sel.capacity ? 'Add to waiting list' : 'Register'}
                      </button>
                    </form>
                    <p className="mt-3 text-xs text-slate-500">
                      Races: drivers are entered here by the Fixture &amp; Event Officer / staff. Practice and social: members and staff book themselves in the
                      Member Portal or Discord. Junior places wait until the Safeguarding Officer has checked with the parent / guardian. “Paid” is marked by
                      staff when the money reaches SDK&apos;s bank.
                    </p>
                  </section>
                </>
              );
            })()}

          {canCreate && (
            <section className={card}>
              <h2 className={h2}>New event</h2>
              <form action={createEvent} className="mt-3 grid gap-3 sm:grid-cols-2">
                <label className="text-sm font-semibold">
                  Name
                  <input name="name" required maxLength={120} placeholder="e.g. SDK Round 1" className={field} />
                </label>
                <label className="text-sm font-semibold">
                  Type
                  <select name="type" defaultValue="race" className={field}>
                    {Object.entries(EVENT_TYPE_LABEL).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-sm font-semibold">
                  Circuit
                  <input name="circuit" required maxLength={120} placeholder="e.g. Larkhall Circuit" className={field} />
                </label>
                <label className="text-sm font-semibold">
                  Date and time
                  <input type="datetime-local" name="startsAt" required className={field} />
                </label>
                <label className="text-sm font-semibold">
                  Places
                  <input type="number" name="capacity" required min={1} max={500} className={field} />
                </label>
                <label className="text-sm font-semibold">
                  Entry fee £ (optional)
                  <input name="fee" inputMode="decimal" placeholder="e.g. 25.00" className={field} />
                </label>
                <label className="text-sm font-semibold">
                  How do people pay?
                  <select name="payMethod" defaultValue="sdk_bank" className={field}>
                    <option value="sdk_bank">SDK bank transfer (Treasurer pays the circuit)</option>
                    <option value="circuit">Pay the circuit yourself (online or on the day)</option>
                  </select>
                </label>
                <label className="text-sm font-semibold">
                  Circuit booking link or payment instructions (if paying the circuit)
                  <input name="payInfo" maxLength={500} placeholder="https://… or Pay at reception on the day" className={field} />
                </label>
                <label className="text-sm font-semibold sm:col-span-2">
                  Communication at this event (optional)
                  <input
                    name="accessNotes"
                    maxLength={500}
                    placeholder="e.g. Written briefing on screen, BSL interpreter booked, visual flags"
                    className={field}
                  />
                </label>
                <label className="text-sm font-semibold sm:col-span-2">
                  Details (optional)
                  <textarea name="details" rows={3} maxLength={4000} className="mt-1 block w-full rounded-md border p-2 text-sm" />
                </label>
                <p className="text-xs text-slate-500 sm:col-span-2">
                  New events start as <strong>Draft</strong>. Set the status to Upcoming to publish (needs events.publish).
                </p>
                <button type="submit" className="h-11 rounded-md bg-saltire px-4 text-sm font-semibold text-white hover:bg-saltire-dark sm:w-fit">
                  Create event
                </button>
              </form>
            </section>
          )}
        </div>
      </div>
    </>
  );
}
