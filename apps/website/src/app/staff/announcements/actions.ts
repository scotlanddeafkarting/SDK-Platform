'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { after } from 'next/server';
import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { audit } from '@/lib/audit';
import { can, requirePermission } from '@/lib/auth/session';
import { connectDb } from '@/lib/db';
import { claimVideo, deleteVideo, guardianDb } from '@/lib/announcement-media';
import { accountsForAudience, pushTo } from '@/lib/push';
import { ANN_AUDIENCES, ANN_CATEGORIES, Announcement, DISCORD_PINGS, DISCORD_STYLES, type AnnouncementDoc } from '@/lib/announcements';

const PERM = 'announcements.manage' as const;
const bool = z.preprocess((v) => v === 'on' || v === 'true', z.boolean());

type AnnJob = 'announce.post' | 'announce.edit' | 'announce.delete';
const site = () => (process.env.APP_URL ?? 'http://localhost:3000').replace(/\/$/, '');

function refresh() {
  revalidatePath('/staff/announcements');
  revalidatePath('/news');
  revalidatePath('/portal');
  revalidatePath('/portal/notifications');
}

/**
 * Discord posting is done by SDK Guardian (no webhook, no bot token on the website).
 * The website writes a job to `bot_jobs`; Guardian picks it up within a few seconds,
 * re-checks the actor in Discord, posts / edits / deletes in the announcements channel
 * and writes back discordState + discordMessageId. Scheduled posts wait until runAt.
 */
async function queue(type: AnnJob, a: AnnouncementDoc, actor: { discordId: string; displayName?: string; username: string }, runAt = new Date()) {
  const col = (await guardianDb()).collection('bot_jobs'); // Guardian reads jobs from its own database
  const announcementId = String(a._id);
  // A newer instruction replaces any older one still waiting for this announcement.
  await col.updateMany(
    {
      status: 'pending',
      announcementId,
      type: { $in: ['announce.post', 'announce.edit'] },
    },
    { $set: { status: 'cancelled', doneAt: new Date() } },
  );
  await col.insertOne({
    type,
    status: 'pending',
    announcementId,
    messageId: a.discordMessageId ?? null,
    siteUrl: site(),
    actorDiscordId: actor.discordId,
    actorName: (actor.displayName || actor.username).slice(0, 80),
    runAt,
    createdAt: new Date(),
    // What Guardian posts. Copied onto the job because Guardian cannot read the website's database.
    post: {
      title: a.title,
      body: a.body,
      category: a.category,
      audience: a.audience,
      bslVideoFileId: a.bslVideoFileId ?? null,
      bslVideoState: a.bslVideoState ?? 'none',
      discordStyle: a.discordStyle,
      discordPing: a.discordPing,
      discordButton: a.discordButton !== false,
    },
  });
}

const input = z.object({
  title: z.string().trim().min(3).max(150),
  body: z.string().trim().min(5).max(4000),
  category: z.enum(ANN_CATEGORIES),
  audience: z.enum(ANN_AUDIENCES),
  toWebsite: bool,
  toPortal: bool,
  toDiscord: bool,
  featured: bool,
  bslVideoUrl: z
    .string()
    .trim()
    .max(300)
    .optional()
    .transform((v) => v || null)
    .refine((v) => v === null || /^https:\/\//.test(v), 'Video link must start with https://'),
  publishAt: z
    .string()
    .optional()
    .transform((v) => (v ? new Date(v) : null))
    .refine((v) => v === null || !Number.isNaN(v.getTime()), 'Invalid date'),
  discordStyle: z.enum(DISCORD_STYLES).default('embed'),
  discordPing: z.enum(DISCORD_PINGS).default('none'),
  discordButton: bool,
  intent: z.enum(['draft', 'publish', 'schedule']),
});

export async function saveAnnouncement(formData: FormData): Promise<void> {
  const actor = await requirePermission(PERM);
  const raw = Object.fromEntries(formData);
  const id = typeof raw.id === 'string' && isValidObjectId(raw.id) ? raw.id : null;
  const d = input.parse(raw);
  if (d.intent === 'schedule' && (!d.publishAt || d.publishAt.getTime() < Date.now())) throw new Error('Choose a future date and time to schedule.');
  if (d.audience !== 'everyone' && d.toWebsite) d.toWebsite = false; // the public News page is for public announcements only
  if (!d.toWebsite && !d.toPortal && !d.toDiscord) throw new Error('Choose at least one place to send it.');
  // The video was already uploaded in parts by the browser (/api/announcements/video); this is its file id.
  const newVideo = typeof raw.videoUpload === 'string' && isValidObjectId(raw.videoUpload) ? raw.videoUpload : null;
  if (newVideo && d.audience !== 'everyone') throw new Error('A BSL video can only go with a public announcement (the Discord channel is public).');
  if (newVideo && !d.toDiscord) throw new Error('The BSL video is posted to Discord: tick Discord, or remove the video.');
  if (d.discordPing === 'everyone' && !can(actor, 'governance.vote')) throw new Error('Only Trustees can notify @everyone. Choose @SDK Member or Nobody.');
  await connectDb();
  const { intent, ...fields } = d;
  const set = {
    ...fields,
    status: intent === 'draft' ? 'draft' : 'published',
    publishAt: intent === 'schedule' ? d.publishAt : null,
  } as const;
  const doc = id
    ? await Announcement.findByIdAndUpdate(id, { $set: set }, { new: true })
    : await Announcement.create({
        ...set,
        author: actor.displayName || actor.username,
      });
  if (!doc) return;
  // BSL video: a new upload replaces the old one. "Remove" takes it off; Guardian removes it from the Discord post on the next edit.
  // Claim the new video first, so the old one is only deleted once the new one is safely attached.
  const claimed = newVideo ? await claimVideo(newVideo, actor.accountId, String(doc._id)) : null;
  if (newVideo || raw.removeVideo === 'on') {
    await deleteVideo(doc.bslVideoFileId);
    doc.bslVideoFileId = null;
    doc.bslVideoName = null;
    doc.bslVideoState = 'none';
  }
  if (claimed) {
    const v = claimed;
    doc.bslVideoFileId = v.fileId;
    doc.bslVideoName = v.name;
    doc.bslVideoState = 'waiting';
  }
  const live = intent !== 'draft';
  if (live && d.toDiscord) {
    await queue(doc.discordMessageId ? 'announce.edit' : 'announce.post', doc, actor, intent === 'schedule' && d.publishAt ? d.publishAt : new Date());
    doc.discordState = 'pending';
    doc.discordError = null;
  } else if (doc.discordMessageId || doc.discordState === 'pending') {
    await queue('announce.delete', doc, actor); // Discord switched off, or back to draft (also cancels a waiting post)
    doc.discordState = 'none';
    doc.discordMessageId = null; // the job carries the id Guardian deletes
  } else doc.discordState = 'none';
  // Phone notification once, when it goes live now and is in the Member Portal. Scheduled posts don't send one (no timer on Vercel).
  const sendPush = intent === 'publish' && d.toPortal && !doc.pushedAt;
  if (sendPush) doc.pushedAt = new Date();
  await doc.save();
  if (sendPush) {
    const audience = d.audience;
    const body = audience === 'everyone' ? d.title : 'A new announcement is in the Member Portal.'; // members / staff titles stay off the lock screen
    after(async () =>
      pushTo(await accountsForAudience(audience), 'announcements', { title: 'SDK announcement', body, url: '/portal/notifications', tag: 'sdk-announcement' }),
    );
  }
  await audit({
    actorAccountId: actor.accountId,
    actorDiscordId: actor.discordId,
    action: `announcement.${intent === 'draft' ? 'draft_saved' : intent === 'schedule' ? 'scheduled' : 'published'}`,
    targetId: String(doc._id),
    after: { title: d.title, audience: d.audience, discord: d.toDiscord },
  });
  refresh();
  redirect(`/staff/announcements?id=${String(doc._id)}&saved=${intent}`);
}

export async function unpublishAnnouncement(formData: FormData): Promise<void> {
  const actor = await requirePermission(PERM);
  const { id } = z.object({ id: z.string().refine(isValidObjectId) }).parse(Object.fromEntries(formData));
  await connectDb();
  const doc = await Announcement.findById(id);
  if (!doc) return;
  if (doc.discordMessageId || doc.discordState === 'pending') await queue('announce.delete', doc, actor);
  doc.status = 'draft';
  doc.publishAt = null;
  doc.discordMessageId = null;
  doc.discordState = 'none';
  await doc.save();
  await audit({
    actorAccountId: actor.accountId,
    actorDiscordId: actor.discordId,
    action: 'announcement.unpublished',
    targetId: id,
    reason: doc.title,
  });
  refresh();
}

export async function deleteAnnouncement(formData: FormData): Promise<void> {
  const actor = await requirePermission(PERM);
  const { id } = z.object({ id: z.string().refine(isValidObjectId) }).parse(Object.fromEntries(formData));
  await connectDb();
  const doc = await Announcement.findByIdAndDelete(id).lean();
  if (doc) {
    await deleteVideo(doc.bslVideoFileId);
    if (doc.discordMessageId || doc.discordState === 'pending') await queue('announce.delete', doc, actor);
    await audit({
      actorAccountId: actor.accountId,
      actorDiscordId: actor.discordId,
      action: 'announcement.deleted',
      targetId: id,
      before: doc.title,
    });
  }
  refresh();
  redirect('/staff/announcements');
}
