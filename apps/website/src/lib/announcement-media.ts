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

/**
 * Chunked upload. Vercel refuses any request body over 4.5 MB, so the browser sends the video
 * in parts of PART_BYTES, which are joined here and written to GridFS.
 * Upload sessions and parts live in Guardian's database and are removed when finished or after an hour.
 */
export const PART_BYTES = 3 * 1024 * 1024;
const SESSIONS = 'video_uploads';
const PARTS = 'video_upload_parts';

interface UploadSession {
  _id: mongoose.Types.ObjectId;
  accountId: string;
  size: number;
  name: string;
  createdAt: Date;
}

export async function cleanUp() {
  const db = await guardianDb();
  const hourAgo = new Date(Date.now() - 60 * 60 * 1000);
  const old = await db
    .collection<UploadSession>(SESSIONS)
    .find({ createdAt: { $lt: hourAgo } }, { projection: { _id: 1 } })
    .toArray();
  if (old.length) {
    const ids = old.map((o) => o._id);
    await db.collection(PARTS).deleteMany({ uploadId: { $in: ids } });
    await db.collection(SESSIONS).deleteMany({ _id: { $in: ids } });
  }
  // Uploaded but never saved with an announcement (page closed before saving).
  const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const b = await bucket();
  for await (const f of b.find({ 'metadata.pending': true, uploadDate: { $lt: dayAgo } })) await b.delete(f._id).catch(() => undefined);
}

async function session(accountId: string, uploadId: string) {
  if (!mongoose.isValidObjectId(uploadId)) throw new Error('Upload not found. Choose the video again.');
  const s = await (await guardianDb()).collection<UploadSession>(SESSIONS).findOne({ _id: new mongoose.Types.ObjectId(uploadId), accountId });
  if (!s) throw new Error('Upload not found or expired. Choose the video again.');
  return s;
}

const partCount = (size: number) => Math.ceil(size / PART_BYTES);

export async function startUpload(accountId: string, size: number, name: string): Promise<string> {
  if (!Number.isInteger(size) || size <= 0) throw new Error('The video file is empty.');
  if (size > MAX_VIDEO_BYTES) throw new Error('The BSL video must be 10 MB or smaller (Discord limit). Trim or compress it, then try again.');
  await cleanUp();
  const _id = new mongoose.Types.ObjectId();
  await (await guardianDb()).collection<UploadSession>(SESSIONS).insertOne({ _id, accountId, size, name: String(name).slice(0, 120), createdAt: new Date() });
  return String(_id);
}

export async function savePart(accountId: string, uploadId: string, n: number, data: Buffer): Promise<void> {
  const s = await session(accountId, uploadId);
  const count = partCount(s.size);
  if (!Number.isInteger(n) || n < 0 || n >= count) throw new Error('Bad upload part.');
  const expected = n < count - 1 ? PART_BYTES : s.size - PART_BYTES * (count - 1);
  if (data.length !== expected) throw new Error('Upload part is the wrong size. Try again.');
  await (
    await guardianDb()
  )
    .collection(PARTS)
    .updateOne({ uploadId: s._id, n }, { $set: { uploadId: s._id, n, data: new mongoose.mongo.Binary(data) } }, { upsert: true });
}

/** Joins the parts, checks it really is a video, and stores it in GridFS as "pending" until an announcement is saved with it. */
export async function finishUpload(accountId: string, uploadId: string): Promise<{ fileId: string; name: string; size: number }> {
  const s = await session(accountId, uploadId);
  const db = await guardianDb();
  const parts = await db.collection<{ n: number; data: mongoose.mongo.Binary }>(PARTS).find({ uploadId: s._id }).sort({ n: 1 }).toArray();
  if (parts.length !== partCount(s.size) || parts.some((p, i) => p.n !== i)) throw new Error('Part of the video is missing. Try again.');
  const data = Buffer.concat(parts.map((p) => Buffer.from(p.data.buffer)));
  await db.collection(PARTS).deleteMany({ uploadId: s._id });
  await db.collection(SESSIONS).deleteOne({ _id: s._id });
  if (data.length !== s.size) throw new Error('The video did not upload completely. Try again.');
  const kind = videoType(data);
  if (!kind) throw new Error('The BSL video must be an MP4, MOV or WebM file.');
  const id = new mongoose.Types.ObjectId();
  const b = await bucket();
  await new Promise<void>((resolve, reject) => {
    const up = b.openUploadStreamWithId(id, `SDK-BSL.${kind.ext}`, {
      metadata: { uploadedBy: accountId, pending: true, contentType: kind.type, originalName: s.name },
    });
    up.once('finish', () => resolve()).once('error', reject);
    up.end(data);
  });
  return { fileId: String(id), name: s.name, size: data.length };
}

/** Attaches an uploaded video to an announcement. Only the person who uploaded it, and only once. */
export async function claimVideo(fileId: string, accountId: string, announcementId: string): Promise<{ fileId: string; name: string }> {
  if (!mongoose.isValidObjectId(fileId)) throw new Error('Video not found. Choose it again.');
  const files = (await guardianDb()).collection<{ _id: mongoose.Types.ObjectId; metadata?: { originalName?: string } }>(`${BUCKET}.files`);
  const f = await files.findOneAndUpdate(
    { _id: new mongoose.Types.ObjectId(fileId), 'metadata.uploadedBy': accountId, 'metadata.pending': true },
    { $set: { 'metadata.announcementId': announcementId }, $unset: { 'metadata.pending': '' } },
    { returnDocument: 'after' },
  );
  if (!f) throw new Error('Video not found or already used. Choose it again.');
  return { fileId, name: f.metadata?.originalName ?? 'BSL video' };
}

export async function deleteVideo(fileId?: string | null): Promise<void> {
  if (!fileId || !mongoose.isValidObjectId(fileId)) return;
  await (await bucket()).delete(new mongoose.Types.ObjectId(fileId)).catch(() => undefined); // already gone is fine
}

/**
 * Daily sweep of stored BSL videos (older than 1 day). A video is kept only while an announcement
 * still needs it: attached and not yet posted to Discord (drafts and scheduled posts keep theirs).
 * Deleted: uploads never saved, videos of deleted announcements, replaced videos, and copies
 * left behind after posting. Returns how many were deleted and the space freed.
 */
export async function sweepVideos(isNeeded: (fileId: string) => Promise<boolean>): Promise<{ deleted: number; freedMb: number }> {
  await cleanUp();
  const b = await bucket();
  const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
  let deleted = 0;
  let bytes = 0;
  for await (const f of b.find({ uploadDate: { $lt: dayAgo } })) {
    if (await isNeeded(String(f._id))) continue;
    await b.delete(f._id).catch(() => undefined);
    deleted++;
    bytes += f.length;
  }
  return { deleted, freedMb: Math.round((bytes / 1048576) * 10) / 10 };
}
