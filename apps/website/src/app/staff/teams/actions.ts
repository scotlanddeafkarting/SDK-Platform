'use server';
import { revalidatePath } from 'next/cache';
import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { audit } from '@/lib/audit';
import { requirePermission } from '@/lib/auth/session';
import { connectDb } from '@/lib/db';
import { Account } from '@/lib/models';
import { DRIVER_GENDERS, Driver, TeamSelection, eligibility, getEdkcSelection } from '@/lib/karting';

const PERM = 'teams.manage' as const;
const g = z.enum(DRIVER_GENDERS);
const oid = z.string().refine(isValidObjectId);

async function load() { await connectDb(); await getEdkcSelection(); const s = await TeamSelection.findOne({ key: 'edkc' }); if (!s) throw new Error('Selection missing'); return s; }

export async function selectDriver(formData: FormData): Promise<void> {
  const actor = await requirePermission(PERM);
  const { group, driverId, as } = z.object({ group: g, driverId: oid, as: z.enum(['selected', 'reserve']) }).parse(Object.fromEntries(formData));
  const s = await load();
  const d = await Driver.findById(driverId).lean();
  if (!d) return;
  if (d.selectionGroup !== group) throw new Error(`${d.name} is not in the ${group === 'men' ? 'Men' : 'Women'} group. Set EDKC group in Driver Management.`);
  const acc = d.accountId ? await Account.findById(d.accountId, { membershipStatus: 1 }).lean() : null;
  if (as === 'selected' && !eligibility(d, acc ? acc.membershipStatus : null).ok) throw new Error(`${d.name} is not eligible yet.`);
  for (const k of DRIVER_GENDERS) { s.selected[k] = s.selected[k].filter((x) => x !== driverId); s.reserves[k] = s.reserves[k].filter((x) => x !== driverId); }
  if (as === 'selected') {
    if (s.selected[group].length >= s.limits[group]) throw new Error(`The ${group === 'men' ? 'Men' : 'Women'} team is full (${s.limits[group]}).`);
    s.selected[group].push(driverId);
  } else s.reserves[group].push(driverId);
  s.markModified('selected'); s.markModified('reserves');
  await s.save();
  await audit({ actorAccountId: actor.accountId, actorDiscordId: actor.discordId, action: as === 'selected' ? 'team.driver_selected' : 'team.reserve_added', targetId: 'edkc', after: { group, driver: d.name } });
  revalidatePath('/staff/teams');
}

export async function removeFromTeam(formData: FormData): Promise<void> {
  const actor = await requirePermission(PERM);
  const { driverId } = z.object({ driverId: oid }).parse(Object.fromEntries(formData));
  const s = await load();
  for (const k of DRIVER_GENDERS) {
    s.selected[k] = s.selected[k].filter((x) => x !== driverId);
    s.reserves[k] = s.reserves[k].filter((x) => x !== driverId);
    if (s.captains[k] === driverId) s.captains[k] = null;
  }
  s.markModified('selected'); s.markModified('reserves'); s.markModified('captains');
  await s.save();
  await audit({ actorAccountId: actor.accountId, actorDiscordId: actor.discordId, action: 'team.driver_removed', targetId: 'edkc', after: driverId });
  revalidatePath('/staff/teams');
}

export async function saveTeamSettings(formData: FormData): Promise<void> {
  const actor = await requirePermission(PERM);
  const d = z.object({
    group: g,
    limit: z.coerce.number().int().min(1).max(30),
    manager: z.string().trim().max(80).optional().transform((v) => v || null),
    captain: z.string().optional().transform((v) => (v && isValidObjectId(v) ? v : null)),
  }).parse(Object.fromEntries(formData));
  const s = await load();
  if (d.limit < s.selected[d.group].length) throw new Error(`${s.selected[d.group].length} drivers are already selected — remove some before lowering the limit.`);
  if (d.captain && !s.selected[d.group].includes(d.captain)) throw new Error('The captain must be one of the selected drivers.');
  const before = { limit: s.limits[d.group], manager: s.managers[d.group], captain: s.captains[d.group] };
  s.limits[d.group] = d.limit; s.managers[d.group] = d.manager; s.captains[d.group] = d.captain;
  s.markModified('limits'); s.markModified('managers'); s.markModified('captains');
  await s.save();
  await audit({ actorAccountId: actor.accountId, actorDiscordId: actor.discordId, action: 'team.settings_changed', targetId: 'edkc', before, after: { group: d.group, limit: d.limit, manager: d.manager, captain: d.captain } });
  revalidatePath('/staff/teams');
}
