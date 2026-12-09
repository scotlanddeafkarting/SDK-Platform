'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { audit } from '@/lib/audit';
import { requirePermission } from '@/lib/auth/session';
import { connectDb } from '@/lib/db';
import { parsePence } from '@/lib/finance/money';
import { EVENT_STATUSES, EVENT_TYPES, Driver, KartEvent } from '@/lib/karting';

const oid = z.string().refine(isValidObjectId);
const done = (_id: string) => revalidatePath('/staff/events');

export async function createEvent(formData: FormData): Promise<void> {
  const actor = await requirePermission('events.create');
  const d = z.object({
    name: z.string().trim().min(2).max(120),
    type: z.enum(EVENT_TYPES),
    circuit: z.string().trim().min(2).max(120),
    startsAt: z.string().min(10).transform((v) => new Date(v)).refine((v) => !Number.isNaN(v.getTime()), 'Invalid date'),
    capacity: z.coerce.number().int().min(1).max(500),
    fee: z.string().trim().optional(),
    details: z.string().trim().max(4000).optional().transform((v) => v || null),
  }).parse(Object.fromEntries(formData));
  const feePence = d.fee ? parsePence(d.fee) : null;
  if (d.fee && feePence === null) throw new Error('Enter the fee as a number, e.g. 25 or 25.00');
  await connectDb();
  const { fee: _f, ...rest } = d;
  const ev = await KartEvent.create({ ...rest, feePence });
  await audit({ actorAccountId: actor.accountId, actorDiscordId: actor.discordId, action: 'event.created', targetId: String(ev._id), after: { name: d.name, startsAt: d.startsAt } });
  revalidatePath('/staff/events');
  redirect(`/staff/events?id=${String(ev._id)}`);
}

export async function setEventStatus(formData: FormData): Promise<void> {
  const { id, status } = z.object({ id: oid, status: z.enum(EVENT_STATUSES) }).parse(Object.fromEntries(formData));
  // Publishing (draft → upcoming) needs events.publish; other changes events.update.
  const actor = await requirePermission(status === 'upcoming' ? 'events.publish' : 'events.update');
  await connectDb();
  const ev = await KartEvent.findById(id);
  if (!ev) return;
  const before = ev.status;
  ev.status = status;
  await ev.save();
  await audit({ actorAccountId: actor.accountId, actorDiscordId: actor.discordId, action: 'event.status_changed', targetId: id, before, after: status, reason: ev.name });
  done(id);
}

export async function registerDriver(formData: FormData): Promise<void> {
  const actor = await requirePermission('events.update');
  const { id, driverId } = z.object({ id: oid, driverId: oid }).parse(Object.fromEntries(formData));
  await connectDb();
  const [ev, driver] = await Promise.all([KartEvent.findById(id), Driver.findById(driverId).lean()]);
  if (!ev || !driver) return;
  if (ev.registrations.some((r) => r.driverId === driverId) || ev.waitingList.includes(driverId)) return;
  const full = ev.registrations.length >= ev.capacity;
  if (full) ev.waitingList.push(driverId); else ev.registrations.push({ driverId, heat: null, paid: false, checkedIn: false, at: new Date() });
  await ev.save();
  await audit({ actorAccountId: actor.accountId, actorDiscordId: actor.discordId, action: full ? 'event.waitlisted' : 'event.registered', targetId: id, after: driver.name });
  done(id);
}

export async function updateRegistration(formData: FormData): Promise<void> {
  const actor = await requirePermission('events.update');
  const d = z.object({ id: oid, driverId: oid, field: z.enum(['paid', 'checkedIn', 'heat', 'remove']), value: z.string().max(30).optional() }).parse(Object.fromEntries(formData));
  await connectDb();
  const ev = await KartEvent.findById(d.id);
  if (!ev) return;
  if (d.field === 'remove') {
    ev.registrations = ev.registrations.filter((r) => r.driverId !== d.driverId);
    ev.waitingList = ev.waitingList.filter((w) => w !== d.driverId);
    // Move the first person on the waiting list up.
    const next = ev.registrations.length < ev.capacity ? ev.waitingList.shift() : undefined;
    if (next) ev.registrations.push({ driverId: next, heat: null, paid: false, checkedIn: false, at: new Date() });
  } else {
    const r = ev.registrations.find((x) => x.driverId === d.driverId);
    if (!r) return;
    if (d.field === 'heat') r.heat = d.value?.trim() || null;
    else r[d.field] = !r[d.field];
  }
  ev.markModified('registrations');
  await ev.save();
  await audit({ actorAccountId: actor.accountId, actorDiscordId: actor.discordId, action: `event.registration_${d.field}`, targetId: d.id, after: { driverId: d.driverId, value: d.value ?? null } });
  done(d.id);
}
