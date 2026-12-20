import 'server-only';
import mongoose, { Schema, type Model } from 'mongoose';
import { after } from 'next/server';
import { audit } from './audit';
import { can, type CurrentUser } from './auth/session';
import { connectDb } from './db';
import { Driver, KartEvent, type DriverCategory, type KartEventDoc, type Registration } from './karting';
import { lastMembership } from './membership/service';
import { Account } from './models';
import { accountsWithPermission, pushTo } from './push';

/**
 * Member side of Events (practice and social bookings), junior approval, cancelling with moved places,
 * and the "still unpaid 2 days before" staff alert.
 *  - Practice + social: active members and staff book themselves. Races: entered by the Fixture & Event Officer / staff.
 *  - Waiting list: practice sessions only.
 *  - Juniors: parent / guardian signs on screen, then the Safeguarding Officer approves.
 *  - Members pay SDK (bank transfer, "I have paid"; staff mark Paid). The Treasurer pays the circuit.
 *  - Fees are non-refundable and non-transferable to another person. If SDK cancels, places move to another event.
 */
export const EVENT_TERMS =
  'Event fees are non-refundable and non-transferable to another person. If SDK cancels the event, your place moves to another SDK event.';

const key = (accountId: string) => `acc:${accountId}`;
const who = (u: CurrentUser) => u.displayName || u.username;
const places = (e: Pick<KartEventDoc, 'registrations'>) => e.registrations.length; // pending_so holds a place too

/* ── Guardian signatures (kept out of the event document) ── */
interface EventSignatureDoc {
  eventId: string;
  regKey: string;
  data: Buffer;
  createdAt: Date;
}
const sigSchema = new Schema<EventSignatureDoc>(
  { eventId: { type: String, required: true, index: true }, regKey: { type: String, required: true }, data: { type: Buffer, required: true, select: false } },
  { timestamps: true, collection: 'event_signatures' },
);
export const EventSignature: Model<EventSignatureDoc> =
  (mongoose.models.EventSignature as Model<EventSignatureDoc> | undefined) ?? mongoose.model<EventSignatureDoc>('EventSignature', sigSchema);

/** Short code used in bank references: type letter + day + month, e.g. "P0702". */
export function payCodeFor(e: Pick<KartEventDoc, 'type' | 'startsAt'>): string {
  const d = new Date(e.startsAt);
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${{ race: 'R', practice: 'P', social: 'S', other: 'E' }[e.type]}${dd}${mm}`;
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
      reference: eventReference(name, e),
      mine: mine ? { state: mine.state ?? 'booked', paid: mine.paid, claimedAt: mine.claimedAt ?? null, movedFrom: mine.movedFrom ?? null } : null,
      waiting: e.waitingList.includes(k),
    };
  });
}

/** Member books a practice or social event. Juniors need a parent / guardian signature and SO approval. */
export async function bookEvent(u: CurrentUser, eventId: string, input: { terms: boolean; guardianName?: string; signaturePng?: Buffer | null }) {
  if (!canBookEvents(u)) throw new Error('Only active SDK members and staff can book events.');
  if (!input.terms) throw new Error('Please tick that you understand the event terms.');
  const ev = await loadEvent(eventId);
  if (ev.status !== 'upcoming' || ev.startsAt.getTime() < Date.now()) throw new Error('This event is not open for booking.');
  if (ev.type === 'race') throw new Error('Race entries are made by the Fixture & Event Officer.');
  const k = key(u.accountId);
  if (ev.registrations.some((r) => r.driverId === k || r.accountId === u.accountId)) throw new Error('You are already booked on this event.');
  if (places(ev) >= ev.capacity) throw new Error('This event is full.');
  const { name, category } = await memberInfo(u);
  const reg: Registration = { driverId: k, heat: null, paid: false, checkedIn: false, at: new Date(), accountId: u.accountId, name, category, state: 'booked' };
  if (category === 'junior') {
    const gName = (input.guardianName ?? '').trim().replace(/\s+/g, ' ');
    if (gName.length < 3) throw new Error('Your parent or guardian must type their full name.');
    if (!input.signaturePng || input.signaturePng.length < 500) throw new Error('Your parent or guardian must sign.');
    const sig = await EventSignature.create({ eventId, regKey: k, data: input.signaturePng });
    reg.guardian = { name: gName.slice(0, 80), signedAt: new Date(), signatureId: String(sig._id) };
    reg.state = 'pending_so';
  }
  ev.waitingList = ev.waitingList.filter((w) => w !== k);
  ev.registrations.push(reg);
  ev.markModified('registrations');
  await ev.save();
  await audit({
    actorAccountId: u.accountId,
    actorDiscordId: u.discordId,
    action: 'event.booked',
    targetId: eventId,
    after: { event: ev.name, junior: category === 'junior' },
  });
  if (category === 'junior')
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
}

/** Member: "I have paid" (bank transfer). Staff then mark it Paid. */
export async function claimEventPaid(u: CurrentUser, eventId: string) {
  const ev = await loadEvent(eventId);
  const r = ev.registrations.find((x) => x.driverId === key(u.accountId) || x.accountId === u.accountId);
  if (!r || r.state === 'pending_so') throw new Error('No confirmed booking to pay for.');
  if (r.paid || r.claimedAt) return;
  r.claimedAt = new Date();
  ev.markModified('registrations');
  await ev.save();
  await audit({ actorAccountId: u.accountId, actorDiscordId: u.discordId, action: 'event.payment_claimed', targetId: eventId, after: ev.name });
}

/** Safeguarding Officer approves a junior booking. */
export async function approveJuniorBooking(u: CurrentUser, eventId: string, regKey: string) {
  if (!can(u, 'safeguarding.manage')) throw new Error('Only the Safeguarding Officer can approve junior bookings.');
  const ev = await loadEvent(eventId);
  const r = ev.registrations.find((x) => x.driverId === regKey);
  if (!r || r.state !== 'pending_so') return;
  r.state = 'booked';
  r.soApproved = { by: who(u), at: new Date() };
  ev.markModified('registrations');
  await ev.save();
  await audit({ actorAccountId: u.accountId, actorDiscordId: u.discordId, action: 'event.junior_approved', targetId: eventId, after: ev.name });
  if (r.accountId) {
    const accountId = r.accountId;
    after(() =>
      pushTo([accountId], 'events', {
        title: 'SDK event',
        body: 'Your event booking has been approved. You can now pay.',
        url: '/portal/events',
        tag: 'sdk-event',
      }),
    );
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
        state: 'booked',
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
  const body = target
    ? `${ev.name} was cancelled by SDK. Your place has moved to ${target.name}.`
    : `${ev.name} is postponed by SDK. Your place is kept; the new date will follow.`;
  after(() => pushTo(members, 'events', { title: 'SDK event changed', body, url: '/portal/events', tag: 'sdk-event' }));
  return { moved: members.length, to: target?.name ?? null };
}

/** Daily: events within 2 days with unpaid places → tell the Fixture & Event Officer and the Treasurer (once). */
export async function unpaidEventAlerts(now = new Date()) {
  await connectDb();
  const soon = await KartEvent.find({ status: 'upcoming', unpaidAlertAt: null, startsAt: { $gt: now, $lte: new Date(now.getTime() + 2 * 86400000) } });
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
