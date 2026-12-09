'use server';
import { revalidatePath } from 'next/cache';
import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { audit } from '@/lib/audit';
import { requirePermission } from '@/lib/auth/session';
import { connectDb } from '@/lib/db';
import { DRIVER_CATEGORIES, Driver } from '@/lib/karting';

const PERM = 'races.manage' as const;
const bool = z.preprocess((v) => v === 'on' || v === 'true', z.boolean());
const schema = z.object({
  name: z.string().trim().min(2).max(80),
  number: z.coerce.number().int().min(1).max(999),
  category: z.enum(DRIVER_CATEGORIES),
  selectionGroup: z.enum(['', 'men', 'women']).transform((v) => (v === '' ? null : v)),
  accountId: z.string().optional().transform((v) => (v && isValidObjectId(v) ? v : null)),
  codeOfConduct: bool, guardianConsent: bool, emergencyContact: bool, active: bool,
});

export async function saveDriver(formData: FormData): Promise<void> {
  const actor = await requirePermission(PERM);
  const raw = Object.fromEntries(formData);
  const id = typeof raw.id === 'string' && isValidObjectId(raw.id) ? raw.id : null;
  const d = schema.parse(raw);
  await connectDb();
  const clash = await Driver.findOne({ number: d.number, ...(id ? { _id: { $ne: id } } : {}) }).lean();
  if (clash) throw new Error(`Number ${d.number} is already used by ${clash.name}.`);
  if (id) {
    const before = await Driver.findById(id).lean();
    await Driver.updateOne({ _id: id }, { $set: d });
    await audit({ actorAccountId: actor.accountId, actorDiscordId: actor.discordId, action: 'driver.updated', targetId: id, before: before ? { number: before.number, category: before.category, active: before.active } : null, after: { number: d.number, category: d.category, active: d.active } });
  } else {
    const created = await Driver.create(d);
    await audit({ actorAccountId: actor.accountId, actorDiscordId: actor.discordId, action: 'driver.created', targetId: String(created._id), after: { name: d.name, number: d.number } });
  }
  revalidatePath('/staff/drivers');
}
