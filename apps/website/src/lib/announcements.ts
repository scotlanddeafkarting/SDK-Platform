import 'server-only';
import mongoose, { Schema, type Model, type Types } from 'mongoose';
import type { CurrentUser } from './auth/session';

/** Announcements: written once, shown on the website News page, the Member Portal and (optionally) Discord. */
import {
  ANN_AUDIENCES,
  ANN_CATEGORIES,
  DISCORD_PINGS,
  DISCORD_STYLES,
  type AnnAudience,
  type AnnCategory,
  type DiscordPing,
  type DiscordState,
  type DiscordStyle,
} from './announcements-shared';
export * from './announcements-shared';

export interface AnnouncementDoc {
  _id: Types.ObjectId;
  title: string;
  body: string;
  category: AnnCategory;
  audience: AnnAudience;
  toWebsite: boolean; // public News page (audience "everyone" only)
  toPortal: boolean;
  toDiscord: boolean;
  bslVideoUrl?: string | null;
  bslVideoFileId?: string | null; // waiting in GridFS for Guardian
  bslVideoName?: string | null;
  bslVideoState: 'none' | 'waiting' | 'posted';
  pushedAt?: Date | null; // phone notification sent (only once per announcement)
  status: 'draft' | 'published';
  publishAt?: Date | null; // set = scheduled until this time
  featured: boolean;
  author: string;
  discordMessageId?: string | null;
  discordStyle: DiscordStyle;
  discordPing: DiscordPing;
  discordButton: boolean; // 'Read on the SDK website' button under the Discord post
  discordState: DiscordState;
  discordError?: string | null;
  createdAt: Date;
  updatedAt: Date;
}
const schema = new Schema<AnnouncementDoc>(
  {
    title: { type: String, required: true, maxlength: 150 },
    body: { type: String, required: true, maxlength: 8000 },
    category: { type: String, enum: ANN_CATEGORIES, default: 'Announcements' },
    audience: { type: String, enum: ANN_AUDIENCES, default: 'everyone' },
    toWebsite: { type: Boolean, default: true },
    toPortal: { type: Boolean, default: true },
    toDiscord: { type: Boolean, default: false },
    bslVideoUrl: { type: String, maxlength: 300, default: null },
    bslVideoFileId: { type: String, maxlength: 32, default: null },
    bslVideoName: { type: String, maxlength: 120, default: null },
    bslVideoState: { type: String, enum: ['none', 'waiting', 'posted'], default: 'none' },
    pushedAt: { type: Date, default: null },
    status: {
      type: String,
      enum: ['draft', 'published'],
      default: 'draft',
      index: true,
    },
    publishAt: { type: Date, default: null },
    featured: { type: Boolean, default: false },
    author: { type: String, required: true, maxlength: 80 },
    discordMessageId: { type: String, maxlength: 32, default: null },
    discordStyle: { type: String, enum: DISCORD_STYLES, default: 'embed' },
    discordPing: { type: String, enum: DISCORD_PINGS, default: 'none' },
    discordButton: { type: Boolean, default: true },
    discordState: {
      type: String,
      enum: ['none', 'pending', 'posted', 'failed'],
      default: 'none',
    },
    discordError: { type: String, maxlength: 300, default: null },
  },
  { timestamps: true, collection: 'announcements' },
);
export const Announcement: Model<AnnouncementDoc> =
  (mongoose.models.Announcement as Model<AnnouncementDoc> | undefined) ?? mongoose.model<AnnouncementDoc>('Announcement', schema);

/** Published and past its scheduled time. */
const liveFilter = () => ({
  status: 'published' as const,
  $or: [{ publishAt: null }, { publishAt: { $lte: new Date() } }],
});
export const shownAt = (a: Pick<AnnouncementDoc, 'publishAt' | 'createdAt'>) => a.publishAt ?? a.createdAt;

/** Public News page: everyone + website. */
export async function publicNews() {
  return Announcement.find({
    ...liveFilter(),
    audience: 'everyone',
    toWebsite: true,
  })
    .sort({ publishAt: -1, createdAt: -1 })
    .limit(100)
    .lean();
}

/** Member Portal: what this person may see. */
export async function portalAnnouncements(user: CurrentUser, limit = 20) {
  const aud: AnnAudience[] = ['everyone'];
  if (user.membershipStatus === 'active' || user.isStaff) aud.push('members');
  if (user.isStaff) aud.push('staff');
  return Announcement.find({
    ...liveFilter(),
    toPortal: true,
    audience: { $in: aud },
  })
    .sort({ publishAt: -1, createdAt: -1 })
    .limit(limit)
    .lean();
}
