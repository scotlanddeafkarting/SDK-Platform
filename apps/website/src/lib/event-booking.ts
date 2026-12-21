import 'server-only';
import mongoose from 'mongoose';
import { after } from 'next/server';
import { audit } from './audit';
import { can, type CurrentUser } from './auth/session';
import { connectDb } from './db';
import { Driver, KartEvent, type DriverCategory, type KartEventDoc, type Registration } from './karting';
import { lastMembership } from './membership/service';
import { queueEventSync } from './event-sync';
import { Account } from './models';
import { accountsWithPermission, pushTo } from './push';

/**
 * Member side of Events (bookings), cancelling with moved places, and the "still unpaid 2 days before" staff alert.
 *  - Active members and staff book every event type themselves; staff can also enter drivers.
 *  - Waiting list: practice sessions only.
 *  - Juniors can book; the place waits for the Safeguarding Officer, who checks with the parent / guardian.
 *  - Every change is sent to SDK Guardian (event.sync), which updates Discord.
 *  - SDK bank events: members pay SDK ("I have paid"; staff mark Paid), the Treasurer pays the circuit.
 *    Pay-yourself and other country events: members pay the circuit / host directly; SDK takes no money.
 *  - Fees are non-refundable and non-transferable to another person. If SDK cancels, places move to another event.
 */
export const EVENT_TERMS =
  'Event fees are non-refundable and non-transferable to another person. If SDK cancels the event, your place moves to another SDK event.';

const key = (accountId: string) => `acc:${accountId}`;
const who = (u: CurrentUser) => u.displayName || u.username;
const places = (e: Pick<KartEventDoc, 'registrations'>) => e.registrations.length;

const TYPE_CODE: Record<KartEventDoc['type'], string> = {
  practice: 'P',
  league: 'L',
  duo: 'D',
  quad: 'Q',
  sdk_open: 'O',
  external: 'X',
  edkc_individual: 'I',
  edkc_team: 'T',
  race: 'R',
  social: 'S',
  other: 'E',
};

/** Short code used in bank references: type letter + day + month, e.g. "P0702". */
export function payCodeFor(e: Pick<KartEventDoc, 'type' | 'startsAt'>): string {
  const d = new Date(e.startsAt);
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${TYPE_CODE[e.type]}${dd}${mm}`;
}

/** Bank reference for this person and event, max 18 characters, e.g. "A FITZP P0702". */
export function eventReference(name: string, e: Pick<KartEventDoc, 'type' | 'startsAt' | 'payCode'>): string {
  const parts = name
    .trim()
    .toUpperCase()
    .replace(/[^A-Z' -]/g, '')
    .split(/\s+/)
    .filter(Boolean);
  const code = e.payCode || payCodeFor(e);
  const person = parts.length > 1 ? `${parts[0]!.charAt(0)} ${parts[parts.length - 1]}` : (parts[0] ?? 'SDK');
  return `${person.slice(0, 17 - code.length).trim()} ${code}`;
}

/** Name and category for bookings: from the membership record (legal name), else the Discord name. */
async function memberInfo(u: CurrentUser): Promise<{ name: string; category: DriverCategory }> {
  const [last, acc] = await Promise.all([lastMembership(u.accountId), Account.findOne({ sdkAccountId: u.accountId }, { membershipCategory: 1 }).lean()]);
  const name = [last?.details?.first, last?.details?.surname].filter(Boolean).join(' ') || who(u);
  return { name, category: acc?.membershipCategory === 'junior' ? 'junior' : 'adult' };
}

export const canBookEvents = (u: CurrentUser) => u.membershipStatus === 'active' || u.isStaff;

async function loadEvent(id: string) {
  if (!mongoose.isValidObjectId(id)) throw new Error('Event not found');
  await connectDb();
  const ev = await KartEvent.findById(id);
  if (!ev) throw new Error('Event not found');
  return ev;
}

/** Upcoming published events for the Member Portal, with this person's place on each. */
export async function memberEvents(u: CurrentUser) {
  await connectDb();
  const k = key(u.accountId);
  const events = await KartEvent.find({ status: { $in: ['upcoming', 'postponed'] }, startsAt: { $gte: new Date(Date.now() - 6 * 3600000) } })
    .sort({ startsAt: 1 })
    .limit(50)
    .lean();
  const { name } = await memberInfo(u);
  return events.map((e) => {
    const mine = e.registrations.find((r) => r.driverId === k || r.accountId === u.accountId) ?? null;
    return {
      id: String(e._id),
      name: e.name,
      type: e.type,
      status: e.status,
      circuit: e.circuit,
      startsAt: e.startsAt,
      capacity: e.capacity,
      taken: places(e),
      feePence: e.feePence ?? 0,
      details: e.details ?? '',
      accessNotes: e.accessNotes ?? '',
      payMethod: e.payMethod ?? 'sdk_bank',
      payInfo: e.payInfo ?? '',
      createdBy: e.createdBy?.name ?? null,
      external: e.external ?? null,
      createdByMe: !!e.createdBy && !e.createdBy.staff && e.createdBy.accountId === u.accountId,
      reference: eventReference(name, e),
      mine: mine ? { state: mine.state ?? 'booked', paid: mine.paid, claimedAt: mine.claimedAt ?? null, movedFrom: mine.movedFrom ?? null } : null,
      waiting: e.waitingList.includes(k),
    };
  });
}

/** Member books an event (races included). A junior's place waits for the Safeguarding Officer. */
export async function bookEvent(u: CurrentUser, eventId: string, input: { terms: boolean }) {
  if (!canBookEvents(u)) throw new Error('Only active SDK members and staff can book events.');
  if (!input.terms) throw new Error('Please tick that you understand the event terms.');
  const ev = await loadEvent(eventId);
  if (ev.status !== 'upcoming' || ev.startsAt.getTime() < Date.now()) throw new Error('This event is not open for booking.');
  const k = key(u.accountId);
  if (ev.registrations.some((r) => r.driverId === k || r.accountId === u.accountId)) throw new Error('You are already booked on this event.');
  if (places(ev) >= ev.capacity) throw new Error('This event is full.');
  const { name, category } = await memberInfo(u);
  ev.waitingList = ev.waitingList.filter((w) => w !== k);
  const junior = category === 'junior';
  ev.registrations.push({
    driverId: k,
    heat: null,
    paid: false,
    checkedIn: false,
    at: new Date(),
    accountId: u.accountId,
    discordId: u.discordId,
    name,
    category,
    state: junior ? 'pending_so' : 'booked',
  });
  ev.markModified('registrations');
  await ev.save();
  await audit({ actorAccountId: u.accountId, actorDiscordId: u.discordId, action: 'event.booked', targetId: eventId, after: { event: ev.name, junior } });
  await queueEventSync(eventId);
  if (junior)
    after(async () =>
      pushTo(await accountsWithPermission(['safeguarding.manage']), 'staff', {
        title: 'SDK staff',
        body: 'A junior event booking is waiting for your approval.',
        url: `/staff/events?id=${eventId}`,
        tag: 'sdk-junior-booking',
      }),
    );
}

/** Practice sessions only: join the waiting list when full. */
export async function joinWaitingList(u: CurrentUser, eventId: string) {
  if (!canBookEvents(u)) throw new Error('Only active SDK members and staff can book events.');
  const ev = await loadEvent(eventId);
  if (ev.type !== 'practice') throw new Error('Waiting lists are for practice sessions only.');
  const k = key(u.accountId);
  if (ev.registrations.some((r) => r.driverId === k) || ev.waitingList.includes(k)) return;
  ev.waitingList.push(k);
  await ev.save();
  await audit({ actorAccountId: u.accountId, actorDiscordId: u.discordId, action: 'event.waitlisted', targetId: eventId, after: ev.name });
  await queueEventSync(eventId);
}

/** Member gives up their place (not once paid or "I have paid": fees are non-refundable). Practice: waiting list moves up. */
export async function cancelMyPlace(u: CurrentUser, eventId: string) {
  const ev = await loadEvent(eventId);
  const k = key(u.accountId);
  if (ev.waitingList.includes(k)) {
    ev.waitingList = ev.waitingList.filter((w) => w !== k);
  } else {
    const r = ev.registrations.find((x) => x.driverId === k || x.accountId === u.accountId);
    if (!r) return;
    if (r.paid || r.claimedAt) throw new Error('You have already paid. Fees are non-refundable: please contact the Fixture & Event Officer.');
    ev.registrations = ev.registrations.filter((x) => x !== r);
    const next = ev.type === 'practice' && ev.registrations.length < ev.capacity ? ev.waitingList.shift() : undefined;
    if (next)
      ev.registrations.push({
        driverId: next,
        heat: null,
        paid: false,
        checkedIn: false,
        at: new Date(),
        accountId: next.startsWith('acc:') ? next.slice(4) : null,
        state: 'booked',
      });
  }
  ev.markModified('registrations');
  ev.markModified('waitingList');
  await ev.save();
  await audit({ actorAccountId: u.accountId, actorDiscordId: u.discordId, action: 'event.place_cancelled', targetId: eventId, after: ev.name });
  await queueEventSync(eventId);
}

/** Member: "I have paid" (bank transfer). Staff then mark it Paid. */
export async function claimEventPaid(u: CurrentUser, eventId: string) {
  const ev = await loadEvent(eventId);
  const r = ev.registrations.find((x) => x.driverId === key(u.accountId) || x.accountId === u.accountId);
  if (!r || r.state === 'pending_so') throw new Error('No confirmed booking to pay for.');
  if (ev.payMethod === 'circuit') throw new Error('For this event you pay the circuit directly, not SDK.');
  if (r.paid || r.claimedAt) return;
  r.claimedAt = new Date();
  ev.markModified('registrations');
  await ev.save();
  await audit({ actorAccountId: u.accountId, actorDiscordId: u.discordId, action: 'event.payment_claimed', targetId: eventId, after: ev.name });
  await queueEventSync(eventId);
}

/** Safeguarding Officer: after checking with the parent / guardian, approve or decline a junior's place. */
export async function decideJuniorBooking(u: CurrentUser, eventId: string, regKey: string, approve: boolean, reason = '') {
  if (!can(u, 'safeguarding.manage')) throw new Error('Only the Safeguarding Officer can approve junior bookings.');
  const ev = await loadEvent(eventId);
  const r = ev.registrations.find((x) => x.driverId === regKey);
  if (!r || r.state !== 'pending_so') return;
  if (approve) {
    r.state = 'booked';
    r.soApproved = { by: who(u), at: new Date() };
  } else {
    ev.registrations = ev.registrations.filter((x) => x.driverId !== regKey);
    // Practice: the waiting list moves up into the freed place.
    const next = ev.type === 'practice' && ev.registrations.length < ev.capacity ? ev.waitingList.shift() : undefined;
    if (next)
      ev.registrations.push({
        driverId: next,
        heat: null,
        paid: false,
        checkedIn: false,
        at: new Date(),
        accountId: next.startsWith('acc:') ? next.slice(4) : null,
        state: 'booked',
      });
  }
  ev.markModified('registrations');
  await ev.save();
  await audit({
    actorAccountId: u.accountId,
    actorDiscordId: u.discordId,
    action: approve ? 'event.junior_approved' : 'event.junior_declined',
    targetId: eventId,
    after: ev.name,
    reason: reason || null,
  });
  await queueEventSync(eventId);
  if (r.accountId) {
    const to = r.accountId;
    const body = approve
      ? `Your place on ${ev.name} is confirmed. You can now pay.`
      : `Your place on ${ev.name} was not confirmed. The Safeguarding Officer will explain.`;
    after(() => pushTo([to], 'events', { title: 'SDK event', body, url: '/portal/events', tag: 'sdk-event' }));
  }
}

/** Account ids of everyone with a place (member bookings and staff-entered drivers linked to an account). */
async function accountsOf(regs: Registration[], waiting: string[]): Promise<string[]> {
  const ids = new Set<string>();
  for (const r of regs) if (r.accountId) ids.add(r.accountId);
  for (const w of waiting) if (w.startsWith('acc:')) ids.add(w.slice(4));
  const driverIds = [...regs.map((r) => r.driverId), ...waiting].filter((d) => mongoose.isValidObjectId(d));
  if (driverIds.length) {
    for (const d of await Driver.find({ _id: { $in: driverIds } }, { accountId: 1 }).lean()) if (d.accountId) ids.add(d.accountId);
  }
  return [...ids];
}

/**
 * SDK cancels an event. Places (paid or not) move to another event, or stay on this event
 * with the date "to be confirmed" (status Postponed). Waiting list moves only while the new event has room.
 * Fees are not refunded: the move keeps the payment.
 */
export async function cancelEvent(u: CurrentUser, eventId: string, targetId: string | 'tbc', reason: string) {
  if (!can(u, 'events.update')) throw new Error('You cannot cancel events.');
  const why = reason.trim().slice(0, 300);
  if (why.length < 3) throw new Error('Give a short reason for members.');
  const ev = await loadEvent(eventId);
  if (!['upcoming', 'postponed', 'draft'].includes(ev.status)) throw new Error('This event cannot be cancelled now.');
  // Never published: its cancellation must not appear on the public website.
  if (ev.status === 'draft') ev.showOnWebsite = false;
  const members = await accountsOf(ev.registrations, ev.waitingList);
  let target: InstanceType<typeof KartEvent> | null = null;
  if (targetId !== 'tbc') {
    target = await loadEvent(targetId);
    if (String(target._id) === eventId || !['upcoming', 'draft', 'postponed'].includes(target.status))
      throw new Error('Choose an upcoming event to move places to.');
    const have = new Set(target.registrations.map((r) => r.driverId));
    for (const r of ev.registrations) if (!have.has(r.driverId)) target.registrations.push({ ...r, heat: null, checkedIn: false, movedFrom: ev.name });
    for (const w of ev.waitingList) if (!have.has(w) && !target.waitingList.includes(w)) target.waitingList.push(w);
    // Waiting list fills free places first.
    while (target.registrations.length < target.capacity && target.waitingList.length) {
      const next = target.waitingList.shift()!;
      target.registrations.push({
        driverId: next,
        heat: null,
        paid: false,
        checkedIn: false,
        at: new Date(),
        accountId: next.startsWith('acc:') ? next.slice(4) : null,
        movedFrom: ev.name,
      });
    }
    target.markModified('registrations');
    await target.save();
    ev.registrations = [];
    ev.waitingList = [];
    ev.status = 'cancelled';
  } else {
    ev.status = 'postponed';
  }
  ev.cancelled = { reason: why, movedTo: target ? String(target._id) : null, at: new Date(), by: who(u) };
  ev.markModified('registrations');
  await ev.save();
  await audit({
    actorAccountId: u.accountId,
    actorDiscordId: u.discordId,
    action: 'event.cancelled',
    targetId: eventId,
    reason: why,
    after: { event: ev.name, movedTo: target?.name ?? 'to be confirmed', people: members.length },
  });
  await queueEventSync(eventId);
  if (target) await queueEventSync(String(target._id));
  const body = target
    ? `${ev.name} was cancelled by SDK. Your place has moved to ${target.name}.`
    : `${ev.name} is postponed by SDK. Your place is kept; the new date will follow.`;
  after(() => pushTo(members, 'events', { title: 'SDK event changed', body, url: '/portal/events', tag: 'sdk-event' }));
  return { moved: members.length, to: target?.name ?? null };
}

/** Daily: events within 2 days with unpaid places → tell the Fixture & Event Officer and the Treasurer (once). */
export async function unpaidEventAlerts(now = new Date()) {
  await connectDb();
  const soon = await KartEvent.find({
    status: 'upcoming',
    payMethod: { $ne: 'circuit' },
    unpaidAlertAt: null,
    startsAt: { $gt: now, $lte: new Date(now.getTime() + 2 * 86400000) },
  });
  let alerted = 0;
  for (const ev of soon) {
    const unpaid = ev.registrations.filter((r) => !r.paid && (ev.feePence ?? 0) > 0).length;
    ev.unpaidAlertAt = now;
    await ev.save();
    if (!unpaid) continue;
    alerted++;
    await pushTo(await accountsWithPermission(['events.update', 'finance.manage']), 'staff', {
      title: 'SDK staff',
      body: `${ev.name} is in 2 days: ${unpaid} booking${unpaid === 1 ? '' : 's'} not paid yet.`,
      url: `/staff/events?id=${String(ev._id)}`,
      tag: `sdk-unpaid-${String(ev._id)}`,
    });
  }
  return { alerted };
}
