import { isValidObjectId } from 'mongoose';
import { NextResponse } from 'next/server';
import { can, getCurrentUser } from '@/lib/auth/session';
import { connectDb } from '@/lib/db';
import { EventSignature } from '@/lib/event-booking';

/** Parent / guardian signature for a junior's event booking. Safeguarding Officer only. */
export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: { params: Promise<{ eventId: string; key: string }> }) {
  const user = await getCurrentUser();
  if (!user || !can(user, 'safeguarding.manage')) return new NextResponse('Not allowed', { status: 403 });
  const { eventId, key } = await params;
  if (!isValidObjectId(eventId)) return new NextResponse('Not found', { status: 404 });
  await connectDb();
  const sig = await EventSignature.findOne({ eventId, regKey: decodeURIComponent(key) })
    .select('+data')
    .sort({ createdAt: -1 })
    .lean();
  if (!sig) return new NextResponse('Not found', { status: 404 });
  return new NextResponse(new Uint8Array(sig.data), { headers: { 'content-type': 'image/png', 'cache-control': 'private, no-store' } });
}
