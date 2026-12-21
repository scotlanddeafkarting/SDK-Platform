import 'server-only';
import { z } from 'zod';
import { audit } from './audit';
import { can, type CurrentUser } from './auth/session';
import { connectDb } from './db';
import { queueEventSync } from './event-sync';
import { payCodeFor } from './event-booking';
import { parsePence } from './finance/money';
import { EVENT_TYPES, KartEvent, PAY_METHODS, type EventType, type ExternalInfo } from './karting';
import { Account } from './models';
import { accountsWithPermission, pushTo } from './push';

/**
 * Creating events: one set of rules for the staff page, the Member Portal and Discord (/event create).
 *  - Staff (anyone above SDK Member) → Draft; they publish it when ready. They may choose SDK bank transfer.
 *  - Active adult members (18+) → practice sessions only, published straight away.
 *    Members can only choose "Pay the circuit yourself": SDK takes no money for their events.
 */
/** "2026-12-25T19:30" typed in the form is UK time; the server runs in UTC, so convert it. */
export function fromUkLocal(v: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(v);
  if (!m) return new Date(NaN);
  const [y, mo, d, h, mi] = m.slice(1).map(Number) as [number, number, number, number, number];
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  const londonHour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: '2-digit', hourCycle: 'h23' }).format(guess));
  const offset = (londonHour - new Date(guess).getUTCHours() + 24) % 24; // 0 in winter, 1 in summer
  return new Date(guess - offset * 3600000);
}

/** Date → "2026-12-25T19:30" in UK time, for a datetime-local box. */
export function toUkLocal(d: Date): string {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/London',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(d)
      .map((x) => [x.type, x.value]),
  );
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

export const eventInput = z.object({
  name: z.string().trim().min(2).max(120),
  type: z.enum(EVENT_TYPES),
  circuit: z.string().trim().min(2).max(120),
  startsAt: z
    .string()
    .min(10)
    .transform(fromUkLocal)
    .refine((v) => !Number.isNaN(v.getTime()), 'Invalid date'),
  // Empty = no limit (external events only).
  capacity: z.preprocess((v) => (v === '' || v == null ? undefined : v), z.coerce.number().int().min(1).max(500).optional()),
  fee: z.string().trim().optional(),
  payMethod: z.enum(PAY_METHODS).default('circuit'),
  payInfo: z
    .string()
    .trim()
    .max(500)
    .optional()
    .transform((v) => v || null),
  details: z
    .string()
    .trim()
    .max(4000)
    .optional()
    .transform((v) => v || null),
  accessNotes: z
    .string()
    .trim()
    .max(500)
    .optional()
    .transform((v) => v || null),
  // External events only
  hostClub: z.string().trim().max(120).optional(),
  country: z.string().trim().max(60).optional(),
  endsAt: z.string().optional(),
  entryDeadline: z.string().optional(),
  feeText: z.string().trim().max(40).optional(),
  docLinks: z.string().trim().max(500).optional(),
});
type EventInput = z.infer<typeof eventInput>;

/**
 * External event (another club hosts): staff only. Members enter and pay the host club directly,
 * so SDK takes no money (payMethod "circuit", no SDK fee). Register only shows who is going.
 */
function shapeFor(d: EventInput, type: EventType, staff: boolean, feePence: number | null) {
  if (type !== 'external') {
    if (!d.capacity) throw new Error('Enter the number of places.');
    return { capacity: d.capacity, feePence, external: null, payMethod: staff ? d.payMethod : ('circuit' as const) };
  }
  if (!staff) throw new Error('Only SDK staff can create external events.');
  if (!d.hostClub || !d.country) throw new Error('Add the host club and the country.');
  // A link to the host's entry page, or how to enter, e.g. "Contact NIDKC for payment details".
  if (!d.payInfo) throw new Error('Add how to enter: the host club\'s entry page (link) or e.g. "Contact NIDKC for payment details".');
  if (d.docLinks && !/^https:\/\//i.test(d.docLinks)) throw new Error('Document link must start with https://');
  const date = (v?: string) => (v ? fromUkLocal(v.length === 10 ? `${v}T23:59` : v) : null);
  const external: ExternalInfo = {
    hostClub: d.hostClub,
    country: d.country,
    endsAt: date(d.endsAt),
    entryDeadline: date(d.entryDeadline),
    feeText: d.feeText || null,
    docLinks: d.docLinks || null,
  };
  if ([external.endsAt, external.entryDeadline].some((x) => x && Number.isNaN(x.getTime()))) throw new Error('Check the end date and entry deadline.');
  return { capacity: d.capacity ?? 500, feePence: null, external, payMethod: 'circuit' as const };
}

export const canCreateAsStaff = (u: CurrentUser) => can(u, 'events.create');

export async function canCreateAsMember(u: CurrentUser): Promise<boolean> {
  if (u.membershipStatus !== 'active') return false;
  await connectDb();
  const acc = await Account.findOne({ sdkAccountId: u.accountId }, { membershipCategory: 1 }).lean();
  return acc?.membershipCategory !== 'junior';
}

export async function createEventRecord(u: CurrentUser, raw: Record<string, unknown>): Promise<string> {
  const staff = canCreateAsStaff(u);
  if (!staff && !(await canCreateAsMember(u))) throw new Error('Only active adult SDK members (18+) and staff can create events.');
  const d = eventInput.parse(raw);
  if (d.startsAt.getTime() < Date.now()) throw new Error('Choose a date in the future.');
  const feePence = d.fee ? parsePence(d.fee) : null;
  if (d.fee && feePence === null) throw new Error('Enter the fee as a number, e.g. 25 or 25.00');
  // SDK bank transfer only for staff events (the Treasurer then pays the circuit).
  const type = staff ? d.type : 'practice';
  const shaped = shapeFor(d, type, staff, feePence);
  const payMethod = shaped.payMethod;
  if (type !== 'external' && payMethod === 'circuit' && (feePence ?? 0) > 0 && !d.payInfo)
    throw new Error('Add how people pay the circuit (booking link or "pay on the day").');
  await connectDb();
  const ev = await KartEvent.create({
    name: d.name,
    type,
    circuit: d.circuit,
    startsAt: d.startsAt,
    payInfo: d.payInfo,
    details: d.details,
    accessNotes: d.accessNotes,
    ...shaped,
    payCode: payCodeFor({ type, startsAt: d.startsAt }),
    status: staff ? 'draft' : 'upcoming',
    createdBy: { accountId: u.accountId, name: u.displayName || u.username, staff },
  });
  const id = String(ev._id);
  await audit({
    actorAccountId: u.accountId,
    actorDiscordId: u.discordId,
    action: 'event.created',
    targetId: id,
    after: { name: d.name, startsAt: d.startsAt, payMethod, byMember: !staff },
  });
  if (!staff) {
    // Published straight away: Guardian posts the sign-up in #event-calendar. Staff are told.
    await queueEventSync(id);
    await pushTo(await accountsWithPermission(['events.update']), 'staff', {
      title: 'SDK staff',
      body: `New practice session by a member: ${d.name}`,
      url: `/staff/events?id=${id}`,
      tag: 'sdk-member-event',
    }).catch(() => undefined);
  }
  return id;
}

/**
 * Edit an event. Staff (events.update): every field. The member who created a practice session:
 * their own event only, always practice + pay the circuit.
 * Places cannot go below the number already booked. Cancelled / finished events are not edited.
 */
export async function updateEventRecord(u: CurrentUser, id: string, raw: Record<string, unknown>): Promise<void> {
  await connectDb();
  const ev = await KartEvent.findById(id);
  if (!ev) throw new Error('Event not found');
  const staff = can(u, 'events.update');
  const owner = ev.createdBy?.accountId === u.accountId && !ev.createdBy.staff;
  if (!staff && !owner) throw new Error('You cannot edit this event.');
  if (['cancelled', 'finished'].includes(ev.status)) throw new Error('Cancelled or finished events cannot be edited.');
  const d = eventInput.parse(raw);
  const type = staff ? d.type : 'practice';
  const feeIn = d.fee ? parsePence(d.fee) : null;
  const shaped = shapeFor(d, type, staff && ev.createdBy?.staff !== false, feeIn);
  if (shaped.capacity < ev.registrations.length) throw new Error(`${ev.registrations.length} people are booked: places cannot be fewer than that.`);
  if (d.fee && type !== 'external' && feeIn === null) throw new Error('Enter the fee as a number, e.g. 25 or 25.00');
  const feePence = shaped.feePence;
  const payMethod = shaped.payMethod;
  if (type !== 'external' && payMethod === 'circuit' && (feePence ?? 0) > 0 && !d.payInfo)
    throw new Error('Add how people pay the circuit (booking link or "pay on the day").');
  if (ev.registrations.some((r) => r.paid || r.claimedAt) && (payMethod !== (ev.payMethod ?? 'sdk_bank') || feePence !== (ev.feePence ?? null)))
    throw new Error('Someone has already paid: the fee and payment method cannot be changed now.');
  const before = {
    name: ev.name,
    type: ev.type,
    circuit: ev.circuit,
    startsAt: ev.startsAt,
    capacity: ev.capacity,
    feePence: ev.feePence,
    payMethod: ev.payMethod,
  };
  Object.assign(ev, {
    name: d.name,
    type,
    circuit: d.circuit,
    startsAt: d.startsAt,
    capacity: shaped.capacity,
    feePence,
    payMethod,
    external: shaped.external,
    payInfo: d.payInfo,
    details: d.details,
    accessNotes: d.accessNotes,
  });
  // Keep bank references stable once people are booked.
  if (!ev.registrations.length) ev.payCode = payCodeFor({ type, startsAt: d.startsAt });
  await ev.save();
  await audit({
    actorAccountId: u.accountId,
    actorDiscordId: u.discordId,
    action: 'event.edited',
    targetId: id,
    before,
    after: { name: d.name, type, circuit: d.circuit, startsAt: d.startsAt, capacity: shaped.capacity, feePence, payMethod },
  });
  await queueEventSync(id);
}
