import Link from 'next/link';
import { CalendarDays, Landmark, MapPin } from 'lucide-react';
import { PageTitle } from '@/components/dashboard';
import { requireUser } from '@/lib/auth/session';
import { canBookEvents, EVENT_TERMS, memberEvents } from '@/lib/event-booking';
import { formatGBP } from '@/lib/finance/money';
import { EVENT_TYPE_LABEL, NO_LIMIT } from '@/lib/karting';
import { paymentSettings } from '@/lib/membership/payment';
import { Account } from '@/lib/models';
import { EventFields } from '@/components/EventFields';
import { toUkLocal } from '@/lib/event-create';
import { readEventDraft } from '@/lib/event-draft';
import { bookAction, cancelPlaceAction, createMemberEventAction, editMyEventAction, paidAction, waitAction } from './actions';
import { canCreateAsMember, canCreateAsStaff } from '@/lib/event-create';

export const dynamic = 'force-dynamic';

const card = 'rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200';
const h2 = 'mb-3 font-display text-sm font-bold uppercase tracking-wide text-ink';
const btn = 'inline-flex h-11 items-center rounded-md bg-saltire px-5 text-sm font-semibold text-white hover:bg-saltire-dark disabled:opacity-50';
const tz = { timeZone: 'Europe/London' } as const;
const OK: Record<string, string> = {
  booked: 'Booked. Please pay before the event.',
  waiting: 'You are on the waiting list. We will tell you if a place comes free.',
  paid: 'Thank you. Staff will check your payment.',
  cancelled: 'Your place has been cancelled.',
  created: 'Your practice session is published here and on Discord.',
  edited: 'Saved. Discord is updated too.',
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
  const draft = sp.error ? await readEventDraft() : null;
  const mayCreate = !canCreateAsStaff(user) && (await canCreateAsMember(user));
  const sel = events.find((e) => e.id === sp.id) ?? events[0];
  const mine = events.filter((e) => e.mine || e.waiting);

  return (
    <>
      <PageTitle
        title="Events & Bookings"
        intro="Book SDK races, practice sessions and social events. Active adult members can also create a practice session. Everything is in writing."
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
                  : full
                    ? e.type === 'practice'
                      ? 'Full · waiting list'
                      : 'Full'
                    : e.capacity >= NO_LIMIT
                      ? 'Places available'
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
                  <dd>Active members and staff (juniors: Safeguarding checks with your parent / guardian)</dd>
                  <dt className="text-slate-500">How to pay</dt>
                  <dd>
                    {sel.external
                      ? `Enter and pay the host club (${sel.external.hostClub})${sel.external.feeText ? `: ${sel.external.feeText}` : ''}`
                      : sel.payMethod === 'circuit'
                        ? `Pay the circuit yourself${sel.payInfo ? `: ${sel.payInfo}` : ''}`
                        : 'Bank transfer to SDK'}
                  </dd>
                  {sel.createdBy && (
                    <>
                      <dt className="text-slate-500">Created by</dt>
                      <dd>{sel.createdBy}</dd>
                    </>
                  )}
                  <dt className="text-slate-500">Fee</dt>
                  <dd className="font-bold">{sel.feePence ? formatGBP(sel.feePence) : 'Free'}</dd>
                  <dt className="text-slate-500">Places</dt>
                  <dd>
                    {sel.capacity >= NO_LIMIT
                      ? 'No limit'
                      : sel.taken >= sel.capacity
                        ? `Full (${sel.capacity})`
                        : `${sel.capacity - sel.taken} of ${sel.capacity} left`}
                  </dd>
                </dl>
                {sel.accessNotes && (
                  <p className="mt-3 rounded-lg bg-mist p-3 text-sm">
                    <strong>Communication at this event:</strong> {sel.accessNotes}
                  </p>
                )}
                {sel.details && <p className="mt-3 whitespace-pre-wrap text-sm text-slate-600">{sel.details}</p>}
                <p className="mt-3 text-xs text-slate-500">SDK software does not replace the circuit&apos;s safety briefing, marshals or race control.</p>
              </section>

              {sel.createdByMe && sel.status !== 'cancelled' && (
                <details className={card}>
                  <summary className="cursor-pointer font-display text-sm font-bold uppercase tracking-wide text-ink">Edit my practice session</summary>
                  <form action={editMyEventAction} className="mt-4 grid gap-3 sm:grid-cols-2">
                    <input type="hidden" name="id" value={sel.id} />
                    <EventFields
                      staff={false}
                      type="practice"
                      v={{
                        name: sel.name,
                        circuit: sel.circuit,
                        startsAt: toUkLocal(new Date(sel.startsAt)),
                        capacity: sel.capacity,
                        fee: sel.feePence ? (sel.feePence / 100).toFixed(2) : '',
                        payInfo: sel.payInfo,
                        accessNotes: sel.accessNotes,
                        details: sel.details,
                      }}
                    />
                    <button type="submit" className={`${btn} sm:w-fit`}>
                      Save changes
                    </button>
                  </form>
                </details>
              )}

              {/* What this person can do next */}

              {sel.mine?.state === 'pending_so' && (
                <section className={`${card} ring-2 ring-amber-400`}>
                  <h2 className={h2}>Waiting for the Safeguarding Officer</h2>
                  <p className="text-sm">
                    Your place is held. The Safeguarding Officer will check with your parent or guardian, then confirm. After that you can pay.
                  </p>
                </section>
              )}

              {sel.external && (
                <section className={card}>
                  <h2 className={h2}>Hosted by another club</h2>
                  <dl className="grid grid-cols-[130px_1fr] gap-x-3 gap-y-2 text-sm">
                    <dt className="text-slate-500">Host club</dt>
                    <dd>
                      {sel.external.hostClub}, {sel.external.country}
                    </dd>
                    {sel.external.endsAt && (
                      <>
                        <dt className="text-slate-500">Ends</dt>
                        <dd>{new Date(sel.external.endsAt).toLocaleString('en-GB', { ...tz, dateStyle: 'full', timeStyle: 'short' })}</dd>
                      </>
                    )}
                    {sel.external.entryDeadline && (
                      <>
                        <dt className="text-slate-500">Entries close</dt>
                        <dd className="font-bold">{new Date(sel.external.entryDeadline).toLocaleDateString('en-GB', { ...tz, dateStyle: 'full' })}</dd>
                      </>
                    )}
                  </dl>
                  <p className="mt-3 text-sm">
                    Register here so other SDK members can see you are going and share travel. <strong>You still enter and pay the host club yourself.</strong>{' '}
                    SDK takes no money.
                  </p>
                  {sel.payInfo && !sel.payInfo.startsWith('https://') && (
                    <p className="mt-3 rounded-lg bg-mist p-3 text-sm font-semibold">How to enter: {sel.payInfo}</p>
                  )}
                  <div className="mt-3 flex flex-wrap gap-2">
                    {sel.payInfo?.startsWith('https://') && (
                      <a href={sel.payInfo} target="_blank" rel="noopener noreferrer" className={btn}>
                        Host entry page
                      </a>
                    )}
                    {sel.external.docLinks && (
                      <a
                        href={sel.external.docLinks}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-11 items-center rounded-md px-5 text-sm font-semibold ring-1 ring-slate-300"
                      >
                        Regulations / documents
                      </a>
                    )}
                  </div>
                </section>
              )}

              {!sel.external && sel.mine && sel.mine.state !== 'pending_so' && sel.payMethod === 'circuit' && (
                <section className={`${card} ring-2 ring-[#58b7ff]`}>
                  <h2 className={h2}>You are booked: pay the circuit</h2>
                  <p className="text-sm">
                    SDK does not take the money for this event. Book and pay the circuit yourself{sel.feePence ? ` (${formatGBP(sel.feePence)})` : ''}:
                  </p>
                  <p className="mt-2 rounded-lg bg-mist p-3 text-sm font-semibold">{sel.payInfo || 'The organiser will add how to pay.'}</p>
                  <p className="mt-2 text-xs text-slate-500">Tell the circuit you are with Scotland Deaf Karting.</p>
                </section>
              )}

              {sel.mine && sel.mine.state !== 'pending_so' && sel.payMethod !== 'circuit' && !sel.mine.paid && sel.feePence > 0 && (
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

              {(sel.waiting || (sel.mine && !sel.mine.paid && !sel.mine.claimedAt)) && sel.status === 'upcoming' && (
                <form action={cancelPlaceAction} className={`${card} text-sm`}>
                  <input type="hidden" name="id" value={sel.id} />
                  <p>Cannot come? Give your place back so someone else can have it.</p>
                  <button type="submit" className="mt-3 h-10 rounded-md px-4 text-sm font-semibold text-red-700 ring-1 ring-red-300">
                    Cancel my place
                  </button>
                </form>
              )}

              {!sel.mine && sel.status === 'upcoming' && !mayBook && <p className={`${card} text-sm`}>Booking is for active SDK members and staff.</p>}

              {!sel.mine && sel.status === 'upcoming' && mayBook && sel.taken < sel.capacity && (
                <section className={`${card} ring-2 ring-[#58b7ff]`}>
                  <h2 className={h2}>Book your place</h2>
                  <form action={bookAction} className="space-y-4">
                    <input type="hidden" name="id" value={sel.id} />
                    {junior && (
                      <p className="rounded-lg bg-amber-50 p-3 text-sm ring-1 ring-amber-300">
                        Junior members (14–17): your place is held, and the <strong>Safeguarding Officer</strong> checks with your parent or guardian before it
                        is confirmed.
                      </p>
                    )}
                    <label className="flex items-start gap-2 text-sm">
                      <input type="checkbox" name="terms" required className="mt-0.5 h-5 w-5" />
                      <span>I understand: {EVENT_TERMS}</span>
                    </label>
                    <button type="submit" className={btn}>
                      {sel.external ? "Register: I'm going" : `Book place${sel.feePence ? ` · ${formatGBP(sel.feePence)}` : ''}`}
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

      {mayCreate && (
        <details className={`${card} mt-6`} open={draft ? true : undefined}>
          <summary className="cursor-pointer font-display text-sm font-bold uppercase tracking-wide text-ink">Create a practice session</summary>
          <form action={createMemberEventAction} className="mt-4 grid gap-3 sm:grid-cols-2">
            <EventFields key={draft ? 'draft' : 'new'} staff={false} type="practice" v={draft ?? undefined} />
            <p className="text-xs text-slate-500 sm:col-span-2">
              Your practice session is published straight away here and in #event-calendar on Discord. Everyone pays the circuit directly: SDK takes no money
              for member events.
            </p>
            <button type="submit" className={`${btn} sm:w-fit`}>
              Publish practice session
            </button>
          </form>
        </details>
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
                  {e.waiting
                    ? 'Waiting list'
                    : e.mine?.state === 'pending_so'
                      ? 'Waiting for Safeguarding'
                      : e.external
                        ? 'Going · enter with host'
                        : e.payMethod === 'circuit'
                          ? 'Booked · pay the circuit'
                          : e.mine?.paid
                            ? 'Paid'
                            : 'Not paid yet'}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
