import { NextResponse } from 'next/server';
import { isValidObjectId } from 'mongoose';
import { getCurrentUser } from '@/lib/auth/session';
import { connectDb } from '@/lib/db';
import { DocFile, SdkDocument, canSee, latest } from '@/lib/documents';

/** Download a document PDF (latest version, or ?v=N). Visibility is checked on the server. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isValidObjectId(id)) return new NextResponse('Not found', { status: 404 });
  await connectDb();
  const doc = await SdkDocument.findById(id).lean();
  const user = await getCurrentUser();
  if (!doc || !canSee(doc, user)) return new NextResponse('Not found', { status: 404 });
  const vParam = Number.parseInt(new URL(req.url).searchParams.get('v') ?? '', 10);
  const ver = Number.isInteger(vParam) && user?.permissions.includes('documents.manage') ? doc.versions.find((x) => x.v === vParam) : latest(doc);
  if (!ver) return new NextResponse('Not found', { status: 404 });
  const file = await DocFile.findById(ver.fileId).lean();
  if (!file) return new NextResponse('Not found', { status: 404 });
  const bytes = Buffer.isBuffer(file.data) ? file.data : Buffer.from((file.data as unknown as { buffer: ArrayBuffer }).buffer);
  const name = `${doc.title.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') || 'document'}-v${ver.v}.pdf`;
  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${name}"`,
      'Cache-Control': doc.visibility === 'everyone' && doc.status === 'approved' ? 'public, max-age=3600' : 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; plugin-types application/pdf",
    },
  });
}
