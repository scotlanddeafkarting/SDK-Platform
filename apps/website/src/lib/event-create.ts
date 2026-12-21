import 'server-only';
import { z } from 'zod';
import { audit } from './audit';
import { can, type CurrentUser } from './auth/session';
import { connectDb } from './db';
import { payCodeFor } from './event-booking';
import { parsePence } from './finance/money';
import { EVENT_TYPES, KartEvent, PAY_METHODS } from './karting';
import { Account } from './models';
import { accountsWithPermission, pushTo } from './push';

/**
 * Creating events: one set of rules for the staff page, the Member Portal and Discord (/event create).
 *  - Staff (anyone above SDK Member) → Draft; they publish it when ready. They may choose SDK bank transfer.
 *  - Active adult members (18+) → "Awaiting approval"; the Fixture & Event Officer checks and publishes.
 *    Members can only choose "Pay the circuit yourself": SDK takes no money for their events.
 */
export const eventInput = z.object({
  name: z.string().trim().min(2).max(120),
  type: z.enum(EVENT_TYPES),
  circuit: z.string().trim().min(2).max(120),
  startsAt: z
    .string()
    .min(10)
    .transform((v) => new Date(v))
    .refine((v) => !Number.isNaN(v.getTime()), 'Invalid date'),
  capacity: z.coerce.number().int().min(1).max(500),
  fee: z.string().trim().optional(),
  payMethod: z.enum(PAY_METHODS).default('circuit'),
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
});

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
  const feePence = d.fee ? parsePence(d.fee) : null;
  if (d.fee && feePence === null) throw new Error('Enter the fee as a number, e.g. 25 or 25.00');
  // SDK bank transfer only for staff events (the Treasurer then pays the circuit).
  const payMethod = staff ? d.payMethod : 'circuit';
  if (payMethod === 'circuit' && (feePence ?? 0) > 0 && !d.payInfo) throw new Error('Add how people pay the circuit (booking link or "pay on the day").');
  await connectDb();
  const { fee: _f, ...rest } = d;
  const ev = await KartEvent.create({
    ...rest,
    payMethod,
    feePence,
    payCode: payCodeFor(rest),
    status: staff ? 'draft' : 'awaiting_approval',
    createdBy: { accountId: u.accountId, name: u.displayName || u.username, staff },
  });
  const id = String(ev._id);
  await audit({
    actorAccountId: u.accountId,
    actorDiscordId: u.discordId,
    action: 'event.created',
    targetId: id,
    after: { name: d.name, startsAt: d.startsAt, payMethod, byMember: !staff },
  });
  if (!staff)
    await pushTo(await accountsWithPermission(['events.publish']), 'staff', {
      title: 'SDK staff',
      body: `New member event to check: ${d.name}`,
      url: `/staff/events?id=${id}`,
      tag: 'sdk-event-approval',
    }).catch(() => undefined);
  return id;
}
