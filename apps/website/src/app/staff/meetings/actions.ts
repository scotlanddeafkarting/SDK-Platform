'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { audit } from '@/lib/audit';
import { requirePermission } from '@/lib/auth/session';
import { connectDb } from '@/lib/db';
import { listManagement } from '@/lib/management';
import { ATTENDANCE, MEETING_TYPES, Meeting } from '@/lib/meetings';

const PERM = 'meetings.manage' as const;
const oid = z.string().refine(isValidObjectId);
const done = (id: string) => { revalidatePath(`/staff/meetings/${id}`); revalidatePath('/staff/meetings'); };

export async function scheduleMeeting(formData: FormData): Promise<void> {
  const actor = await requirePermission(PERM);
  const d = z.object({
    title: z.string().trim().min(2).max(150),
    type: z.enum(MEETING_TYPES),
    startsAt: z.string().min(10).transform((v) => new Date(v)).refine((v) => !Number.isNaN(v.getTime()), 'Invalid date'),
    location: z.string().trim().max(200).optional().transform((v) => v || null),
    videoLink: z.string().trim().max(300).optional().transform((v) => v || null).refine((v) => v === null || /^https:\/\//.test(v), 'Video link must start with https://'),
  }).parse(Object.fromEntries(formData));
  await connectDb();
  // Invite trustees and officers from Management Profiles.
  const people = (await listManagement({ publishedOnly: false })).filter((p) => p.group === 'trustee' || p.group === 'officer');
  const m = await Meeting.create({
    ...d,
    agenda: ['Apologies and conflicts of interest', 'Minutes of the last meeting', 'Any other business'],
    attendees: people.map((p) => ({ profileId: p.id, name: p.name, role: p.position, isTrustee: p.group === 'trustee', status: 'no_reply' })),
  });
  await audit({ actorAccountId: actor.accountId, actorDiscordId: actor.discordId, action: 'meeting.scheduled', targetId: String(m._id), after: { title: d.title, startsAt: d.startsAt } });
  revalidatePath('/staff/meetings');
  redirect(`/staff/meetings/${String(m._id)}`);
}

export async function setAttendance(formData: FormData): Promise<void> {
  const actor = await requirePermission(PERM);
  const { id, profileId, status } = z.object({ id: oid, profileId: z.string().min(1).max(40), status: z.enum(ATTENDANCE) }).parse(Object.fromEntries(formData));
  await connectDb();
  await Meeting.updateOne({ _id: id, 'attendees.profileId': profileId }, { $set: { 'attendees.$.status': status } });
  await audit({ actorAccountId: actor.accountId, actorDiscordId: actor.discordId, action: 'meeting.attendance_changed', targetId: id, after: { profileId, status } });
  done(id);
}

export async function addAgendaItem(formData: FormData): Promise<void> {
  const actor = await requirePermission(PERM);
  const { id, item } = z.object({ id: oid, item: z.string().trim().min(2).max(300) }).parse(Object.fromEntries(formData));
  await connectDb();
  // Keep "Any other business" last.
  const m = await Meeting.findById(id);
  if (!m) return;
  const aob = m.agenda.findIndex((a) => /any other business/i.test(a));
  if (aob >= 0) m.agenda.splice(aob, 0, item); else m.agenda.push(item);
  await m.save();
  await audit({ actorAccountId: actor.accountId, actorDiscordId: actor.discordId, action: 'meeting.agenda_added', targetId: id, after: item });
  done(id);
}

export async function removeAgendaItem(formData: FormData): Promise<void> {
  const actor = await requirePermission(PERM);
  const { id, index } = z.object({ id: oid, index: z.coerce.number().int().min(0) }).parse(Object.fromEntries(formData));
  await connectDb();
  const m = await Meeting.findById(id);
  if (!m || index >= m.agenda.length) return;
  const [removed] = m.agenda.splice(index, 1);
  await m.save();
  await audit({ actorAccountId: actor.accountId, actorDiscordId: actor.discordId, action: 'meeting.agenda_removed', targetId: id, before: removed });
  done(id);
}

export async function saveMinutes(formData: FormData): Promise<void> {
  const actor = await requirePermission(PERM);
  const { id, text } = z.object({ id: oid, text: z.string().max(50000) }).parse(Object.fromEntries(formData));
  await connectDb();
  const m = await Meeting.findById(id);
  if (!m) return;
  if (m.minutesStatus === 'approved') throw new Error('Approved minutes are locked.');
  m.minutesText = text;
  m.minutesStatus = text.trim() ? 'draft' : 'none';
  await m.save();
  await audit({ actorAccountId: actor.accountId, actorDiscordId: actor.discordId, action: 'meeting.minutes_saved', targetId: id });
  done(id);
}

export async function approveMinutes(formData: FormData): Promise<void> {
  const actor = await requirePermission(PERM);
  const { id } = z.object({ id: oid }).parse(Object.fromEntries(formData));
  await connectDb();
  const m = await Meeting.findById(id);
  if (!m || m.minutesStatus !== 'draft') return;
  m.minutesStatus = 'approved';
  m.minutesApprovedAt = new Date();
  m.minutesApprovedBy = actor.displayName || actor.username;
  await m.save();
  await audit({ actorAccountId: actor.accountId, actorDiscordId: actor.discordId, action: 'meeting.minutes_approved', targetId: id });
  done(id);
}
