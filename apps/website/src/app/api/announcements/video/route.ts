import { NextResponse, type NextRequest } from 'next/server';
import { can, getCurrentUser } from '@/lib/auth/session';
import { finishUpload, PART_BYTES, savePart, startUpload } from '@/lib/announcement-media';

/**
 * BSL video upload in parts (Vercel limits each request body to 4.5 MB).
 *   POST { size, name }          -> { uploadId }
 *   PUT  ?id=<uploadId>&n=<part> (raw bytes, max PART_BYTES)
 *   POST ?id=<uploadId>&finish=1 -> { fileId, name, size }
 * The returned fileId is sent with the announcement form and claimed when it is saved.
 */
export const dynamic = 'force-dynamic';

const fail = (message: string, status = 400) => NextResponse.json({ error: message }, { status });

async function staff(req: NextRequest) {
  const origin = req.headers.get('origin');
  if (origin && new URL(origin).host !== req.headers.get('host')) return null;
  const user = await getCurrentUser();
  return user && can(user, 'announcements.manage') ? user : null;
}

export async function POST(req: NextRequest) {
  const user = await staff(req);
  if (!user) return fail('Not allowed', 403);
  const id = req.nextUrl.searchParams.get('id');
  try {
    if (id && req.nextUrl.searchParams.get('finish') === '1') return NextResponse.json(await finishUpload(user.accountId, id));
    const body = (await req.json().catch(() => null)) as { size?: unknown; name?: unknown } | null;
    const uploadId = await startUpload(user.accountId, Number(body?.size), typeof body?.name === 'string' ? body.name : 'BSL video');
    return NextResponse.json({ uploadId, partBytes: PART_BYTES });
  } catch (e) {
    return fail(e instanceof Error ? e.message : 'Upload failed');
  }
}

export async function PUT(req: NextRequest) {
  const user = await staff(req);
  if (!user) return fail('Not allowed', 403);
  const id = req.nextUrl.searchParams.get('id') ?? '';
  const n = Number(req.nextUrl.searchParams.get('n'));
  if (Number(req.headers.get('content-length') ?? 0) > PART_BYTES) return fail('Upload part too big', 413);
  try {
    const data = Buffer.from(await req.arrayBuffer());
    if (data.length > PART_BYTES) return fail('Upload part too big', 413);
    await savePart(user.accountId, id, n, data);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return fail(e instanceof Error ? e.message : 'Upload failed');
  }
}
