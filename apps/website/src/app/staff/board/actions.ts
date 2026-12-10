'use server';
import { revalidatePath } from 'next/cache';
import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { audit } from '@/lib/audit';
import { requirePermission } from '@/lib/auth/session';
import { connectDb } from '@/lib/db';
import { BoardTask, COI_STATUSES, PVG_STATUSES, TASK_STATUSES, TRAINING_STATUSES, TrusteeRecord } from '@/lib/board';
import { ManagementProfile } from '@/lib/management';

// Editing needs meetings.manage (Chairperson and Secretary by default).
const PERM = 'meetings.manage' as const;
const date = z.string().trim().optional().transform((v) => (v ? new Date(`${v}T12:00:00Z`) : null)).refine((d) => d === null || !Number.isNaN(d.getTime()), 'Invalid date');

export async function saveTrusteeRecord(formData: FormData): Promise<void> {
  const actor = await requirePermission(PERM);
  const d = z.object({
    profileId: z.string().refine(isValidObjectId),
    appointedAt: date, termEndsAt: date,
    pvgStatus: z.enum(PVG_STATUSES), pvgDate: date, pvgRenewalDue: date,
    trainingStatus: z.enum(TRAINING_STATUSES), trainingLevel: z.string().trim().max(60).optional().transform((v) => v || null), trainingDate: date, trainingRenewalDue: date,
    coiStatus: z.enum(COI_STATUSES), coiDate: date,
  }).parse(Object.fromEntries(formData));
  await connectDb();
  const profile = await ManagementProfile.findById(d.profileId).lean();
  if (!profile || profile.group !== 'trustee') throw new Error('Not a trustee profile');
  const before = await TrusteeRecord.findOne({ profileId: d.profileId }).lean();
  const { profileId, ...set } = d;
  await TrusteeRecord.updateOne({ profileId }, { $set: set }, { upsert: true });
  await audit({
    actorAccountId: actor.accountId, actorDiscordId: actor.discordId, action: 'board.trustee_record_updated', targetId: profileId, reason: profile.name,
    before: before ? { pvg: before.pvgStatus, training: before.trainingStatus, coi: before.coiStatus } : null,
    after: { pvg: set.pvgStatus, training: set.trainingStatus, coi: set.coiStatus },
  });
  revalidatePath('/staff/leadership');
}

export async function addBoardTask(formData: FormData): Promise<void> {
  const actor = await requirePermission(PERM);
  const d = z.object({ title: z.string().trim().min(2).max(200), owner: z.string().trim().max(80).optional().transform((v) => v || null), dueAt: date }).parse(Object.fromEntries(formData));
  await connectDb();
  const task = await BoardTask.create(d);
  await audit({ actorAccountId: actor.accountId, actorDiscordId: actor.discordId, action: 'board.task_added', targetId: String(task._id), after: d.title });
  revalidatePath('/staff/leadership');
}

export async function setBoardTaskStatus(formData: FormData): Promise<void> {
  const actor = await requirePermission(PERM);
  const { id, status } = z.object({ id: z.string().refine(isValidObjectId), status: z.enum(TASK_STATUSES) }).parse(Object.fromEntries(formData));
  await connectDb();
  const task = await BoardTask.findById(id);
  if (!task) return;
  const before = task.status;
  task.status = status;
  await task.save();
  await audit({ actorAccountId: actor.accountId, actorDiscordId: actor.discordId, action: 'board.task_status_changed', targetId: id, before, after: status, reason: task.title });
  revalidatePath('/staff/leadership');
}

export async function deleteBoardTask(formData: FormData): Promise<void> {
  const actor = await requirePermission(PERM);
  const { id } = z.object({ id: z.string().refine(isValidObjectId) }).parse(Object.fromEntries(formData));
  await connectDb();
  const task = await BoardTask.findByIdAndDelete(id).lean();
  if (task) await audit({ actorAccountId: actor.accountId, actorDiscordId: actor.discordId, action: 'board.task_deleted', targetId: id, before: task.title });
  revalidatePath('/staff/leadership');
}
