import { NextResponse, type NextRequest } from 'next/server';
import { getCurrentUser } from '@/lib/auth/session';
import { pushTo } from '@/lib/push';

/** Sends a test notification to the signed-in person's own devices only. */
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const origin = req.headers.get('origin');
  if (origin && new URL(origin).host !== req.headers.get('host')) return NextResponse.json({ error: 'Not allowed' }, { status: 403 });
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Sign in first' }, { status: 401 });
  const sent = await pushTo([user.accountId], null, {
    title: 'SDK test',
    body: 'Notifications are working on this device.',
    url: '/portal/notifications',
    tag: 'sdk-test',
  });
  return NextResponse.json({ sent });
}
