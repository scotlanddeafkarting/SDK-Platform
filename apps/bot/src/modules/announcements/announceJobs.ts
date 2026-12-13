/**
 * Website → Guardian jobs for Announcements (same pattern as the report jobs).
 * Staff → Announcements on the website writes a job to `bot_jobs` in Guardian's database, carrying the
 * announcement itself (job.post). Guardian posts, edits or deletes the message in the announcements
 * channel (guild.json: sdkInformation.announcement) and writes the outcome on the job (job.result);
 * the website reads it back. A BSL video waits in Guardian's GridFS ("announcement_media") until posted.
 *
 * Jobs: announce.post · announce.edit · announce.delete. Scheduled posts wait until runAt.
 * Members-only and staff announcements are never posted in full: only a link to the Member Portal.
 */
import {
  ActionRowBuilder,
  AttachmentBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  type GuildTextBasedChannel,
  type MessageCreateOptions,
} from 'discord.js';
import path from 'node:path';
import mongoose from 'mongoose';
import { COLOURS } from '../../config/constants.js';
import { findChannel } from '../../config/guild.js';
import { ASSETS_DIR } from '../../config/paths.js';
import { getPermissionLevel, PermissionLevel } from '../../core/permissions/levels.js';
import { toMemberIdentity } from '../../core/permissions/guard.js';
import type { BotContext } from '../../core/types/BotContext.js';

const POLL_MS = 5000;
const JOB_TYPES = ['announce.post', 'announce.edit', 'announce.delete'] as const;
type JobType = (typeof JOB_TYPES)[number];

interface AnnounceJob {
  _id: mongoose.Types.ObjectId;
  type: JobType;
  status: 'pending' | 'running' | 'done' | 'failed' | 'cancelled';
  announcementId: string;
  messageId: string | null;
  siteUrl: string;
  actorDiscordId: string;
  actorName: string;
  runAt: Date;
  post?: AnnouncementRecord;
}

interface JobResult {
  messageId: string | null;
  videoPosted: boolean;
}

interface AnnouncementRecord {
  title: string;
  body: string;
  category: string;
  audience: 'everyone' | 'members' | 'staff';
  bslVideoFileId?: string | null;
  bslVideoState?: 'none' | 'waiting' | 'posted';
  discordStyle?: 'embed' | 'plain';
  discordPing?: 'none' | 'members' | 'everyone';
  discordButton?: boolean;
}

const db = (): mongoose.mongo.Db | undefined => mongoose.connection.db;
const jobs = () => db()?.collection<AnnounceJob>('bot_jobs');

const cut = (text: string, max: number): string =>
  text.length > max ? `${text.slice(0, max - 1)}…` : text;
const isHttps = (url: string): boolean => /^https:\/\/[^\s]+$/.test(url);

/** The BSL video uploaded on the website, waiting in GridFS ("announcement_media"). */
async function loadVideo(fileId: string): Promise<AttachmentBuilder | null> {
  const database = db();
  if (!database || !mongoose.isValidObjectId(fileId)) return null;
  const bucket = new mongoose.mongo.GridFSBucket(database, { bucketName: 'announcement_media' });
  const id = new mongoose.Types.ObjectId(fileId);
  const info = await bucket.find({ _id: id }).next();
  if (!info) return null;
  const chunks: Buffer[] = [];
  for await (const chunk of bucket.openDownloadStream(id)) chunks.push(chunk as Buffer);
  return new AttachmentBuilder(Buffer.concat(chunks), {
    name: info.filename,
    description: 'BSL version of this announcement',
  });
}

/** After Discord has the video, the stored copy is deleted to keep the database small. */
async function deleteStoredVideo(fileId: string): Promise<void> {
  const database = db();
  if (!database || !mongoose.isValidObjectId(fileId)) return;
  await new mongoose.mongo.GridFSBucket(database, { bucketName: 'announcement_media' })
    .delete(new mongoose.Types.ObjectId(fileId))
    .catch(() => undefined);
}

const tooBig = (error: unknown): boolean =>
  error instanceof Error && /entity too large|40005|too large/i.test(error.message);

/** SDK secondary logo, sent with the post (works before the website is online). */
const LOGO_NAME = 'sdk-logo.png';
const logoFile = (): AttachmentBuilder =>
  new AttachmentBuilder(path.join(ASSETS_DIR, 'branding', 'sdk-logo-secondary.png'), {
    name: LOGO_NAME,
  });

async function announcementChannel(ctx: BotContext): Promise<GuildTextBasedChannel> {
  const id = findChannel(ctx.guild, 'announcement');
  if (id === '')
    throw new Error('No announcements channel in guild.json (sdkInformation.announcement).');
  const channel = await ctx.client.channels.fetch(id).catch(() => null);
  if (channel === null || !channel.isTextBased() || channel.isDMBased()) {
    throw new Error('The announcements channel could not be found, or Guardian cannot see it.');
  }
  return channel;
}

/** Build the Discord message. Pings are only added on a new post, never on edits. */
function buildMessage(
  ctx: BotContext,
  a: AnnouncementRecord,
  job: AnnounceJob,
  allowEveryone: boolean,
  withPing: boolean,
): MessageCreateOptions {
  const site = job.siteUrl.replace(/\/$/, '');
  const isPublic = a.audience === 'everyone';
  const link = isPublic ? `${site}/news` : `${site}/portal`;
  const text = isPublic
    ? a.body // Discord shows **bold** itself
    : `A new ${a.audience === 'staff' ? 'staff' : 'members-only'} announcement is in the Member Portal. Sign in to read it.`;

  const ping = withPing ? (a.discordPing ?? 'none') : 'none';
  const mention =
    ping === 'everyone' && allowEveryone
      ? '@everyone'
      : ping !== 'none' && ctx.guild.roles.sdkMember
        ? `<@&${ctx.guild.roles.sdkMember}>`
        : '';
  const allowedMentions =
    mention === '@everyone'
      ? { parse: ['everyone' as const] }
      : mention !== ''
        ? { roles: [ctx.guild.roles.sdkMember] }
        : { parse: [] };

  const showButton = a.discordButton !== false; // older announcements have no setting: show it
  const components =
    showButton && isHttps(link)
      ? [
          new ActionRowBuilder<ButtonBuilder>().addComponents(
            new ButtonBuilder()
              .setStyle(ButtonStyle.Link)
              .setURL(link)
              .setLabel(isPublic ? 'Read on the SDK website' : 'Read in the Member Portal'),
          ),
        ]
      : [];

  // Link as text when the button cannot be shown, and always for members-only / staff (it is the only way in).
  const linkLine =
    (showButton && components.length === 0) || (!showButton && !isPublic) ? `\n\n${link}` : '';

  if (a.discordStyle === 'plain') {
    const bsl =
      isPublic && (a.bslVideoState ?? 'none') !== 'none' ? '\n\n🤟 BSL version below' : '';
    return {
      content: cut(
        `${mention ? `${mention}\n` : ''}**${a.title}**\n${text}${bsl}${linkLine}`,
        2000,
      ),
      components,
      allowedMentions,
    };
  }

  const embed = new EmbedBuilder()
    .setColor(COLOURS.brand)
    .setAuthor({
      name: `Scotland Deaf Karting · ${a.category}`,
      iconURL: `attachment://${LOGO_NAME}`,
    })
    .setThumbnail(`attachment://${LOGO_NAME}`)
    .setTitle(cut(a.title, 256))
    .setDescription(cut(text, 3800) + linkLine)
    .setFooter({ text: 'Drive • Communicate • Belong' })
    .setTimestamp(new Date());
  if (isPublic && a.bslVideoState !== 'none' && a.bslVideoState !== undefined)
    embed.addFields({ name: '🤟 BSL version', value: 'Press play on the video below.' });
  return { ...(mention ? { content: mention } : {}), embeds: [embed], components, allowedMentions };
}

async function runJob(ctx: BotContext, job: AnnounceJob): Promise<JobResult> {
  const guild = await ctx.client.guilds.fetch(ctx.guild.guildId);
  const member = await guild.members.fetch(job.actorDiscordId).catch(() => null);
  const level = member
    ? getPermissionLevel(toMemberIdentity(member), ctx.guild.roles)
    : PermissionLevel.Everyone;
  if (level < PermissionLevel.Volunteer)
    throw new Error('Not allowed: the person posting must be SDK staff in Discord.');
  const channel = await announcementChannel(ctx);

  if (job.type === 'announce.delete') {
    if (job.messageId) {
      const msg = await channel.messages.fetch(job.messageId).catch(() => null);
      if (msg) await msg.delete();
    }
    return { messageId: null, videoPosted: false };
  }

  const a = job.post;
  if (!a) throw new Error('The job has no announcement content.');
  const allowEveryone = level >= PermissionLevel.Trustee;

  // A BSL video goes only with public announcements (the channel is public).
  const fileId =
    a.audience === 'everyone' && a.bslVideoState === 'waiting' ? a.bslVideoFileId : null;
  const video = fileId ? await loadVideo(fileId) : null;
  const files = video ? [video] : [];

  try {
    if (job.type === 'announce.edit' && job.messageId) {
      const msg = await channel.messages.fetch(job.messageId).catch(() => null);
      if (msg) {
        const { content, embeds, components } = buildMessage(ctx, a, job, allowEveryone, false);
        const isEmbed = a.discordStyle !== 'plain';
        // Keep the logo (embed only) and the posted video unless it was replaced or removed.
        const keep = msg.attachments.filter((file) =>
          file.name === LOGO_NAME ? isEmbed : !video && a.bslVideoState !== 'none',
        );
        const hasLogo = keep.some((file) => file.name === LOGO_NAME);
        await msg.edit({
          content: content ?? null,
          embeds: embeds ?? [],
          components: components ?? [],
          allowedMentions: { parse: [] },
          attachments: [...keep.values()],
          files: [...(isEmbed && !hasLogo ? [logoFile()] : []), ...files],
        });
        if (fileId && video) await deleteStoredVideo(fileId);
        return { messageId: msg.id, videoPosted: !!video };
      }
      // The message was removed in Discord: post it again below.
    }

    const logo = a.discordStyle !== 'plain' ? [logoFile()] : [];
    const sent = await channel.send({
      ...buildMessage(ctx, a, job, allowEveryone, true),
      files: [...logo, ...files],
    });
    if (fileId && video) await deleteStoredVideo(fileId);
    return { messageId: sent.id, videoPosted: !!video };
  } catch (error) {
    if (tooBig(error))
      throw new Error(
        'The BSL video is too big for this Discord server (limit 10 MB without boosts). Upload a shorter or smaller video.',
      );
    throw error;
  }
}

async function poll(ctx: BotContext): Promise<void> {
  const col = jobs();
  if (!col) return;
  for (let i = 0; i < 10; i++) {
    const job = await col.findOneAndUpdate(
      { status: 'pending', type: { $in: [...JOB_TYPES] }, runAt: { $lte: new Date() } },
      { $set: { status: 'running', startedAt: new Date() } },
      { sort: { runAt: 1 }, returnDocument: 'after' },
    );
    if (job === null) return;
    try {
      const result = await runJob(ctx, job);
      await col.updateOne(
        { _id: job._id },
        { $set: { status: 'done', result, doneAt: new Date() } },
      );
      ctx.logger.info(
        { type: job.type, announcementId: job.announcementId },
        'Announcement job done',
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await col.updateOne(
        { _id: job._id },
        { $set: { status: 'failed', error: message.slice(0, 300), doneAt: new Date() } },
      );
      ctx.logger.warn(
        { type: job.type, announcementId: job.announcementId, err: message },
        'Announcement job failed',
      );
    }
  }
}

export function startAnnounceJobs(ctx: BotContext): void {
  let busy = false;
  const tick = (): void => {
    if (busy) return;
    busy = true;
    poll(ctx)
      .catch((error: unknown) => ctx.logger.warn({ err: error }, 'Announcement job poll failed'))
      .finally(() => {
        busy = false;
      });
  };
  void jobs()
    ?.updateMany(
      { status: 'running', type: { $in: [...JOB_TYPES] } },
      { $set: { status: 'pending' } },
    )
    .catch(() => undefined);
  setInterval(tick, POLL_MS).unref();
}
