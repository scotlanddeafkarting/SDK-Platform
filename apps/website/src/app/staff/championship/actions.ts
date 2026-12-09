'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { audit } from '@/lib/audit';
import { requirePermission } from '@/lib/auth/session';
import { connectDb } from '@/lib/db';
import { CHAMP_KINDS, CHAMP_LABEL, Championship, Driver, SCORING_POSITIONS, TIE_BREAK_RULE, pointsFor, type RoundResult } from '@/lib/karting';

const PERM = 'championship.manage' as const;
const oid = z.string().refine(isValidObjectId);
const back = (id: string, round?: number) => { revalidatePath('/staff/championship'); return `/staff/championship?id=${id}${round !== undefined ? `&round=${round}` : ''}`; };

export async function createChampionship(formData: FormData): Promise<void> {
  const actor = await requirePermission(PERM);
  const { season, kind } = z.object({ season: z.coerce.number().int().min(2020).max(2100), kind: z.enum(CHAMP_KINDS) }).parse(Object.fromEntries(formData));
  await connectDb();
  if (await Championship.exists({ season, kind })) throw new Error(`${CHAMP_LABEL[kind]} ${season} already exists.`);
  // League: Rounds 1–6 and a Final (SDK format). Duo/Quad: rounds are added when their format is agreed.
  const rounds = kind === 'league'
    ? [...Array.from({ length: 6 }, (_, i) => ({ name: `Round ${i + 1}`, isFinal: false, multiplier: 1 })), { name: 'Final', isFinal: true, multiplier: 1 }]
    : [];
  const c = await Championship.create({ season, kind, name: `${CHAMP_LABEL[kind]} ${season}`, rounds });
  await audit({ actorAccountId: actor.accountId, actorDiscordId: actor.discordId, action: 'championship.created', targetId: String(c._id), after: { season, kind } });
  revalidatePath('/staff/championship');
  redirect(`/staff/championship?id=${String(c._id)}`);
}

export async function savePointsTable(formData: FormData): Promise<void> {
  const actor = await requirePermission(PERM);
  const raw = Object.fromEntries(formData);
  const { id, finalMultiplier } = z.object({ id: oid, finalMultiplier: z.coerce.number().min(0).max(5).optional() }).parse(raw);
  const positions: number[] = [];
  for (let i = 1; i <= SCORING_POSITIONS; i++) {
    const v = String(raw[`p${i}`] ?? '').trim();
    const n = v === '' ? 0 : Number(v);
    if (!Number.isFinite(n) || n < 0 || n > 1000) throw new Error(`Points for position ${i} must be a number.`);
    positions.push(n);
  }
  while (positions.length && positions[positions.length - 1] === 0) positions.pop(); // trailing empty places score 0
  await connectDb();
  const c = await Championship.findById(id);
  if (!c) return;
  const before = c.points.positions;
  c.points = { positions, fastestLap: 0, attendance: 0, tieBreak: TIE_BREAK_RULE };
  if (finalMultiplier !== undefined) for (const r of c.rounds) if (r.isFinal && r.status !== 'published') r.multiplier = finalMultiplier;
  c.markModified('rounds');
  await c.save();
  await audit({ actorAccountId: actor.accountId, actorDiscordId: actor.discordId, action: 'championship.points_changed', targetId: id, before, after: positions, reason: 'Published rounds keep the points they were published with' });
  redirect(back(id));
}

/**
 * Enter results from dropdowns: pos1..pos24 = driver for each finishing position,
 * out1..out10 + outStatus1..10 = drivers who did not finish / start or were disqualified.
 * Saved as a draft; points are only fixed when the round is published.
 */
export async function saveRoundResults(formData: FormData): Promise<void> {
  const actor = await requirePermission(PERM);
  const raw = Object.fromEntries(formData);
  const { id, round } = z.object({ id: oid, round: z.coerce.number().int().min(0) }).parse(raw);
  await connectDb();
  const c = await Championship.findById(id);
  const r = c?.rounds[round];
  if (!c || !r) return;
  if (r.status === 'published') throw new Error('This round is published. Unpublish it first to change results.');
  const known = new Set((await Driver.find({}, { _id: 1 }).lean()).map((d) => String(d._id)));
  const results: RoundResult[] = [];
  const seen = new Set<string>();
  const add = (driverId: string, res: RoundResult) => {
    if (!known.has(driverId)) throw new Error('Unknown driver selected.');
    if (seen.has(driverId)) throw new Error('A driver is selected more than once.');
    seen.add(driverId);
    results.push(res);
  };
  let gap = false;
  for (let i = 1; i <= SCORING_POSITIONS; i++) {
    const v = String(raw[`pos${i}`] ?? '');
    if (!v) { gap = true; continue; }
    if (gap) throw new Error(`Position ${i} is filled but an earlier position is empty.`);
    add(v, { driverId: v, position: i, status: 'finished', fastestLap: false });
  }
  for (let i = 1; i <= 10; i++) {
    const v = String(raw[`out${i}`] ?? '');
    if (!v) continue;
    const st = String(raw[`outStatus${i}`] ?? 'dnf');
    if (!(['dnf', 'dns', 'dsq'] as const).includes(st as 'dnf')) throw new Error('Choose DNF, DNS or DSQ.');
    add(v, { driverId: v, position: null, status: st as RoundResult['status'], fastestLap: false });
  }
  if (!results.length) throw new Error('Choose at least one driver.');
  r.results = results;
  r.status = 'draft';
  c.markModified('rounds');
  await c.save();
  await audit({ actorAccountId: actor.accountId, actorDiscordId: actor.discordId, action: 'championship.results_saved', targetId: id, after: { round: r.name, entries: results.length } });
  redirect(back(id, round));
}

/** Publish fixes each result's points with today's points table, so later table changes never alter it. */
export async function setRoundPublished(formData: FormData): Promise<void> {
  const actor = await requirePermission('results.publish');
  const { id, round, publish } = z.object({ id: oid, round: z.coerce.number().int().min(0), publish: z.enum(['yes', 'no']) }).parse(Object.fromEntries(formData));
  await connectDb();
  const c = await Championship.findById(id);
  const r = c?.rounds[round];
  if (!c || !r) return;
  if (publish === 'yes') {
    if (!r.results.length) throw new Error('Enter results before publishing.');
    if (!c.points.positions.length) throw new Error('Set the points table first.');
    r.results = r.results.map((x) => ({ ...x, points: pointsFor(x, c.points, r.multiplier) }));
    r.status = 'published'; r.publishedAt = new Date();
  } else { r.status = 'draft'; r.publishedAt = null; }
  c.markModified('rounds');
  await c.save();
  await audit({ actorAccountId: actor.accountId, actorDiscordId: actor.discordId, action: publish === 'yes' ? 'championship.round_published' : 'championship.round_unpublished', targetId: id, after: { round: r.name } });
  redirect(back(id, round));
}

export async function setStandingsPublished(formData: FormData): Promise<void> {
  const actor = await requirePermission('results.publish');
  const { id, publish } = z.object({ id: oid, publish: z.enum(['yes', 'no']) }).parse(Object.fromEntries(formData));
  await connectDb();
  await Championship.updateOne({ _id: id }, { $set: { standingsPublished: publish === 'yes' } });
  await audit({ actorAccountId: actor.accountId, actorDiscordId: actor.discordId, action: 'championship.standings_' + (publish === 'yes' ? 'published' : 'hidden'), targetId: id });
  redirect(back(id));
}
