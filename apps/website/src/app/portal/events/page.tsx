import Link from 'next/link';
import { CalendarDays, Landmark, MapPin } from 'lucide-react';
import { PageTitle } from '@/components/dashboard';
import { requireUser } from '@/lib/auth/session';
import { canBookEvents, EVENT_TERMS, memberEvents } from '@/lib/event-booking';
import { formatGBP } from '@/lib/finance/money';
import { EVENT_TYPE_LABEL } from '@/lib/karting';
import { paymentSettings } from '@/lib/membership/payment';
import { Account } from '@/lib/models';
import { bookAction, paidAction, waitAction } from './actions';
import { SignatureField } from './SignatureField';

export const dynamic = 'force-dynamic';

const card = 'rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200';
const h2 = 'mb-3 font-display text-sm font-bold uppercase tracking-wide text-ink';
const btn = 'inline-flex h-11 items-center rounded-md bg-saltire px-5 text-sm font-semibold text-white hover:bg-saltire-dark disabled:opacity-50';
const tz = { timeZone: 'Europe/London' } as const;
const OK: Record<string, string> = {
  booked: 'Booked. Please pay before the event.',
  waiting: 'You are on the waiting list. We will tell you if a place comes free.',
  paid: 'Thank you. Staff will check your payment.',
};

export default async function MemberEventsPage({ searchParams }: { searchParams: Promise<{ id?: string; ok?: string; error?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const [events, settings, acc] = await Promise.all([
    memberEvents(user),
    paymentSettings(),
    Account.findOne({ sdkAccountId: user.accountId }, { membershipCategory: 1 }).lean(),
  ]);
  const junior = acc?.membershipCategory === 'junior';
  const mayBook = canBookEvents(user);
  const sel = events.find((e) => e.id === sp.id) ?? events[0];
  const mine = events.filter((e) => e.mine || e.waiting);

  return (
    <>
      <PageTitle
        title="Events & Bookings"
        intro="Book SDK practice sessions and social events. Race entries are made by the Fixture & Event Officer. Everything is in writing."
      />
      {sp.ok && OK[sp.ok] && (
        <p role="status" className="mb-4 rounded-lg bg-emerald-50 p-3 text-sm font-semibold text-emerald-800 ring-1 ring-emerald-300">
          {OK[sp.ok]}
        </p>
      )}
      {sp.error && (
        <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm font-semibold text-red-700 ring-1 ring-red-300">
          {sp.error}
        </p>
      )}
      {events
        .filter((e) => e.mine?.movedFrom)
        .map((e) => (
          <p key={e.id} role="alert" className="mb-4 rounded-lg bg-amber-50 p-4 text-sm ring-2 ring-amber-400">
            <strong>{e.mine!.movedFrom} was cancelled by SDK.</strong> Your place{e.mine!.paid ? ' and payment have' : ' has'} moved to{' '}
            <strong>{e.name}</strong> ({new Date(e.startsAt).toLocaleDateString('en-GB', { ...tz, day: 'numeric', month: 'long' })}). You do not need to do
            anything.
          </p>
        ))}

      {events.length === 0 ? (
        <p className={`${card} text-sm text-slate-600`}>No upcoming events yet. New events appear here and in Announcements.</p>
      ) : (
        <div className="flex flex-wrap items-start gap-5">
          <nav aria-label="Upcoming events" className="w-full max-w-md flex-[1_1_320px] space-y-3">
            {events.map((e) => {
              const on = sel?.id === e.id;
              const d = new Date(e.startsAt);
              const full = e.taken >= e.capacity;
              const badge = e.mine
                ? e.mine.state === 'pending_so'
                  ? 'Waiting for Safeguarding'
                  : e.mine.paid
                    ? 'Booked · paid'
                    : 'Booked · pay now'
                : e.waiting
                  ? 'On waiting list'
                  : e.type === 'race'
                    ? 'Staff entry'
                    : full
                      ? e.type === 'practice'
                        ? 'Full · waiting list'
                        : 'Full'
                      : `${e.capacity - e.taken} places left`;
              return (
                <Link
                  key={e.id}
                  href={`/portal/events?id=${e.id}`}
                  aria-current={on ? 'true' : undefined}
                  className={`flex items-center gap-4 rounded-xl p-4 shadow-sm ring-1 ${on ? 'bg-blue-50 ring-2 ring-[#58b7ff]' : 'bg-white ring-slate-200 hover:bg-mist'}`}
                >
                  <span className="w-14 shrink-0 rounded-lg bg-saltire py-1.5 text-center text-white">
                    <span className="block text-[11px] font-bold uppercase">{d.toLocaleDateString('en-GB', { ...tz, month: 'short' })}</span>
                    <span className="block text-2xl font-extrabold leading-tight">{d.toLocaleDateString('en-GB', { ...tz, day: 'numeric' })}</span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[11px] font-bold uppercase text-saltire">{EVENT_TYPE_LABEL[e.type]}</span>
                    <span className="block font-bold text-ink">{e.name}</span>
                    <span className="block text-sm text-slate-500">
                      {e.circuit} · {e.feePence ? formatGBP(e.feePence) : 'Free'}
                    </span>
                    <span className="mt-2 inline-block rounded-full px-2 py-0.5 text-[11px] font-bold text-slate-600 ring-1 ring-slate-300">{badge}</span>
                  </span>
                </Link>
              );
            })}
          </nav>

          {sel && (
            <div className="min-w-0 flex-[999_1_480px] space-y-5">
              <section className={card}>
                <p className="text-xs font-bold uppercase tracking-wide text-saltire">{EVENT_TYPE_LABEL[sel.type]}</p>
                <h2 className="mt-1 font-display text-3xl font-bold">{sel.name}</h2>
                {sel.status === 'postponed' && (
                  <p className="mt-2 rounded-lg bg-amber-50 p-2 text-sm font-semibold ring-1 ring-amber-300">Postponed: new date to be confirmed.</p>
                )}
                <dl className="mt-3 grid grid-cols-[130px_1fr] gap-x-3 gap-y-2 text-sm">
                  <dt className="flex items-center gap-1.5 text-slate-500">
                    <CalendarDays className="h-4 w-4" aria-hidden="true" /> When
                  </dt>
                  <dd className="font-semibold">{new Date(sel.startsAt).toLocaleString('en-GB', { ...tz, dateStyle: 'full', timeStyle: 'short' })}</dd>
                  <dt className="flex items-center gap-1.5 text-slate-500">
                    <MapPin className="h-4 w-4" aria-hidden="true" /> Where
                  </dt>
                  <dd>{sel.circuit}</dd>
                  <dt className="text-slate-500">Who can book</dt>
                  <dd>{sel.type === 'race' ? 'Entered by the Fixture & Event Officer' : 'Active members and staff'}</dd>
                  <dt className="text-slate-500">Fee</dt>
                  <dd className="font-bold">{sel.feePence ? formatGBP(sel.feePence) : 'Free'}</dd>
                  <dt className="text-slate-500">Places</dt>
                  <dd>{sel.taken >= sel.capacity ? `Full (${sel.capacity})` : `${sel.capacity - sel.taken} of ${sel.capacity} left`}</dd>
                </dl>
                {sel.accessNotes && (
                  <p className="mt-3 rounded-lg bg-mist p-3 text-sm">
                    <strong>Communication at this event:</strong> {sel.accessNotes}
                  </p>
                )}
                {sel.details && <p className="mt-3 whitespace-pre-wrap text-sm text-slate-600">{sel.details}</p>}
                <p className="mt-3 text-xs text-slate-500">SDK software does not replace the circuit&apos;s safety briefing, marshals or race control.</p>
              </section>

              {/* What this person can do next */}
              {sel.mine?.state === 'pending_so' && (
                <section className={`${card} ring-2 ring-amber-400`}>
                  <h2 className={h2}>Waiting for the Safeguarding Officer</h2>
                  <p className="text-sm">Your parent / guardian has signed. The Safeguarding Officer will check and approve your booking, then you can pay.</p>
                </section>
              )}

              {sel.mine && sel.mine.state === 'booked' && !sel.mine.paid && sel.feePence > 0 && (
                <section className={`${card} ring-2 ring-[#58b7ff]`}>
                  <h2 className={h2}>{sel.mine.claimedAt ? 'Payment sent: being checked' : 'Pay for your place'}</h2>
                  {settings.bank ? (
                    <div className="rounded-lg bg-mist p-4 ring-1 ring-slate-200">
                      <p className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-saltire">
                        <Landmark className="h-4 w-4" aria-hidden="true" /> Bank transfer to SDK
                      </p>
                      <dl className="grid grid-cols-[130px_1fr] gap-y-1.5 text-sm">
                        <dt className="text-slate-500">Amount</dt>
                        <dd className="text-lg font-bold">{formatGBP(sel.feePence)}</dd>
                        <dt className="text-slate-500">Account name</dt>
                        <dd className="font-semibold">{settings.bank.name}</dd>
                        <dt className="text-slate-500">Sort code</dt>
                        <dd className="font-mono font-semibold">{settings.bank.sortCode}</dd>
                        <dt className="text-slate-500">Account number</dt>
                        <dd className="font-mono font-semibold">{settings.bank.account}</dd>
                        <dt className="text-slate-500">Reference</dt>
                        <dd className="font-mono text-base font-bold text-saltire">{sel.reference}</dd>
                      </dl>
                    </div>
                  ) : (
                    <p className="text-sm text-slate-600">Payment details will appear here soon.</p>
                  )}
                  <p className="mt-3 text-xs text-slate-500">{EVENT_TERMS}</p>
                  {sel.mine.claimedAt ? (
                    <p className="mt-3 text-sm">Thank you. Staff will mark it paid when it reaches SDK&apos;s bank.</p>
                  ) : (
                    <form action={paidAction}>
                      <input type="hidden" name="id" value={sel.id} />
                      <button type="submit" className={`${btn} mt-4`}>
                        I have paid
                      </button>
                      <p className="mt-2 text-xs text-slate-500">
                        Please pay before the event. If it is still unpaid 2 days before, the SDK team will contact you.
                      </p>
                    </form>
                  )}
                </section>
              )}

              {sel.mine?.paid && <p className={`${card} text-sm font-semibold text-emerald-700`}>✓ You are booked and paid. See you there!</p>}

              {!sel.mine && sel.type === 'race' && (
                <section className={card}>
                  <h2 className={h2}>Race entry</h2>
                  <p className="text-sm">
                    Championship races are entered by the <strong>Fixture &amp; Event Officer</strong> and SDK staff. If you want to race, tell the Fixture
                    &amp; Event Officer.
                  </p>
                </section>
              )}

              {!sel.mine && sel.type !== 'race' && sel.status === 'upcoming' && !mayBook && (
                <p className={`${card} text-sm`}>Booking is for active SDK members and staff.</p>
              )}

              {!sel.mine && sel.type !== 'race' && sel.status === 'upcoming' && mayBook && sel.taken < sel.capacity && (
                <section className={`${card} ring-2 ring-[#58b7ff]`}>
                  <h2 className={h2}>Book your place</h2>
                  <form action={bookAction} className="space-y-4">
                    <input type="hidden" name="id" value={sel.id} />
                    {junior && (
                      <div className="rounded-lg bg-amber-50 p-4 ring-1 ring-amber-300">
                        <p className="font-bold">Parent / guardian permission (junior members 14–17)</p>
                        <p className="mt-1 text-sm">
                          Your parent or guardian signs here on your phone. Then the Safeguarding Officer checks and approves your booking.
                        </p>
                        <label className="mt-3 block text-sm font-semibold">
                          Parent / guardian full name
                          <input
                            name="guardianName"
                            required
                            minLength={3}
                            maxLength={80}
                            autoComplete="off"
                            className="mt-1 block w-full rounded-md border px-3 py-2 text-sm"
                          />
                        </label>
                        <SignatureField name="signature" label="Parent / guardian signature" />
                      </div>
                    )}
                    <label className="flex items-start gap-2 text-sm">
                      <input type="checkbox" name="terms" required className="mt-0.5 h-5 w-5" />
                      <span>I understand: {EVENT_TERMS}</span>
                    </label>
                    <button type="submit" className={btn}>
                      {junior ? 'Send for approval' : `Book place${sel.feePence ? ` · ${formatGBP(sel.feePence)}` : ''}`}
                    </button>
                  </form>
                </section>
              )}

              {!sel.mine && sel.type === 'practice' && sel.status === 'upcoming' && mayBook && sel.taken >= sel.capacity && (
                <section className={card}>
                  <h2 className={h2}>Session full</h2>
                  {sel.waiting ? (
                    <p className="text-sm font-semibold text-saltire">
                      You are on the waiting list. If a place comes free you move up automatically and we tell you.
                    </p>
                  ) : (
                    <form action={waitAction}>
                      <input type="hidden" name="id" value={sel.id} />
                      <p className="text-sm">All places are taken. Join the waiting list: if a place comes free you move up automatically and we tell you.</p>
                      <button type="submit" className={`${btn} mt-3`}>
                        Join waiting list
                      </button>
                    </form>
                  )}
                </section>
              )}
            </div>
          )}
        </div>
      )}

      <section className={`${card} mt-6`}>
        <h2 className={h2}>My bookings</h2>
        {mine.length === 0 ? (
          <p className="text-sm text-slate-600">No bookings yet.</p>
        ) : (
          <ul className="divide-y divide-slate-100 text-sm">
            {mine.map((e) => (
              <li key={e.id} className="flex flex-wrap justify-between gap-2 py-2">
                <Link href={`/portal/events?id=${e.id}`} className="font-semibold text-ink hover:underline">
                  {e.name}
                </Link>
                <span className="text-slate-600">
                  {new Date(e.startsAt).toLocaleDateString('en-GB', { ...tz, day: 'numeric', month: 'short', year: 'numeric' })} ·{' '}
                  {e.waiting ? 'Waiting list' : e.mine?.state === 'pending_so' ? 'Waiting for Safeguarding' : e.mine?.paid ? 'Paid' : 'Not paid yet'}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
