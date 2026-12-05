import { NextResponse } from 'next/server';
import { isValidObjectId } from 'mongoose';
import { connectDb } from '@/lib/db';
import { ManagementProfile } from '@/lib/management';

/** Serves a published management profile photo. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isValidObjectId(id)) return new NextResponse('Not found', { status: 404 });
  await connectDb();
  const doc = await ManagementProfile.findOne({ _id: id, published: true }).select('+photo photoType').lean();
  if (!doc?.photo || !doc.photoType) return new NextResponse('Not found', { status: 404 });
  const bytes = Buffer.isBuffer(doc.photo) ? doc.photo : Buffer.from((doc.photo as unknown as { buffer: ArrayBuffer }).buffer);
  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      'Content-Type': doc.photoType,
      'Cache-Control': 'public, max-age=86400',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'",
    },
  });
}
