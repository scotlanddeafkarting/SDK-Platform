'use server';
import { revalidatePath } from 'next/cache';
import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { audit } from '@/lib/audit';
import { requirePermission } from '@/lib/auth/session';
import { connectDb } from '@/lib/db';
import { CHOICES, VOTE_TYPES, Vote, decide } from '@/lib/votes';

const MANAGE = 'meetings.manage' as const; // Chairperson and Secretary set up and close votes
const oid = z.string().refine(isValidObjectId);
const count = z.coerce.number().int().min(0).max(10000);

export async function createVote(formData: FormData): Promise<void> {
  const actor = await requirePermission(MANAGE);
  const d = z.object({
    title: z.string().trim().min(3).max(200),
    description: z.string().trim().max(2000).optional().transform((v) => v || null),
    type: z.enum(VOTE_TYPES),
    closesAt: z.string().optional().transform((v) => (v ? new Date(v) : null)).refine((v) => v === null || !Number.isNaN(v.getTime()), 'Invalid date'),
  }).parse(Object.fromEntries(formData));
  await connectDb();
  const v = await Vote.create({ ...d, proposedBy: actor.displayName || actor.username });
  await audit({ actorAccountId: actor.accountId, actorDiscordId: actor.discordId, action: 'vote.created', targetId: String(v._id), after: { title: d.title, type: d.type } });
  revalidatePath('/staff/voting');
}

/** Cast or change your ballot. Trustee votes: governance.vote only. Polls: any staff with governance.read. */
export async function castBallot(formData: FormData): Promise<void> {
  const { id, choice } = z.object({ id: oid, choice: z.enum(CHOICES) }).parse(Object.fromEntries(formData));
  await connectDb();
  const v = await Vote.findById(id);
  if (!v || v.status !== 'open' || v.type === 'member') throw new Error('This vote is not open for online voting.');
  const actor = await requirePermission(v.type === 'trustee' ? 'governance.vote' : 'governance.read');
  if (v.closesAt && v.closesAt.getTime() < Date.now()) throw new Error('Voting has closed.');
  const name = actor.displayName || actor.username;
  const had = v.ballots.find((b) => b.accountId === actor.accountId);
  if (had) { had.choice = choice; had.at = new Date(); } else v.ballots.push({ accountId: actor.accountId, name, choice, at: new Date() });
  await v.save();
  await audit({ actorAccountId: actor.accountId, actorDiscordId: actor.discordId, action: had ? 'vote.ballot_changed' : 'vote.ballot_cast', targetId: id });
  revalidatePath('/staff/voting');
}

export async function closeVote(formData: FormData): Promise<void> {
  const actor = await requirePermission(MANAGE);
  const raw = Object.fromEntries(formData);
  const { id } = z.object({ id: oid }).parse(raw);
  await connectDb();
  const v = await Vote.findById(id);
  if (!v || v.status !== 'open') return;
  if (v.type === 'member') {
    const c = z.object({ for: count, against: count, abstain: count }).parse({ for: raw.countFor, against: raw.countAgainst, abstain: raw.countAbstain });
    v.manualCounts = c;
  }
  v.result = decide(v);
  v.status = 'closed';
  v.closedAt = new Date();
  v.closedBy = actor.displayName || actor.username;
  await v.save();
  await audit({ actorAccountId: actor.accountId, actorDiscordId: actor.discordId, action: 'vote.closed', targetId: id, after: { result: v.result, counts: v.manualCounts ?? null, ballots: v.ballots.length } });
  revalidatePath('/staff/voting');
}
