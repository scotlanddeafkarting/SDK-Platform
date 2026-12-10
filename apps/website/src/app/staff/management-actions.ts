'use server';
import { revalidatePath } from 'next/cache';
import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { audit } from '@/lib/audit';
import { requirePermission } from '@/lib/auth/session';
import { connectDb } from '@/lib/db';
import { MANAGEMENT_GROUPS, MAX_PHOTO_BYTES, ManagementProfile, detectImageType, type ManagementGroup } from '@/lib/management';

const groupKeys = MANAGEMENT_GROUPS.map((g) => g.key) as [string, ...string[]];

const profileInput = z.object({
  id: z.string().refine(isValidObjectId),
  group: z.enum(groupKeys),
  position: z.string().trim().min(1, 'Position is required').max(80),
  name: z.string().trim().max(80),
  description: z.string().trim().max(600),
  order: z.coerce.number().int().min(0).max(9999),
  published: z.enum(['on']).optional(),
  removePhoto: z.enum(['on']).optional(),
});

function refresh() {
  revalidatePath('/team');
  revalidatePath('/staff/leadership');
}

/** Save one profile (text + optional new photo). Needs website.manage. Audited. */
export async function saveManagementProfile(formData: FormData): Promise<void> {
  const actor = await requirePermission('website.manage');
  const raw = Object.fromEntries([...formData.entries()].filter(([, v]) => typeof v === 'string'));
  const input = profileInput.parse(raw);
  await connectDb();
  const doc = await ManagementProfile.findById(input.id);
  if (!doc) throw new Error('Profile not found');

  const before = { group: doc.group, position: doc.position, name: doc.name, published: doc.published };
  doc.group = input.group as typeof doc.group;
  doc.position = input.position;
  doc.name = input.name;
  doc.description = input.description;
  doc.order = input.order;
  doc.published = input.published === 'on';

  let photoChange: string | null = null;
  const file = formData.get('photo');
  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_PHOTO_BYTES) throw new Error('Photo is too large (maximum 2 MB).');
    const buf = Buffer.from(await file.arrayBuffer());
    const type = detectImageType(buf);
    if (!type) throw new Error('Photo must be a PNG, JPEG or WebP image.');
    doc.photo = buf;
    doc.photoType = type;
    doc.photoUpdatedAt = new Date();
    photoChange = 'photo uploaded';
  } else if (input.removePhoto === 'on') {
    doc.photo = null;
    doc.photoType = null;
    doc.photoUpdatedAt = new Date();
    photoChange = 'photo removed';
  }
  await doc.save();
  await audit({
    actorAccountId: actor.accountId,
    actorDiscordId: actor.discordId,
    action: 'management.profile_updated',
    targetId: String(doc._id),
    before,
    after: { group: doc.group, position: doc.position, name: doc.name, published: doc.published },
    reason: photoChange,
  });
  refresh();
}

export async function addManagementProfile(formData: FormData): Promise<void> {
  const actor = await requirePermission('website.manage');
  const group = z.enum(groupKeys).parse(formData.get('group')) as ManagementGroup;
  await connectDb();
  const last = await ManagementProfile.findOne({ group }).sort({ order: -1 }).lean();
  const doc = await ManagementProfile.create({ group, position: 'New position', name: '', description: '', order: (last?.order ?? 0) + 10, published: false });
  await audit({ actorAccountId: actor.accountId, actorDiscordId: actor.discordId, action: 'management.profile_created', targetId: String(doc._id), after: { group } });
  refresh();
}

export async function deleteManagementProfile(formData: FormData): Promise<void> {
  const actor = await requirePermission('website.manage');
  const id = z.string().refine(isValidObjectId).parse(formData.get('id'));
  await connectDb();
  const doc = await ManagementProfile.findByIdAndDelete(id).lean();
  if (doc) {
    await audit({ actorAccountId: actor.accountId, actorDiscordId: actor.discordId, action: 'management.profile_deleted', targetId: id, before: { group: doc.group, position: doc.position, name: doc.name } });
  }
  refresh();
}
