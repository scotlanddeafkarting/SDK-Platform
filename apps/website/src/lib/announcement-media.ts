import 'server-only';
import mongoose from 'mongoose';
import { connectDb } from './db';

/**
 * BSL video for an announcement, waiting to be uploaded to Discord by SDK Guardian.
 * Stored in GridFS (bucket "announcement_media") in Guardian's database, only until Guardian has posted it;
 * Guardian then deletes it.
 */
export const MAX_VIDEO_BYTES = 10 * 1024 * 1024; // Discord's limit on a server without boosts
const BUCKET = 'announcement_media';

/** SDK Guardian's database (same cluster). Announcement jobs and videos go here so Guardian can read them. */
export async function guardianDb() {
  const db = (await connectDb()).connection.useDb(process.env.GUARDIAN_DB_NAME?.trim() || 'sdk-guardian', { useCache: true }).db;
  if (!db) throw new Error('Database not connected');
  return db;
}

async function bucket() {
  return new mongoose.mongo.GridFSBucket(await guardianDb(), { bucketName: BUCKET });
}

/** Checks the real file content (not the name): MP4 / MOV ("ftyp") or WebM. */
function videoType(head: Buffer): { ext: 'mp4' | 'mov' | 'webm'; type: string } | null {
  if (head.length >= 12 && head.subarray(4, 8).toString('latin1') === 'ftyp') {
    const brand = head.subarray(8, 12).toString('latin1');
    return brand.startsWith('qt') ? { ext: 'mov', type: 'video/quicktime' } : { ext: 'mp4', type: 'video/mp4' };
  }
  if (head.length >= 4 && head.readUInt32BE(0) === 0x1a45dfa3) return { ext: 'webm', type: 'video/webm' };
  return null;
}

export async function saveVideo(file: File, announcementId: string): Promise<{ fileId: string; name: string; size: number }> {
  if (file.size === 0) throw new Error('The video file is empty.');
  if (file.size > MAX_VIDEO_BYTES) throw new Error('The BSL video must be 10 MB or smaller (Discord limit). Trim or compress it, then try again.');
  const data = Buffer.from(await file.arrayBuffer());
  const kind = videoType(data);
  if (!kind) throw new Error('The BSL video must be an MP4, MOV or WebM file.');
  const name = `SDK-BSL.${kind.ext}`;
  const id = new mongoose.Types.ObjectId();
  const b = await bucket();
  await new Promise<void>((resolve, reject) => {
    const up = b.openUploadStreamWithId(id, name, { metadata: { announcementId, contentType: kind.type, originalName: file.name.slice(0, 120) } });
    up.once('finish', () => resolve()).once('error', reject);
    up.end(data);
  });
  return { fileId: String(id), name: file.name.slice(0, 120), size: data.length };
}

export async function deleteVideo(fileId?: string | null): Promise<void> {
  if (!fileId || !mongoose.isValidObjectId(fileId)) return;
  await (await bucket()).delete(new mongoose.Types.ObjectId(fileId)).catch(() => undefined); // already gone is fine
}
