import 'server-only';
import { guardianDb } from './announcement-media';
import { Announcement } from './announcements';

interface JobRow {
  announcementId: string;
  type: string;
  status: 'done' | 'failed';
  error?: string;
  result?: { messageId: string | null; videoPosted: boolean };
  doneAt: Date;
}

/**
 * Copies SDK Guardian's results (written on its bot_jobs) onto announcements still marked "Discord waiting".
 * Called when the Announcements page opens, so the status is right without Guardian touching the website's database.
 */
export async function syncDiscordStates(): Promise<void> {
  const waiting = await Announcement.find({ discordState: 'pending' }, { _id: 1 }).lean();
  if (waiting.length === 0) return;
  const ids = waiting.map((a) => String(a._id));
  const jobs = await (
    await guardianDb()
  )
    .collection<JobRow>('bot_jobs')
    .find({ announcementId: { $in: ids }, type: { $in: ['announce.post', 'announce.edit'] }, status: { $in: ['done', 'failed'] } })
    .sort({ doneAt: -1 })
    .toArray();
  const latest = new Map<string, JobRow>();
  for (const j of jobs) if (!latest.has(j.announcementId)) latest.set(j.announcementId, j);
  for (const [id, j] of latest) {
    if (j.status === 'failed') {
      await Announcement.updateOne(
        { _id: id, discordState: 'pending' },
        { $set: { discordState: 'failed', discordError: (j.error ?? 'Unknown error').slice(0, 300) } },
      );
      continue;
    }
    await Announcement.updateOne(
      { _id: id, discordState: 'pending' },
      {
        $set: {
          discordState: 'posted',
          discordError: null,
          discordMessageId: j.result?.messageId ?? null,
          ...(j.result?.videoPosted ? { bslVideoFileId: null, bslVideoState: 'posted' } : {}),
        },
      },
    );
  }
}
