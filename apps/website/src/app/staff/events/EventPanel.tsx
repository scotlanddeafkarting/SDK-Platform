import Link from 'next/link';
import { X } from 'lucide-react';
import { EventFields, type SeasonOption } from '@/components/EventFields';
import type { CurrentUser } from '@/lib/auth/session';
import type { Permission } from '@/lib/rbac';
import { toUkLocal } from '@/lib/event-create';
import type { EventDraft } from '@/lib/event-draft';
import { formatGBP } from '@/lib/finance/money';
import {
  CATEGORY_LABEL,
  EVENT_STATUS_LABEL,
  EVENT_TYPE_LABEL,
  NO_LIMIT,
  PAY_METHOD_LABEL,
  TEAM_SIZE,
  type DriverDoc,
  type KartEventDoc,
  type TeamSelectionDoc,
} from '@/lib/karting';
import {
  cancelEventAction,
  decideJuniorAction,
  deleteEventAction,
  editEventAction,
  refreshDiscordAction,
  registerDriver,
  saveTeamsAction,
  setEventStatus,
  updateRegistration,
} from './actions';
import { STATUS_TONE, TYPE_COLOUR } from './event-style';
import { PublicSwitch } from './PublicSwitch';

export type PanelTab = 'overview' | 'drivers' | 'teams' | 'payments' | 'discord' | 'settings';
type Params = Record<string, string | undefined>;

const tz = { timeZone: 'Europe/London' } as const;
const h3 = 'font-display text-sm font-bold uppercase tracking-wide text-ink';
const btn = 'h-10 rounded-md bg-saltire px-4 text-sm font-semibold text-white hover:bg-saltire-dark';
const btnLine = 'h-10 rounded-md px-4 text-sm font-semibold text-ink ring-1 ring-slate-300 hover:bg-mist';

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

/** The side panel for one event: tabs show only what that event type needs. */
export function EventPanel({
  ev,
  tab,
  href,
  user,
  events,
  drivers,
  seasons,
  edkc,
  nameOf,
  draft,
}: {
  ev: KartEventDoc;
  tab: PanelTab;
  href: (over: Params) => string;
  user: CurrentUser;
  events: KartEventDoc[];
  drivers: DriverDoc[];
  seasons: SeasonOption[];
  edkc: TeamSelectionDoc | null;
  nameOf: (k: string, n?: string | null) => string;
  draft: EventDraft | null;
}) {
  const sid = String(ev._id);
  const can = (p: Permission) => user.permissions.includes(p);
  // Other country events are run by the host club: no heats or check-in here.
  // Pay-yourself events: money goes to the circuit / host, so SDK does not track Paid.
  const sdkRuns = ev.type !== 'external';
  const sdkPaid = ev.payMethod !== 'circuit' && (ev.feePence ?? 0) > 0;
  const hasTeams = !!TEAM_SIZE[ev.type] || ev.type === 'edkc_team';
  const tabs: [PanelTab, string][] = [
    ['overview', 'Overview'],
    ['drivers', `Drivers ${ev.registrations.length}`],
    ...(hasTeams ? [['teams', 'Teams'] as [PanelTab, string]] : []),
    ...(sdkPaid ? [['payments', 'Payments'] as [PanelTab, string]] : []),
    ['discord', 'Discord'],
    ...(can('events.update') ? [['settings', 'Settings'] as [PanelTab, string]] : []),
  ];
  const active = tabs.some(([t]) => t === tab) ? tab : 'overview';
  // An edit that failed opens Settings again with what was typed.
  const current = draft?.id === sid ? 'settings' : active;
  const byId = new Map(drivers.map((d) => [String(d._id), d]));
  const juniors = ev.registrations.filter((r) => r.state === 'pending_so');
  const unpaid = sdkPaid ? ev.registrations.filter((r) => !r.paid && r.state !== 'pending_so') : [];
  const noLimit = ev.capacity >= NO_LIMIT;
  const when = new Date(ev.startsAt).toLocaleString('en-GB', { ...tz, dateStyle: 'full', timeStyle: 'short' });

  return (
    <>
      <Link href={href({ id: undefined, tab: undefined })} aria-label="Close event" className="fixed inset-0 z-40 bg-black/50" />
      <aside
        aria-label={`Event: ${ev.name}`}
        className="fixed inset-y-0 right-0 z-50 flex w-full max-w-2xl flex-col overflow-hidden bg-white shadow-2xl ring-1 ring-slate-200"
      >
        <span className="block h-1.5 shrink-0" style={{ background: TYPE_COLOUR[ev.type] }} />
        <div className="shrink-0 px-6 pt-5">
          <div className="flex items-start justify-between gap-3">
            <p className="text-xs font-extrabold uppercase tracking-wide" style={{ color: TYPE_COLOUR[ev.type] }}>
              {EVENT_TYPE_LABEL[ev.type]}
              {ev.champ ? ` · ${ev.champ.round}` : ''}
            </p>
            <Link href={href({ id: undefined, tab: undefined })} aria-label="Close" className="rounded-md p-1 text-slate-500 hover:bg-mist">
              <X className="h-5 w-5" aria-hidden="true" />
            </Link>
          </div>
          <h2 className="mt-1 text-2xl font-extrabold text-ink">{ev.name}</h2>
          <p className="mt-1 text-sm text-slate-600">
            {when} · {ev.circuit}
            {ev.external ? `, ${ev.external.country}` : ''}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className={`rounded-full px-3 py-1 text-xs font-bold ring-1 ${STATUS_TONE[ev.status]}`}>
              {EVENT_STATUS_LABEL[ev.status]}
              {ev.status === 'upcoming' && ev.discord && (ev.discord as { messageId?: string | null }).messageId ? ' · on Discord' : ''}
            </span>
            <StatusButtons ev={ev} canPublish={can('events.publish')} />
          </div>
          <nav aria-label="Event sections" className="mt-4 flex gap-1 overflow-x-auto border-b border-slate-200">
            {tabs.map(([t, label]) => (
              <Link
                key={t}
                href={href({ id: sid, tab: t === 'overview' ? undefined : t })}
                aria-current={current === t ? 'page' : undefined}
                className={`whitespace-nowrap border-b-[3px] px-3 py-2.5 text-sm font-bold ${current === t ? 'border-[#58b7ff] text-ink' : 'border-transparent text-slate-500 hover:text-ink'}`}
              >
                {label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {(juniors.length > 0 || (unpaid.length > 0 && ev.status === 'upcoming')) && (
            <p role="status" className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-300">
              {juniors.length > 0 && (
                <>
                  <strong>{juniors.length}</strong> junior{juniors.length === 1 ? '' : 's'} waiting for the Safeguarding Officer.{' '}
                </>
              )}
              {unpaid.length > 0 && ev.status === 'upcoming' && (
                <>
                  <strong>{unpaid.length}</strong> not paid yet.
                </>
              )}
            </p>
          )}

          {current === 'overview' && (
            <div className="space-y-4">
              <PublicSwitch id={sid} ev={ev} canPublish={can('events.publish')} />
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {(
                  [
                    ['Going', ev.registrations.length],
                    ['Places', noLimit ? 'No limit' : ev.capacity],
                    ['Waiting list', ev.waitingList.length],
                    ['Paid', sdkPaid ? ev.registrations.filter((r) => r.paid).length : '—'],
                  ] as const
                ).map(([l, n]) => (
                  <div key={l} className="rounded-lg bg-mist p-3">
                    <p className="text-[11px] font-bold uppercase text-slate-500">{l}</p>
                    <p className="mt-1 text-2xl font-bold text-ink">{n}</p>
                  </div>
                ))}
              </div>
              <dl className="grid grid-cols-[150px_1fr] gap-x-3 gap-y-2 text-sm">
                <dt className="text-slate-500">Entry fee</dt>
                <dd className="font-semibold">{ev.external ? (ev.external.feeText ?? '—') : ev.feePence ? formatGBP(ev.feePence) : 'Free'}</dd>
                <dt className="text-slate-500">How people pay</dt>
                <dd>{ev.external ? 'Enter and pay the host club' : PAY_METHOD_LABEL[ev.payMethod ?? 'sdk_bank']}</dd>
                {ev.payInfo && (
                  <>
                    <dt className="text-slate-500">{ev.external ? 'How to enter' : 'Circuit link / how to pay'}</dt>
                    <dd className="break-words">{ev.payInfo}</dd>
                  </>
                )}
                {ev.external && (
                  <>
                    <dt className="text-slate-500">Host club</dt>
                    <dd>{ev.external.hostClub}</dd>
                    {ev.external.entryDeadline && (
                      <>
                        <dt className="text-slate-500">Entries close</dt>
                        <dd>{new Date(ev.external.entryDeadline).toLocaleDateString('en-GB', { ...tz, dateStyle: 'full' })}</dd>
                      </>
                    )}
                  </>
                )}
                {ev.champ && (
                  <>
                    <dt className="text-slate-500">Championship</dt>
                    <dd>
                      {seasons.find((x) => x.id === ev.champ?.championshipId)?.name ?? 'Season'} · {ev.champ.round}
                    </dd>
                  </>
                )}
                {ev.accessNotes && (
                  <>
                    <dt className="text-slate-500">Communication</dt>
                    <dd>{ev.accessNotes}</dd>
                  </>
                )}
                {ev.createdBy && (
                  <>
                    <dt className="text-slate-500">Created by</dt>
                    <dd>
                      {ev.createdBy.name} ({ev.createdBy.staff ? 'staff' : 'member'})
                    </dd>
                  </>
                )}
              </dl>
              {ev.details && <p className="whitespace-pre-wrap rounded-lg bg-mist p-3 text-sm">{ev.details}</p>}
              {ev.cancelled && (
                <p className="rounded-lg bg-amber-50 p-3 text-sm ring-1 ring-amber-300">
                  <strong>
                    {ev.status === 'cancelled' ? 'Cancelled' : 'Postponed'} by {ev.cancelled.by}:
                  </strong>{' '}
                  {ev.cancelled.reason}
                  {ev.cancelled.movedTo
                    ? ` Places moved to ${events.find((x) => String(x._id) === ev.cancelled!.movedTo)?.name ?? 'another event'}.`
                    : ' New date to be confirmed.'}
                </p>
              )}
            </div>
          )}

          {current === 'drivers' && (
            <div className="space-y-4">
              <h3 className={h3}>{sdkRuns ? 'Drivers and check-in' : 'Going (registered with SDK)'}</h3>
              {ev.registrations.length === 0 ? (
                <p className="text-sm text-slate-500">Nobody registered yet.</p>
              ) : (
                <ul className="divide-y divide-slate-200">
                  {ev.registrations.map((r) => {
                    const d = byId.get(r.driverId);
                    return (
                      <li key={r.driverId} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-mist text-xs font-bold text-saltire">
                          {d?.number ?? nameOf(r.driverId, r.name).charAt(0)}
                        </span>
                        <span className="min-w-[160px] flex-1">
                          <span className="block font-bold text-ink">{nameOf(r.driverId, r.name)}</span>
                          <span className="block text-xs text-slate-500">
                            {d ? CATEGORY_LABEL[d.category] : r.category ? CATEGORY_LABEL[r.category] : ''}
                            {r.driverId.startsWith('acc:') ? ' · booked online' : ''}
                            {r.movedFrom ? ` · moved from ${r.movedFrom}` : ''}
                          </span>
                        </span>
                        {r.state === 'pending_so' ? (
                          can('safeguarding.manage') ? (
                            <span className="flex gap-1">
                              {(['approve', 'decline'] as const).map((x) => (
                                <form key={x} action={decideJuniorAction}>
                                  <input type="hidden" name="id" value={sid} />
                                  <input type="hidden" name="key" value={r.driverId} />
                                  <input type="hidden" name="decision" value={x} />
                                  <button
                                    type="submit"
                                    className={`h-8 rounded px-2 text-xs font-semibold ${x === 'approve' ? 'bg-saltire text-white' : 'text-red-700 ring-1 ring-red-300'}`}
                                  >
                                    {x === 'approve' ? 'Parent checked: confirm' : 'Decline'}
                                  </button>
                                </form>
                              ))}
                            </span>
                          ) : (
                            <span className="text-xs font-bold text-amber-700">Junior · SO to check</span>
                          )
                        ) : r.soApproved ? (
                          <span className="text-xs font-bold text-emerald-700">Junior · SO confirmed</span>
                        ) : null}
                        {sdkRuns && (
                          <form action={updateRegistration} className="flex gap-1">
                            <input type="hidden" name="id" value={sid} />
                            <input type="hidden" name="driverId" value={r.driverId} />
                            <input type="hidden" name="field" value="heat" />
                            <label className="sr-only" htmlFor={`heat-${r.driverId}`}>
                              Heat for {nameOf(r.driverId, r.name)}
                            </label>
                            <input
                              id={`heat-${r.driverId}`}
                              name="value"
                              defaultValue={r.heat ?? ''}
                              maxLength={30}
                              placeholder="Heat"
                              className="h-8 w-16 rounded border px-2 text-xs"
                            />
                            <button type="submit" className="h-8 rounded px-2 text-xs font-semibold ring-1 ring-slate-300">
                              Set
                            </button>
                          </form>
                        )}
                        {sdkRuns && <Toggle id={sid} driverId={r.driverId} f="checkedIn" on={r.checkedIn} labels={['Checked in', 'Check in']} />}
                        <form action={updateRegistration}>
                          <input type="hidden" name="id" value={sid} />
                          <input type="hidden" name="driverId" value={r.driverId} />
                          <input type="hidden" name="field" value="remove" />
                          <button type="submit" className="text-xs font-semibold text-red-700 hover:underline">
                            Remove
                          </button>
                        </form>
                      </li>
                    );
                  })}
                </ul>
              )}
              {ev.waitingList.length > 0 && (
                <p className="text-sm text-slate-600">
                  <strong>Waiting list:</strong> {ev.waitingList.map((w) => nameOf(w)).join(', ')}. The first person moves up when a place frees.
                </p>
              )}
              <form action={registerDriver} className="flex flex-wrap items-end gap-2">
                <input type="hidden" name="id" value={sid} />
                <label className="text-sm font-semibold">
                  Add a driver
                  <select name="driverId" required className="mt-1 block h-10 min-w-[240px] rounded-md border px-2 text-sm">
                    <option value="">Choose…</option>
                    {drivers
                      .filter((d) => !ev.registrations.some((r) => r.driverId === String(d._id)) && !ev.waitingList.includes(String(d._id)))
                      .map((d) => (
                        <option key={String(d._id)} value={String(d._id)}>
                          #{d.number} {d.name}
                        </option>
                      ))}
                  </select>
                </label>
                <button type="submit" className={btn}>
                  {ev.registrations.length >= ev.capacity ? 'Add to waiting list' : 'Add'}
                </button>
              </form>
              <p className="text-xs text-slate-500">
                Members and staff register themselves in the Member Portal or on Discord. Junior places wait until the Safeguarding Officer has checked with the
                parent / guardian.
              </p>
            </div>
          )}

          {current === 'teams' && TEAM_SIZE[ev.type] && (
            <div className="space-y-3">
              <h3 className={h3}>Teams (drawn on the wheel)</h3>
              <p className="text-sm text-slate-600">
                Draw the {TEAM_SIZE[ev.type] === 2 ? 'pairs' : 'teams of 4'} on the outside wheel website, then enter the result here and paste the wheel result
                link so members can check it. Discord shows the teams.
              </p>
              {ev.registrations.length === 0 ? (
                <p className="text-sm text-slate-500">Nobody registered yet.</p>
              ) : (
                <form action={saveTeamsAction} className="space-y-3">
                  <input type="hidden" name="id" value={sid} />
                  <div className="grid gap-2 sm:grid-cols-2">
                    {ev.registrations.map((r) => {
                      const team = (ev.teams ?? []).findIndex((t) => t.drivers.includes(r.driverId)) + 1;
                      return (
                        <label key={r.driverId} className="flex items-center justify-between gap-2 rounded-md p-2 text-sm ring-1 ring-slate-200">
                          <span>{nameOf(r.driverId, r.name)}</span>
                          <select name={`team:${r.driverId}`} defaultValue={team || ''} className="h-9 rounded-md border px-2 text-sm">
                            <option value="">No team</option>
                            {Array.from({ length: Math.ceil(ev.registrations.length / TEAM_SIZE[ev.type]!) }, (_, i) => (
                              <option key={i} value={i + 1}>
                                Team {i + 1}
                              </option>
                            ))}
                          </select>
                        </label>
                      );
                    })}
                  </div>
                  <label className="block text-sm font-semibold">
                    Wheel result link (proof of the draw)
                    <input
                      name="drawLink"
                      defaultValue={ev.drawLink ?? ''}
                      placeholder="https://…"
                      className="mt-1 block h-10 w-full rounded-md border px-2 text-sm"
                    />
                  </label>
                  <button type="submit" className={btn}>
                    Save teams
                  </button>
                </form>
              )}
            </div>
          )}

          {current === 'teams' && ev.type === 'edkc_team' && (
            <div className="space-y-3">
              <h3 className={h3}>EDKC team (from Team Management)</h3>
              <div className="grid gap-3 sm:grid-cols-2">
                {(['men', 'women'] as const).map((g) => (
                  <div key={g} className="rounded-lg bg-mist p-3 text-sm">
                    <p className="font-bold">{g === 'men' ? 'Men’s team' : 'Women’s team'}</p>
                    <p className="mt-2 text-xs font-bold uppercase text-saltire">Selected</p>
                    <ol className="list-decimal pl-5">
                      {(edkc?.selected[g] ?? []).map((d) => (
                        <li key={d}>
                          {byId.get(d)?.name ?? 'Driver'}
                          {edkc?.captains[g] === d ? ' (captain)' : ''}
                        </li>
                      ))}
                    </ol>
                    <p className="mt-2 text-xs font-bold uppercase text-slate-500">Reserves</p>
                    <ol className="list-decimal pl-5 text-slate-600">
                      {(edkc?.reserves[g] ?? []).map((d) => (
                        <li key={d}>{byId.get(d)?.name ?? 'Driver'}</li>
                      ))}
                    </ol>
                  </div>
                ))}
              </div>
              <Link href="/staff/teams" className="inline-block text-sm font-semibold text-saltire underline">
                Change the team in Team Management
              </Link>
            </div>
          )}

          {current === 'payments' && (
            <div className="space-y-3">
              <h3 className={h3}>Payments to SDK</h3>
              <p className="text-sm text-slate-600">
                {formatGBP(ev.feePence ?? 0)} each by bank transfer. Mark <strong>Paid</strong> when the money reaches SDK’s bank.
              </p>
              <ul className="divide-y divide-slate-200">
                {ev.registrations
                  .filter((r) => r.state !== 'pending_so')
                  .map((r) => (
                    <li key={r.driverId} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                      <span>
                        <span className="font-semibold text-ink">{nameOf(r.driverId, r.name)}</span>
                        {!r.paid && r.claimedAt && <span className="ml-2 text-xs font-bold text-amber-700">says paid</span>}
                      </span>
                      <Toggle id={sid} driverId={r.driverId} f="paid" on={r.paid} labels={['Paid', 'Unpaid']} />
                    </li>
                  ))}
              </ul>
            </div>
          )}

          {current === 'discord' && (
            <div className="space-y-3 text-sm">
              <h3 className={h3}>Discord</h3>
              {(() => {
                const d = (ev.discord ?? {}) as {
                  messageId?: string | null;
                  announceMessageId?: string | null;
                  scheduledEventId?: string | null;
                  reminders?: number[];
                  hostLogo?: string | null;
                };
                const rows: [string, string][] = [
                  [
                    'Sign-up post in #event-calendar',
                    d.messageId ? 'Posted' : ev.status === 'upcoming' ? 'Waiting for SDK Guardian' : 'Not posted (not published)',
                  ],
                  ['Announcement in #announcement', d.announceMessageId ? 'Posted' : 'Not yet'],
                  ['Discord Event', d.scheduledEventId ? 'Created' : 'Not yet'],
                  ['Reminders sent', d.reminders?.length ? d.reminders.map((h) => `${h} h`).join(', ') : 'None yet'],
                  ...(ev.external ? [['Host club logo', d.hostLogo ? 'On the post' : 'None'] as [string, string]] : []),
                ];
                return (
                  <dl className="grid grid-cols-[230px_1fr] gap-x-3 gap-y-2">
                    {rows.map(([k, v]) => (
                      <div key={k} className="contents">
                        <dt className="text-slate-500">{k}</dt>
                        <dd className="font-semibold">{v}</dd>
                      </div>
                    ))}
                  </dl>
                );
              })()}
              {ev.status === 'upcoming' && can('events.update') && (
                <form action={refreshDiscordAction}>
                  <input type="hidden" name="id" value={sid} />
                  <button type="submit" className={btnLine}>
                    Refresh Discord post
                  </button>
                </form>
              )}
              <p className="text-xs text-slate-500">Discord updates by itself after every change. Use Refresh only if the post looks out of date.</p>
            </div>
          )}

          {current === 'settings' && (
            <div className="space-y-6">
              {!['cancelled', 'finished'].includes(ev.status) && (
                <section>
                  <h3 className={h3}>Edit event</h3>
                  <form action={editEventAction} className="mt-3 grid gap-3 sm:grid-cols-2">
                    <input type="hidden" name="id" value={sid} />
                    <EventFields
                      staff
                      type={ev.type}
                      seasons={seasons}
                      v={
                        draft?.id === sid
                          ? draft
                          : {
                              name: ev.name,
                              championshipId: ev.champ?.championshipId ?? '',
                              round: ev.champ?.round ?? '',
                              circuit: ev.circuit,
                              startsAt: toUkLocal(new Date(ev.startsAt)),
                              capacity: ev.capacity,
                              fee: ev.feePence ? (ev.feePence / 100).toFixed(2) : '',
                              payMethod: ev.payMethod ?? 'sdk_bank',
                              payInfo: ev.payInfo ?? '',
                              accessNotes: ev.accessNotes ?? '',
                              details: ev.details ?? '',
                              hostClub: ev.external?.hostClub ?? '',
                              country: ev.external?.country ?? '',
                              endsAt: ev.external?.endsAt ? toUkLocal(new Date(ev.external.endsAt)) : '',
                              entryDeadline: ev.external?.entryDeadline ? toUkLocal(new Date(ev.external.entryDeadline)).slice(0, 10) : '',
                              feeText: ev.external?.feeText ?? '',
                              docLinks: ev.external?.docLinks ?? '',
                            }
                      }
                    />
                    <p className="text-xs text-slate-500 sm:col-span-2">
                      Discord updates by itself. Places cannot go below the number booked. Once someone has paid, the fee and payment method are locked.
                    </p>
                    <button type="submit" className={`${btn} sm:w-fit`}>
                      Save changes
                    </button>
                  </form>
                </section>
              )}
              {['upcoming', 'postponed', 'draft'].includes(ev.status) && (
                <details className="rounded-lg p-4 ring-1 ring-red-300">
                  <summary className="cursor-pointer text-sm font-semibold text-red-700">Cancel event…</summary>
                  <form action={cancelEventAction} className="mt-3 space-y-3">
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
                              {x.name} · {new Date(x.startsAt).toLocaleDateString('en-GB', { ...tz, day: 'numeric', month: 'short' })}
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
              {can('events.publish') && (
                <details className="rounded-lg p-4 ring-1 ring-red-300">
                  <summary className="cursor-pointer text-sm font-semibold text-red-700">Delete event…</summary>
                  <form action={deleteEventAction} className="mt-3 space-y-3">
                    <input type="hidden" name="id" value={sid} />
                    <p className="text-sm">
                      Removes the event from the website and its posts from Discord. <strong>This cannot be undone.</strong> Only for test events or mistakes.
                      If anyone has paid, use “Cancel event” instead.
                    </p>
                    <label className="block text-sm font-semibold">
                      Type DELETE to confirm
                      <input name="confirm" required pattern="DELETE" autoComplete="off" className="mt-1 block w-40 rounded-md border px-3 py-2 text-sm" />
                    </label>
                    <button type="submit" className="h-10 rounded-md bg-red-700 px-4 text-sm font-semibold text-white">
                      Delete event
                    </button>
                  </form>
                </details>
              )}
            </div>
          )}
        </div>
      </aside>
    </>
  );
}

/** One clear button for the next step, instead of a status list. */
function StatusButtons({ ev, canPublish }: { ev: KartEventDoc; canPublish: boolean }) {
  const sid = String(ev._id);
  const steps = (
    [
      ['awaiting_approval', 'upcoming', 'Approve and publish', true, canPublish],
      ['draft', 'upcoming', 'Publish', true, canPublish],
      ['postponed', 'upcoming', 'Back on: publish again', true, canPublish],
      ['upcoming', 'draft', 'Unpublish', false, true],
      ['upcoming', 'finished', 'Mark finished', false, new Date(ev.startsAt).getTime() < Date.now()],
    ] as const
  ).filter(([from, , , , ok]) => from === ev.status && ok);
  return (
    <>
      {steps.map(([, to, label, primary]) => (
        <form key={label} action={setEventStatus}>
          <input type="hidden" name="id" value={sid} />
          <input type="hidden" name="status" value={to} />
          <button type="submit" className={primary ? btn : btnLine}>
            {label}
          </button>
        </form>
      ))}
      {['awaiting_approval', 'draft'].includes(ev.status) && !canPublish && (
        <span className="text-xs text-slate-500">Publishing needs the events.publish permission.</span>
      )}
    </>
  );
}
