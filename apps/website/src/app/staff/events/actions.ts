'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { after } from 'next/server';
import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { audit } from '@/lib/audit';
import { requirePermission, requireUser } from '@/lib/auth/session';
import { connectDb } from '@/lib/db';
import { cancelEvent, decideJuniorBooking } from '@/lib/event-booking';
import { checkHostLogo, createEventRecord, saveDrawnTeams, stashHostLogo, updateEventRecord } from '@/lib/event-create';
import { clearEventDraft, saveEventDraft } from '@/lib/event-draft';
import { queueEventDelete, queueEventSync } from '@/lib/event-sync';
import { EVENT_STATUSES, Driver, KartEvent } from '@/lib/karting';
import { Account } from '@/lib/models';
import { pushTo } from '@/lib/push';

const oid = z.string().refine(isValidObjectId);
const done = (_id: string) => revalidatePath('/staff/events');

export async function createEvent(formData: FormData): Promise<void> {
  const actor = await requirePermission('events.create');
  let id = '';
  try {
    const logo = checkHostLogo(formData.get('hostLogo'));
    id = await createEventRecord(actor, Object.fromEntries(formData));
    await stashHostLogo(id, logo);
  } catch (e) {
    if (e && typeof e === 'object' && 'digest' in e) throw e;
    await saveEventDraft(formData);
    const type = encodeURIComponent(String(formData.get('type') ?? ''));
    redirect(`/staff/events?new=${type}&error=${encodeURIComponent(e instanceof Error ? e.message : 'Could not create the event')}#new-event`);
  }
  await clearEventDraft();
  revalidatePath('/staff/events');
  redirect(`/staff/events?id=${id}`);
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
  await audit({
    actorAccountId: actor.accountId,
    actorDiscordId: actor.discordId,
    action: 'event.status_changed',
    targetId: id,
    before,
    after: status,
    reason: ev.name,
  });
  await queueEventSync(id);
  done(id);
}

/** Switch "Show on public website" on or off. The Member Portal and Discord do not change. */
export async function setEventPublic(formData: FormData): Promise<void> {
  const actor = await requirePermission('events.publish');
  const { id, show } = z.object({ id: oid, show: z.enum(['0', '1']) }).parse(Object.fromEntries(formData));
  const showOnWebsite = show === '1';
  await connectDb();
  const ev = await KartEvent.findById(id);
  if (!ev || !!ev.showOnWebsite === showOnWebsite) return done(id);
  ev.showOnWebsite = showOnWebsite;
  await ev.save();
  await audit({
    actorAccountId: actor.accountId,
    actorDiscordId: actor.discordId,
    action: 'event.website_visibility_changed',
    targetId: id,
    before: { showOnWebsite: !showOnWebsite },
    after: { showOnWebsite },
    reason: ev.name,
  });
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
  if (full) ev.waitingList.push(driverId);
  else ev.registrations.push({ driverId, heat: null, paid: false, checkedIn: false, at: new Date() });
  await ev.save();
  await audit({
    actorAccountId: actor.accountId,
    actorDiscordId: actor.discordId,
    action: full ? 'event.waitlisted' : 'event.registered',
    targetId: id,
    after: driver.name,
  });
  await queueEventSync(id);
  done(id);
}

export async function updateRegistration(formData: FormData): Promise<void> {
  const actor = await requirePermission('events.update');
  const d = z
    .object({
      id: oid,
      driverId: z.string().regex(/^(acc:[\w-]{6,64}|[a-f0-9]{24})$/),
      field: z.enum(['paid', 'checkedIn', 'heat', 'remove']),
      value: z.string().max(30).optional(),
    })
    .parse(Object.fromEntries(formData));
  await connectDb();
  const ev = await KartEvent.findById(d.id);
  if (!ev) return;
  let movedUp: string | null = null;
  if (d.field === 'remove') {
    ev.registrations = ev.registrations.filter((r) => r.driverId !== d.driverId);
    ev.waitingList = ev.waitingList.filter((w) => w !== d.driverId);
    // Move the first person on the waiting list up.
    const next = ev.registrations.length < ev.capacity ? ev.waitingList.shift() : undefined;
    if (next) {
      const accountId = next.startsWith('acc:') ? next.slice(4) : null;
      const acc = accountId ? await Account.findOne({ sdkAccountId: accountId }, { discordDisplayName: 1, discordUsername: 1 }).lean() : null;
      ev.registrations.push({
        driverId: next,
        heat: null,
        paid: false,
        checkedIn: false,
        at: new Date(),
        accountId,
        name: acc ? acc.discordDisplayName || acc.discordUsername : null,
      });
      if (accountId) movedUp = accountId;
    }
  } else {
    const r = ev.registrations.find((x) => x.driverId === d.driverId);
    if (!r) return;
    if (d.field === 'heat') r.heat = d.value?.trim() || null;
    else r[d.field] = !r[d.field];
  }
  ev.markModified('registrations');
  await ev.save();
  await audit({
    actorAccountId: actor.accountId,
    actorDiscordId: actor.discordId,
    action: `event.registration_${d.field}`,
    targetId: d.id,
    after: { driverId: d.driverId, value: d.value ?? null },
  });
  await queueEventSync(d.id);
  if (movedUp) {
    const to = movedUp;
    after(() =>
      pushTo([to], 'events', { title: 'SDK event', body: `A place came free: you are now booked on ${ev.name}.`, url: '/portal/events', tag: 'sdk-event' }),
    );
  }
  done(d.id);
}

const go = (id: string, q: string): never => redirect(`/staff/events?id=${id}&${q}`);
const failTo = (id: string, e: unknown): never => {
  if (e && typeof e === 'object' && 'digest' in e) throw e;
  return go(id, `error=${encodeURIComponent(e instanceof Error ? e.message : 'Something went wrong')}`);
};

/** SDK cancels: places move to another event, or stay with the date "to be confirmed". */
export async function cancelEventAction(formData: FormData): Promise<void> {
  const user = await requirePermission('events.update');
  const d = z.object({ id: oid, target: z.union([oid, z.literal('tbc')]), reason: z.string().max(300) }).parse(Object.fromEntries(formData));
  let msg = '';
  try {
    const r = await cancelEvent(user, d.id, d.target, d.reason);
    msg = r.to ? `Cancelled. ${r.moved} member(s) moved to ${r.to} and told.` : `Postponed. Places kept; ${r.moved} member(s) told.`;
  } catch (e) {
    failTo(d.id, e);
  }
  revalidatePath('/staff/events');
  revalidatePath('/portal/events');
  go(d.target !== 'tbc' ? d.target : d.id, `ok=${encodeURIComponent(msg)}`);
}

/** Safeguarding Officer: approve or decline a junior's place after checking with the parent / guardian. */
export async function decideJuniorAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const d = z.object({ id: oid, key: z.string().max(80), decision: z.enum(['approve', 'decline']) }).parse(Object.fromEntries(formData));
  try {
    await decideJuniorBooking(user, d.id, d.key, d.decision === 'approve');
  } catch (e) {
    failTo(d.id, e);
  }
  done(d.id);
  go(d.id, `ok=${d.decision === 'approve' ? 'Junior place confirmed' : 'Junior place declined'}`);
}

/**
 * Delete an event completely (for test events or mistakes).
 * Refused while anyone has paid: use "Cancel event" instead so places and payments move.
 * Guardian removes the Discord Event, the sign-up post and the announcement.
 */
export async function deleteEventAction(formData: FormData): Promise<void> {
  const actor = await requirePermission('events.publish');
  const d = z.object({ id: oid, confirm: z.literal('DELETE') }).safeParse(Object.fromEntries(formData));
  if (!d.success) redirect(`/staff/events?id=${String(formData.get('id') ?? '')}&error=${encodeURIComponent('Type DELETE to confirm.')}`);
  const { id } = d.data;
  await connectDb();
  const ev = await KartEvent.findById(id);
  if (!ev) redirect('/staff/events');
  if (ev.registrations.some((r) => r.paid || r.claimedAt))
    go(id, `error=${encodeURIComponent('Someone has paid or said they paid. Use "Cancel event" so their place moves.')}`);
  await queueEventDelete(id, (ev.discord as Record<string, unknown> | null) ?? null);
  await KartEvent.deleteOne({ _id: ev._id });
  await audit({
    actorAccountId: actor.accountId,
    actorDiscordId: actor.discordId,
    action: 'event.deleted',
    targetId: id,
    before: { name: ev.name, startsAt: ev.startsAt, registrations: ev.registrations.length },
  });
  revalidatePath('/staff/events');
  revalidatePath('/portal/events');
  redirect(`/staff/events?ok=${encodeURIComponent(`Deleted ${ev.name}`)}`);
}

export async function editEventAction(formData: FormData): Promise<void> {
  const actor = await requirePermission('events.update');
  const id = String(formData.get('id') ?? '');
  try {
    const logo = checkHostLogo(formData.get('hostLogo'));
    await updateEventRecord(actor, id, Object.fromEntries(formData));
    await stashHostLogo(id, logo);
  } catch (e) {
    if (!(e && typeof e === 'object' && 'digest' in e)) await saveEventDraft(formData);
    failTo(id, e);
  }
  await clearEventDraft();
  done(id);
  go(id, 'ok=Event saved');
}

/** Duo / Quad: save the teams as drawn on the outside wheel. */
export async function saveTeamsAction(formData: FormData): Promise<void> {
  const actor = await requirePermission('events.update');
  const id = String(formData.get('id') ?? '');
  const teamOf: Record<string, number> = {};
  for (const [k, v] of formData.entries()) if (k.startsWith('team:') && typeof v === 'string' && v) teamOf[k.slice(5)] = Number(v);
  const link = String(formData.get('drawLink') ?? '').trim() || null;
  try {
    await saveDrawnTeams(actor, id, teamOf, link);
  } catch (e) {
    failTo(id, e);
  }
  done(id);
  go(id, 'ok=Teams saved');
}

/** Ask SDK Guardian to redraw the Discord post (if it looks out of date). */
export async function refreshDiscordAction(formData: FormData): Promise<void> {
  await requirePermission('events.update');
  const id = String(formData.get('id') ?? '');
  await queueEventSync(id);
  go(id, 'tab=discord&ok=Discord post refresh requested');
}
