import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth/session';
import { connectDb } from '@/lib/db';
import { PUSH_TYPES, PushDevice, type PushType } from '@/lib/push';

/**
 * This phone / browser's push notification settings.
 *   GET    ?endpoint=...                         -> { types } (or { types: null } if not set up)
 *   POST   { subscription, types, device }       -> save / update this device
 *   PATCH  { endpoint, types }                   -> change types
 *   DELETE { endpoint }                          -> turn off on this device
 */
export const dynamic = 'force-dynamic';

const endpoint = z.string().url().startsWith('https://').max(1000);
const types = z.array(z.enum(PUSH_TYPES)).max(PUSH_TYPES.length);
const subscribe = z.object({
  subscription: z.object({ endpoint, keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }) }),
  types,
  device: z.string().max(80).default(''),
});

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

async function who(req: NextRequest) {
  const origin = req.headers.get('origin');
  if (origin && new URL(origin).host !== req.headers.get('host')) return null;
  return getCurrentUser();
}

/** Staff alerts only for staff. */
const allowed = (list: PushType[], isStaff: boolean) => [...new Set(list)].filter((t) => t !== 'staff' || isStaff);

export async function GET(req: NextRequest) {
  const user = await who(req);
  if (!user) return fail('Sign in first', 401);
  const ep = endpoint.safeParse(req.nextUrl.searchParams.get('endpoint'));
  if (!ep.success) return NextResponse.json({ types: null });
  await connectDb();
  const d = await PushDevice.findOne({ endpoint: ep.data, accountId: user.accountId }, { types: 1 }).lean();
  return NextResponse.json({ types: d?.types ?? null });
}

export async function POST(req: NextRequest) {
  const user = await who(req);
  if (!user) return fail('Sign in first', 401);
  const p = subscribe.safeParse(await req.json().catch(() => null));
  if (!p.success) return fail('Bad request');
  await connectDb();
  const { subscription, device } = p.data;
  // A phone belongs to whoever signed in on it last (e.g. a shared family phone).
  await PushDevice.updateOne(
    { endpoint: subscription.endpoint },
    { $set: { accountId: user.accountId, keys: subscription.keys, types: allowed(p.data.types, user.isStaff), device } },
    { upsert: true },
  );
  return NextResponse.json({ ok: true });
}

export async function PATCH(req: NextRequest) {
  const user = await who(req);
  if (!user) return fail('Sign in first', 401);
  const p = z.object({ endpoint, types }).safeParse(await req.json().catch(() => null));
  if (!p.success) return fail('Bad request');
  await connectDb();
  const r = await PushDevice.updateOne({ endpoint: p.data.endpoint, accountId: user.accountId }, { $set: { types: allowed(p.data.types, user.isStaff) } });
  return r.matchedCount ? NextResponse.json({ ok: true }) : fail('This device is not set up', 404);
}

export async function DELETE(req: NextRequest) {
  const user = await who(req);
  if (!user) return fail('Sign in first', 401);
  const p = z.object({ endpoint }).safeParse(await req.json().catch(() => null));
  if (!p.success) return fail('Bad request');
  await connectDb();
  await PushDevice.deleteOne({ endpoint: p.data.endpoint, accountId: user.accountId });
  return NextResponse.json({ ok: true });
}
