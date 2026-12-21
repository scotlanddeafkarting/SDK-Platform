import 'server-only';
import { z } from 'zod';
import { audit } from './audit';
import { can, type CurrentUser } from './auth/session';
import { connectDb } from './db';
import { queueEventSync } from './event-sync';
import { payCodeFor } from './event-booking';
import { parsePence } from './finance/money';
import mongoose from 'mongoose';
import { guardianDb } from './announcement-media';
import {
  Championship,
  Driver,
  EVENT_TYPES,
  KartEvent,
  NO_LIMIT,
  PAY_METHODS,
  TEAM_SIZE,
  TYPE_CHAMP,
  TYPE_PAY,
  type EventType,
  type ExternalInfo,
  type KartEventDoc,
} from './karting';
import { Account } from './models';
import { accountsWithPermission, pushTo } from './push';

/**
 * Creating and editing events: one set of rules for the staff page and the Member Portal.
 *  - Staff → Draft, then Publish. Each type has its own boxes and payment rules (TYPE_PAY).
 *  - League / Duo / Quad can count for a championship season (round linked on the Championship page).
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
  // Empty = no limit.
  capacity: z.preprocess((v) => (v === '' || v == null ? undefined : v), z.coerce.number().int().min(1).max(500).optional()),
  fee: z.string().trim().optional(),
  payMethod: z.enum(PAY_METHODS).optional(),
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
  // Championship season (League / Duo / Quad): championship id + "new" or an existing round name
  championshipId: z.string().optional(),
  round: z.string().trim().max(40).optional(),
  // Other country open championship
  hostClub: z.string().trim().max(120).optional(),
  country: z.string().trim().max(60).optional(),
  endsAt: z.string().optional(),
  entryDeadline: z.string().optional(),
  feeText: z.string().trim().max(40).optional(),
  docLinks: z.string().trim().max(500).optional(),
});
type EventInput = z.infer<typeof eventInput>;

/** Turn the form into the stored fields, using the rules for the event type. */
function shapeFor(d: EventInput, type: EventType, staff: boolean) {
  const allowed = TYPE_PAY[type];
  const payMethod = staff ? (d.payMethod && allowed.includes(d.payMethod) ? d.payMethod : allowed[0]!) : 'circuit';
  const capacity = d.capacity ?? NO_LIMIT;
  if (type !== 'external') {
    const feePence = d.fee ? parsePence(d.fee) : null;
    if (d.fee && feePence === null) throw new Error('Enter the fee as a number, e.g. 25 or 25.00');
    if (payMethod === 'circuit' && (feePence ?? 0) > 0 && !d.payInfo)
      throw new Error('Add the circuit link or how to pay (e.g. "Pay at reception on the day").');
    return { capacity, feePence, external: null, payMethod };
  }
  if (!staff) throw new Error('Only SDK staff can create other country events.');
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
  return { capacity, feePence: null, external, payMethod: 'circuit' as const };
}

/**
 * League / Duo / Quad: link the event to a round of a championship season.
 * round "new" adds "Round N" to the season. The link is kept on both sides
 * (event.champ and the round's eventId) so results entered on the Championship page count.
 */
async function linkSeason(ev: { _id: unknown; type: EventType; champ?: KartEventDoc['champ'] }, d: EventInput) {
  const kind = TYPE_CHAMP[ev.type];
  const id = String(ev._id);
  // Unlink from any previous round.
  if (ev.champ && mongoose.isValidObjectId(ev.champ.championshipId))
    await Championship.updateOne({ _id: ev.champ.championshipId, 'rounds.eventId': id }, { $set: { 'rounds.$.eventId': null } });
  if (!kind || !d.championshipId || !mongoose.isValidObjectId(d.championshipId)) return null;
  const champ = await Championship.findById(d.championshipId);
  if (!champ || champ.kind !== kind) throw new Error('Choose a season of the same championship type.');
  let round = d.round && d.round !== 'new' ? champ.rounds.find((r) => r.name === d.round) : undefined;
  if (round?.eventId && round.eventId !== id) throw new Error(`${round.name} is already linked to another event.`);
  if (!round) {
    round = { name: `Round ${champ.rounds.filter((r) => !r.isFinal).length + 1}`, isFinal: false, multiplier: 1, eventId: id, status: 'pending', results: [] };
    champ.rounds.push(round);
  } else round.eventId = id;
  champ.markModified('rounds');
  await champ.save();
  return { championshipId: String(champ._id), round: round.name };
}

/** Other country events: the host club logo goes to SDK Guardian once, then is deleted (never kept). */
const LOGO_TYPES: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };

/** Check the logo before anything is saved, so a bad file does not leave a half-created event. */
export function checkHostLogo(file: unknown): File | null {
  if (!(file instanceof File) || file.size === 0) return null;
  if (file.size > 2 * 1024 * 1024) throw new Error('Logo must be 2 MB or smaller.');
  if (!LOGO_TYPES[file.type]) throw new Error('Logo must be PNG, JPG or WebP.');
  return file;
}

export async function stashHostLogo(eventId: string, file: File | null): Promise<void> {
  if (!file) return;
  const col = (await guardianDb()).collection('event_logos');
  // Unused logos (event never published) are removed by MongoDB after 30 days.
  await col.createIndex({ createdAt: 1 }, { expireAfterSeconds: 30 * 86400 });
  await col.replaceOne(
    { eventId },
    {
      eventId,
      // Unique name: a replaced logo must not clash with the old attachment on the Discord post.
      name: `host-logo-${Date.now()}.${LOGO_TYPES[file.type]}`,
      data: new mongoose.mongo.Binary(Buffer.from(await file.arrayBuffer())),
      createdAt: new Date(),
    },
    { upsert: true },
  );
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
  const type = staff ? d.type : 'practice';
  const shaped = shapeFor(d, type, staff);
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
  if (staff) {
    const champ = await linkSeason(ev, d);
    if (champ) await KartEvent.updateOne({ _id: ev._id }, { $set: { champ } });
  }
  await audit({
    actorAccountId: u.accountId,
    actorDiscordId: u.discordId,
    action: 'event.created',
    targetId: id,
    after: { name: d.name, type, startsAt: d.startsAt, payMethod: shaped.payMethod, byMember: !staff },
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
 * Edit an event. Staff (events.update): every field (the type stays as created).
 * The member who created a practice session: their own event only, always practice + pay yourself.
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
  const d = eventInput.parse({ ...raw, type: ev.type });
  const shaped = shapeFor(d, ev.type, staff && ev.createdBy?.staff !== false);
  if (shaped.capacity < ev.registrations.length) throw new Error(`${ev.registrations.length} people are booked: places cannot be fewer than that.`);
  if (ev.registrations.some((r) => r.paid || r.claimedAt) && (shaped.payMethod !== (ev.payMethod ?? 'sdk_bank') || shaped.feePence !== (ev.feePence ?? null)))
    throw new Error('Someone has already paid: the fee and payment method cannot be changed now.');
  const before = {
    name: ev.name,
    circuit: ev.circuit,
    startsAt: ev.startsAt,
    capacity: ev.capacity,
    feePence: ev.feePence,
    payMethod: ev.payMethod,
    champ: ev.champ,
  };
  const champ = staff ? await linkSeason(ev, d) : (ev.champ ?? null);
  Object.assign(ev, {
    name: d.name,
    circuit: d.circuit,
    startsAt: d.startsAt,
    payInfo: d.payInfo,
    details: d.details,
    accessNotes: d.accessNotes,
    ...shaped,
    champ,
  });
  // Keep bank references stable once people are booked.
  if (!ev.registrations.length) ev.payCode = payCodeFor({ type: ev.type, startsAt: d.startsAt });
  await ev.save();
  await audit({
    actorAccountId: u.accountId,
    actorDiscordId: u.discordId,
    action: 'event.edited',
    targetId: id,
    before,
    after: { name: d.name, circuit: d.circuit, startsAt: d.startsAt, capacity: shaped.capacity, feePence: shaped.feePence, payMethod: shaped.payMethod, champ },
  });
  await queueEventSync(id);
}

/**
 * Duo / Quad: save the teams as drawn on the outside wheel (members can check the wheel result link).
 * teamOf: registration key → team number (1, 2, …). Names come from the bookings.
 */
export async function saveDrawnTeams(u: CurrentUser, id: string, teamOf: Record<string, number>, drawLink: string | null): Promise<void> {
  if (!can(u, 'events.update')) throw new Error('You cannot change teams.');
  await connectDb();
  const ev = await KartEvent.findById(id);
  if (!ev) throw new Error('Event not found');
  const size = TEAM_SIZE[ev.type];
  if (!size) throw new Error('Teams are for Duo and Quad championships.');
  if (drawLink && !/^https:\/\//i.test(drawLink)) throw new Error('Wheel result link must start with https://');
  const valid = new Set(ev.registrations.map((r) => r.driverId));
  const groups = new Map<number, string[]>();
  for (const [key, n] of Object.entries(teamOf)) {
    if (!valid.has(key) || !Number.isInteger(n) || n < 1) continue;
    groups.set(n, [...(groups.get(n) ?? []), key]);
  }
  for (const [n, list] of groups) if (list.length > size) throw new Error(`Team ${n} has ${list.length} drivers: the most is ${size}.`);
  ev.teams = [...groups.entries()].sort((a, b) => a[0] - b[0]).map(([n, drivers]) => ({ name: `Team ${n}`, drivers }));
  ev.drawLink = drawLink;
  ev.markModified('teams');
  await ev.save();
  await audit({ actorAccountId: u.accountId, actorDiscordId: u.discordId, action: 'event.teams_drawn', targetId: id, after: { teams: ev.teams, drawLink } });
  await queueEventSync(id);
}

/** Names for registrations (member bookings carry a name; staff entries are Driver ids). */
export async function registrationNames(ev: Pick<KartEventDoc, 'registrations'>): Promise<Map<string, string>> {
  const ids = ev.registrations.map((r) => r.driverId).filter((x) => mongoose.isValidObjectId(x));
  const drivers = ids.length ? await Driver.find({ _id: { $in: ids } }, { name: 1 }).lean() : [];
  const byId = new Map(drivers.map((x) => [String(x._id), x.name]));
  return new Map(ev.registrations.map((r) => [r.driverId, r.name ?? byId.get(r.driverId) ?? 'Driver']));
}
