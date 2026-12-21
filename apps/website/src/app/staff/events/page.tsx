import Link from 'next/link';
import { redirect } from 'next/navigation';
import { isValidObjectId } from 'mongoose';
import { CalendarDays, LayoutGrid, MapPin, Plus, Search, X } from 'lucide-react';
import { PageTitle } from '@/components/dashboard';
import { EventFields, type SeasonOption } from '@/components/EventFields';
import { requireUser } from '@/lib/auth/session';
import { connectDb } from '@/lib/db';
import { toUkLocal } from '@/lib/event-create';
import { readEventDraft } from '@/lib/event-draft';
import {
  Championship,
  Driver,
  EVENT_STATUS_LABEL,
  EVENT_TYPE_HINT,
  EVENT_TYPE_LABEL,
  getEdkcSelection,
  KartEvent,
  NEW_EVENT_TYPES,
  NO_LIMIT,
  type EventType,
  type NewEventType,
} from '@/lib/karting';
import { Account } from '@/lib/models';
import { createEvent } from './actions';
import { EventPanel, type PanelTab } from './EventPanel';
import { STATUS_TONE, TYPE_COLOUR } from './event-style';
import { NewEventWizard, Stepper } from './NewEventWizard';
import { VisibilityLabel } from './PublicSwitch';

export const dynamic = 'force-dynamic';

const FILTERS = [
  ['', 'All'],
  ['upcoming', 'Upcoming'],
  ['draft', 'Draft'],
  ['postponed', 'Postponed'],
  ['cancelled', 'Cancelled'],
  ['finished', 'Finished'],
] as const;
const PANEL_TABS: PanelTab[] = ['overview', 'drivers', 'teams', 'payments', 'discord', 'settings'];
const tz = { timeZone: 'Europe/London' } as const;
const PAY_LABELS = { sdk_bank: 'SDK bank transfer', circuit: 'Pay yourself (circuit / host club)' };

type Params = { view?: string; s?: string; q?: string; m?: string; id?: string; tab?: string; new?: string; date?: string; ok?: string; error?: string };

/** "2027-01" in UK time. */
const monthKey = (d: Date) => toUkLocal(d).slice(0, 7);

export default async function EventsPage({ searchParams }: { searchParams: Promise<Params> }) {
  // Fixture & Event Officer / staff manage events; the Safeguarding Officer opens it to confirm junior places.
  const user = await requireUser();
  if (!user.permissions.includes('events.update') && !user.permissions.includes('safeguarding.manage')) redirect('/portal?denied=1');
  const canCreate = user.permissions.includes('events.create');
  const sp = await searchParams;
  const view = sp.view === 'calendar' ? 'calendar' : 'cards';
  const s = sp.s ?? '';
  const q = (sp.q ?? '').trim().toLowerCase();
  const month = /^\d{4}-\d{2}$/.test(sp.m ?? '') ? sp.m! : monthKey(new Date());

  /** Link to this page, keeping the current view / filter / search / month. */
  const href = (over: Partial<Params>) => {
    const p = new URLSearchParams();
    const all: Partial<Params> = { view: view === 'calendar' ? 'calendar' : undefined, s: s || undefined, q: sp.q || undefined, m: sp.m, ...over };
    for (const [k, v] of Object.entries(all)) if (v) p.set(k, v);
    const qs = p.toString();
    return `/staff/events${qs ? `?${qs}` : ''}`;
  };

  await connectDb();
  const [events, drivers, champs, edkc] = await Promise.all([
    KartEvent.find().sort({ startsAt: -1 }).limit(300).lean(),
    Driver.find({ active: true }).sort({ number: 1 }).lean(),
    Championship.find({}, { season: 1, kind: 1, name: 1, rounds: 1 }).sort({ season: -1 }).lean(),
    getEdkcSelection(),
  ]);
  const seasons: SeasonOption[] = champs.map((c) => ({
    id: String(c._id),
    name: `${c.season} ${c.name}`,
    kind: c.kind,
    rounds: c.rounds.map((x) => ({ name: x.name, free: !x.eventId })),
  }));
  const draft = sp.error ? await readEventDraft() : null;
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

  const matches = (e: (typeof events)[number]) =>
    !q || [e.name, e.circuit, EVENT_TYPE_LABEL[e.type], e.external?.hostClub ?? ''].some((x) => x.toLowerCase().includes(q));
  const list = events.filter((e) => (!s || e.status === s) && matches(e));
  // Cards: next events first, then the most recent past ones.
  const now = Date.now();
  const cards = [
    ...list.filter((e) => new Date(e.startsAt).getTime() >= now).sort((a, b) => +new Date(a.startsAt) - +new Date(b.startsAt)),
    ...list.filter((e) => new Date(e.startsAt).getTime() < now),
  ];
  const counts = Object.fromEntries(FILTERS.map(([k]) => [k, k ? events.filter((e) => e.status === k).length : events.length]));
  const sel = sp.id && isValidObjectId(sp.id) ? events.find((e) => String(e._id) === sp.id) : undefined;
  const newType = (NEW_EVENT_TYPES as readonly string[]).includes(sp.new ?? '') ? (sp.new as NewEventType) : null;
  const wizardOpen = canCreate && !!sp.new;
  const startDefault = /^\d{4}-\d{2}-\d{2}$/.test(sp.date ?? '') ? `${sp.date}T19:00` : undefined;

  return (
    <>
      <PageTitle title="Event Management" intro="Plan, publish and run SDK events. Discord updates by itself.">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex gap-1 rounded-lg p-1 ring-1 ring-slate-200" role="group" aria-label="View">
            {(
              [
                ['cards', 'Cards', LayoutGrid],
                ['calendar', 'Calendar', CalendarDays],
              ] as const
            ).map(([v, label, Icon]) => (
              <Link
                key={v}
                href={href({ view: v === 'calendar' ? 'calendar' : undefined, id: undefined })}
                aria-current={view === v ? 'page' : undefined}
                className={`inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-sm font-semibold ${view === v ? 'bg-saltire text-white' : 'text-slate-600 hover:bg-mist'}`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" /> {label}
              </Link>
            ))}
          </div>
          {canCreate && (
            <Link
              href={href({ new: '1', id: undefined })}
              className="inline-flex h-11 items-center gap-1.5 rounded-md bg-saltire px-5 text-sm font-bold text-white hover:bg-saltire-dark"
            >
              <Plus className="h-4 w-4" aria-hidden="true" /> New event
            </Link>
          )}
        </div>
      </PageTitle>

      {sp.ok && (
        <p role="status" className="mb-4 rounded-lg bg-emerald-50 p-3 text-sm font-semibold text-emerald-800 ring-1 ring-emerald-300">
          {sp.ok}
        </p>
      )}
      {sp.error && !wizardOpen && (
        <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm font-semibold text-red-700 ring-1 ring-red-300">
          {sp.error}
        </p>
      )}

      <div className="mb-5 flex flex-wrap items-center gap-2">
        {FILTERS.map(([k, l]) => (
          <Link
            key={k}
            href={href({ s: k || undefined, id: undefined })}
            aria-current={s === k ? 'page' : undefined}
            className={`rounded-full px-3 py-1.5 text-xs font-bold ring-1 ${s === k ? 'bg-saltire text-white ring-saltire' : 'text-slate-600 ring-slate-200 hover:bg-mist'}`}
          >
            {l} <span className="opacity-75">{counts[k]}</span>
          </Link>
        ))}
        <form action="/staff/events" className="ml-auto flex items-center gap-1" role="search">
          {view === 'calendar' && <input type="hidden" name="view" value="calendar" />}
          {s && <input type="hidden" name="s" value={s} />}
          <label className="sr-only" htmlFor="ev-search">
            Search events
          </label>
          <input id="ev-search" name="q" defaultValue={sp.q ?? ''} placeholder="Search events…" className="h-9 w-56 rounded-md border px-3 text-sm" />
          <button type="submit" className="flex h-9 w-9 items-center justify-center rounded-md ring-1 ring-slate-300" aria-label="Search">
            <Search className="h-4 w-4" aria-hidden="true" />
          </button>
        </form>
      </div>

      {view === 'cards' ? (
        cards.length === 0 ? (
          <p className="rounded-xl bg-white p-6 text-sm text-slate-500 ring-1 ring-slate-200">No events here.</p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {cards.map((e) => {
              const id = String(e._id);
              const noLimit = e.capacity >= NO_LIMIT;
              const pct = noLimit ? 0 : Math.min(100, Math.round((e.registrations.length / e.capacity) * 100));
              const sdkPaid = e.payMethod !== 'circuit' && (e.feePence ?? 0) > 0;
              const unpaid = sdkPaid ? e.registrations.filter((r) => !r.paid && r.state !== 'pending_so').length : 0;
              const juniors = e.registrations.filter((r) => r.state === 'pending_so').length;
              const alert = juniors
                ? `${juniors} junior${juniors === 1 ? '' : 's'} for Safeguarding`
                : unpaid && e.status === 'upcoming'
                  ? `${unpaid} not paid`
                  : e.external?.entryDeadline && e.status === 'upcoming'
                    ? `Entries close ${new Date(e.external.entryDeadline).toLocaleDateString('en-GB', { ...tz, day: 'numeric', month: 'short' })}`
                    : '';
              return (
                <Link
                  key={id}
                  href={href({ id })}
                  aria-current={sel && String(sel._id) === id ? 'true' : undefined}
                  className={`group overflow-hidden rounded-xl bg-white shadow-sm ring-1 transition-colors ${sel && String(sel._id) === id ? 'ring-2 ring-[#58b7ff]' : 'ring-slate-200 hover:ring-2 hover:ring-[#58b7ff]'}`}
                >
                  <span className="block h-1.5" style={{ background: TYPE_COLOUR[e.type] }} />
                  <span className="block p-4">
                    <span className="flex items-start justify-between gap-2">
                      <span className="text-[11px] font-extrabold uppercase tracking-wide" style={{ color: TYPE_COLOUR[e.type] }}>
                        {EVENT_TYPE_LABEL[e.type]}
                      </span>
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ring-1 ${STATUS_TONE[e.status]}`}>{EVENT_STATUS_LABEL[e.status]}</span>
                    </span>
                    <span className="mt-2 block text-lg font-extrabold leading-tight text-ink">{e.name}</span>
                    <span className="mt-1 flex items-center gap-1.5 text-sm text-slate-600">
                      <CalendarDays className="h-4 w-4" aria-hidden="true" />
                      {new Date(e.startsAt).toLocaleString('en-GB', {
                        ...tz,
                        weekday: 'short',
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                    <span className="mt-0.5 flex items-center gap-1.5 text-sm text-slate-500">
                      <MapPin className="h-4 w-4" aria-hidden="true" />
                      {e.circuit}
                      {e.external ? `, ${e.external.country}` : ''}
                    </span>
                    <VisibilityLabel ev={e} />
                    <span className="mt-3 flex items-center justify-between text-xs text-slate-600">
                      <span>{noLimit ? `${e.registrations.length} going` : `${e.registrations.length} / ${e.capacity}`}</span>
                      {alert && <span className="font-bold text-amber-700">{alert}</span>}
                    </span>
                    <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-mist">
                      <span
                        className="block h-full"
                        style={{ width: `${noLimit ? 100 : pct}%`, background: TYPE_COLOUR[e.type], opacity: noLimit ? 0.35 : 1 }}
                      />
                    </span>
                  </span>
                </Link>
              );
            })}
          </div>
        )
      ) : (
        <Calendar month={month} events={list} href={href} selId={sel ? String(sel._id) : null} canCreate={canCreate} />
      )}

      {sel && (
        <EventPanel
          ev={sel}
          tab={(PANEL_TABS as string[]).includes(sp.tab ?? '') ? (sp.tab as PanelTab) : 'overview'}
          href={href}
          user={user}
          events={events}
          drivers={drivers}
          seasons={seasons}
          edkc={edkc}
          nameOf={nameOf}
          draft={draft}
        />
      )}

      {wizardOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-ev-h"
        >
          <div className="my-8 w-full max-w-3xl rounded-2xl bg-white p-6 shadow-2xl ring-1 ring-slate-200">
            <div className="flex items-start justify-between gap-3">
              <h2 id="new-ev-h" className="font-display text-xl font-extrabold uppercase text-ink">
                New event{newType ? `: ${EVENT_TYPE_LABEL[newType]}` : ''}
              </h2>
              <Link href={href({ new: undefined, date: undefined })} aria-label="Close" className="rounded-md p-1 text-slate-500 hover:bg-mist">
                <X className="h-5 w-5" aria-hidden="true" />
              </Link>
            </div>
            {sp.error && (
              <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm font-semibold text-red-700 ring-1 ring-red-300">
                {sp.error}
              </p>
            )}
            {!newType ? (
              <>
                <Stepper at={0} />
                <p className="mt-5 text-sm text-slate-600">What kind of event? The next steps only ask for what that type needs.</p>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {NEW_EVENT_TYPES.map((t) => (
                    <Link
                      key={t}
                      href={href({ new: t, date: sp.date })}
                      className="rounded-lg border-l-4 p-3 text-sm ring-1 ring-slate-200 transition-colors hover:bg-saltire/15 hover:ring-2 hover:ring-[#58b7ff] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#58b7ff]"
                      style={{ borderLeftColor: TYPE_COLOUR[t] }}
                    >
                      <span className="block font-bold text-ink">{EVENT_TYPE_LABEL[t]}</span>
                      <span className="mt-1 block text-xs text-slate-500">{EVENT_TYPE_HINT[t]}</span>
                    </Link>
                  ))}
                </div>
              </>
            ) : (
              <NewEventWizard
                key={draft ? 'draft' : newType}
                action={createEvent}
                typeLabel={EVENT_TYPE_LABEL[newType]}
                backHref={href({ new: '1', date: sp.date })}
                payLabels={PAY_LABELS}
                canPublish={user.permissions.includes('events.publish')}
                startPublic={!!draft && !draft.id && draft.showOnWebsite === '1'}
                details={
                  <EventFields
                    staff
                    type={newType}
                    seasons={seasons}
                    part="details"
                    v={draft && !draft.id ? draft : startDefault ? { startsAt: startDefault } : undefined}
                  />
                }
                payment={<EventFields staff type={newType} seasons={seasons} part="payment" v={draft && !draft.id ? draft : undefined} />}
              />
            )}
          </div>
        </div>
      )}
    </>
  );
}

/** Month grid, Monday first. Events show as coloured chips; an empty day starts a New event on that date. */
function Calendar({
  month,
  events,
  href,
  selId,
  canCreate,
}: {
  month: string;
  events: { _id: unknown; name: string; type: EventType; startsAt: Date }[];
  href: (over: Partial<Params>) => string;
  selId: string | null;
  canCreate: boolean;
}) {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const first = new Date(Date.UTC(y, m - 1, 1));
  const daysIn = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const lead = (first.getUTCDay() + 6) % 7; // Monday = 0
  const shift = (n: number) => {
    const d = new Date(Date.UTC(y, m - 1 + n, 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
  };
  const byDay = new Map<number, typeof events>();
  for (const e of events) {
    const local = toUkLocal(new Date(e.startsAt));
    if (local.slice(0, 7) !== month) continue;
    const day = Number(local.slice(8, 10));
    byDay.set(day, [...(byDay.get(day) ?? []), e]);
  }
  const today = toUkLocal(new Date()).slice(0, 10);
  const cells = Array.from({ length: Math.ceil((lead + daysIn) / 7) * 7 }, (_, i) => i - lead + 1);
  const title = first.toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  return (
    <section aria-label={`Calendar ${title}`} className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
      <div className="flex items-center justify-between">
        <Link href={href({ m: shift(-1) })} className="rounded-md px-3 py-1.5 text-sm font-bold ring-1 ring-slate-300" aria-label="Previous month">
          ‹
        </Link>
        <h2 className="font-display text-xl font-extrabold text-ink">{title}</h2>
        <Link href={href({ m: shift(1) })} className="rounded-md px-3 py-1.5 text-sm font-bold ring-1 ring-slate-300" aria-label="Next month">
          ›
        </Link>
      </div>
      <div className="mt-4 grid grid-cols-7 gap-1.5">
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
          <div key={d} className="text-center text-[11px] font-extrabold uppercase text-slate-500">
            {d}
          </div>
        ))}
        {cells.map((d, i) => {
          if (d < 1 || d > daysIn) return <div key={i} aria-hidden="true" />;
          const date = `${month}-${String(d).padStart(2, '0')}`;
          const list = byDay.get(d) ?? [];
          return (
            <div key={i} className={`min-h-[84px] rounded-lg bg-mist p-1.5 ${date === today ? 'ring-2 ring-[#58b7ff]' : ''}`}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500">{d}</span>
                {canCreate && list.length === 0 && (
                  <Link href={href({ new: '1', date })} className="text-xs font-bold text-slate-400 hover:text-saltire" aria-label={`New event on ${date}`}>
                    +
                  </Link>
                )}
              </div>
              {list.map((e) => (
                <Link
                  key={String(e._id)}
                  href={href({ id: String(e._id) })}
                  className={`mt-1 block truncate rounded px-1.5 py-1 text-[11px] font-bold text-ink hover:underline ${selId === String(e._id) ? 'ring-2 ring-[#58b7ff]' : ''}`}
                  style={{ borderLeft: `3px solid ${TYPE_COLOUR[e.type]}`, background: `${TYPE_COLOUR[e.type]}22` }}
                >
                  {e.name}
                </Link>
              ))}
            </div>
          );
        })}
      </div>
      <div className="mt-4 flex flex-wrap gap-3">
        {NEW_EVENT_TYPES.map((t) => (
          <span key={t} className="inline-flex items-center gap-1.5 text-xs text-slate-600">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: TYPE_COLOUR[t] }} />
            {EVENT_TYPE_LABEL[t]}
          </span>
        ))}
      </div>
    </section>
  );
}
