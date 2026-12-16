import { NextResponse, type NextRequest } from 'next/server';
import { can, getCurrentUser } from '@/lib/auth/session';
import { connectDb } from '@/lib/db';
import { MembershipSignature } from '@/lib/membership/models';

export const dynamic = 'force-dynamic';

/** Guardian signature / signed consent page. Membership Officer or Safeguarding Officer only. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[a-f\d]{24}$/i.test(id)) return new NextResponse('Not found', { status: 404 });
  const user = await getCurrentUser();
  if (!user || !(can(user, 'members.approve') || can(user, 'safeguarding.manage'))) return new NextResponse('Not allowed', { status: 403 });
  await connectDb();
  const sig = await MembershipSignature.findById(id).select('+data');
  if (!sig) return new NextResponse('Not found', { status: 404 });
  const body = new Uint8Array(sig.data.length); body.set(sig.data);
  return new NextResponse(body.buffer, { headers: { 'Content-Type': sig.contentType, 'Content-Disposition': 'inline', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox" } });
}
