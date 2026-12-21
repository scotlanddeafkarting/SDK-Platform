/**
 * SDK events in Discord (website ↔ SDK Guardian).
 *
 * The website's event record (`kart_events` in the website database) is the source of truth.
 *  - Website → job `event.sync {eventId}` whenever an event is published, changed, booked or cancelled.
 *    Guardian then keeps the Discord Event, the sign-up post in #event-calendar and (once) the
 *    announcement in #announcement up to date.
 *  - Discord sign-up: Register and Pay / My booking buttons on the post. Guardian books directly on
 *    the website's event record (same rules as the website), so both always show the same list.
 *  - Reminders 48 h, 24 h, 6 h, 3 h and 1 h before, in #event-calendar, pinging only people going.
 *    Other country events also get entry deadline reminders.
 *  - Events made with Discord's own "Create Event" are copied to the website.
 *
 * Rules: active members and staff register for every event type. Juniors can register; their place
 * waits for the Safeguarding Officer, who checks with the parent or guardian. Waiting list: practice
 * only. Fees are non-refundable.
 */
import {
  ActionRowBuilder,
  AttachmentBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  GuildScheduledEventEntityType,
  GuildScheduledEventPrivacyLevel,
  GuildScheduledEventStatus,
  type Guild,
  type GuildMember,
  type GuildScheduledEvent,
  type Message,
  type SendableChannels,
} from 'discord.js';
import path from 'node:path';
import mongoose from 'mongoose';
import { ASSETS_DIR } from '../../config/paths.js';
import { COLOURS } from '../../config/constants.js';
import { findChannel } from '../../config/guild.js';
import { getPermissionLevel, PermissionLevel } from '../../core/permissions/levels.js';
import { toMemberIdentity } from '../../core/permissions/guard.js';
import type { BotContext } from '../../core/types/BotContext.js';
import { customId } from '../../core/types/Component.js';
import { getSendableChannel } from '../../core/utils/channels.js';

export const PREFIX = 'sdkev';
const POLL_MS = 5000;
const REMINDER_HOURS = [48, 24, 6, 3, 1];
const EVENT_HOURS = 4; // Discord Events need an end time; SDK events last about this long
export const TERMS =
  'Event fees are **non-refundable** and **non-transferable to another person**. If SDK cancels the event, your place moves to another SDK event.';
const TYPE_LABEL: Record<string, string> = {
  practice: 'Practice session',
  league: 'League championship',
  duo: 'Duo championship',
  quad: 'Quad championship',
  sdk_open: 'SDK Open Championship',
  external: 'Other country open championship',
  edkc_individual: 'EDKC: individual race',
  edkc_team: 'EDKC: team race',
  race: 'Championship race',
  social: 'Social / rental',
  other: 'Event',
};
/** SDK secondary logo, shown on every event post (top right). */
const SDK_LOGO = 'sdk-logo-secondary.png';
/** Places = 500 means staff left Places empty (same as the website's NO_LIMIT). */
const NO_LIMIT = 500;

interface Reg {
  driverId: string;
  accountId?: string | null;
  name?: string | null;
  category?: 'adult' | 'junior' | null;
  state?: 'booked' | 'pending_so';
  paid: boolean;
  checkedIn: boolean;
  heat?: string | null;
  at: Date;
  claimedAt?: Date | null;
  movedFrom?: string | null;
  discordId?: string | null;
}
interface DiscordInfo {
  scheduledEventId?: string | null;
  messageId?: string | null;
  channelId?: string | null;
  announceMessageId?: string | null;
  reminders?: number[];
  locked?: boolean;
  siteUrl?: string | null;
  fromDiscord?: boolean;
  /** The post carries the SDK logo / the host club logo as attachments. */
  logo?: boolean;
  hostLogo?: string | null;
  deadlineReminders?: number[];
}
export interface KartEvent {
  _id: mongoose.Types.ObjectId;
  name: string;
  type:
    | 'practice'
    | 'league'
    | 'duo'
    | 'quad'
    | 'sdk_open'
    | 'external'
    | 'edkc_individual'
    | 'edkc_team'
    | 'race'
    | 'social'
    | 'other';
  circuit: string;
  startsAt: Date;
  status: 'awaiting_approval' | 'draft' | 'upcoming' | 'postponed' | 'cancelled' | 'finished';
  capacity: number;
  feePence?: number | null;
  details?: string | null;
  accessNotes?: string | null;
  registrations: Reg[];
  waitingList: string[];
  cancelled?: { reason: string; movedTo: string | null } | null;
  discord?: DiscordInfo | null;
  payMethod?: 'sdk_bank' | 'circuit';
  payInfo?: string | null;
  payCode?: string | null;
  external?: {
    hostClub: string;
    country: string;
    endsAt: Date | null;
    entryDeadline: Date | null;
    feeText: string | null;
    docLinks: string | null;
  } | null;
  createdBy?: { accountId: string; name: string; staff: boolean } | null;
  champ?: { championshipId: string; round: string } | null;
  teams?: { name: string; drivers: string[] }[];
  drawLink?: string | null;
}
interface Account {
  sdkAccountId: string;
  discordId: string;
  discordUsername: string;
  discordDisplayName?: string | null;
  membershipStatus: string;
  membershipCategory?: string | null;
}

/* ── Website database (same Atlas cluster) ── */
function websiteDb(ctx: BotContext): mongoose.mongo.Db {
  const db = mongoose.connection.useDb(ctx.env.WEBSITE_DB_NAME, { useCache: true }).db;
  if (!db) throw new Error('Website database not connected');
  return db;
}
const eventsCol = (ctx: BotContext) => websiteDb(ctx).collection<KartEvent>('kart_events');
const accountsCol = (ctx: BotContext) => websiteDb(ctx).collection<Account>('accounts');
const driversCol = (ctx: BotContext) =>
  websiteDb(ctx).collection<{
    _id: mongoose.Types.ObjectId;
    name: string;
    accountId?: string | null;
  }>('drivers');
const jobs = () =>
  mongoose.connection.db?.collection<{
    _id: mongoose.Types.ObjectId;
    type: string;
    status: string;
    eventId: string;
    siteUrl?: string;
    discord?: DiscordInfo;
    runAt: Date;
  }>('bot_jobs');

export async function loadEvent(ctx: BotContext, id: string): Promise<KartEvent | null> {
  if (!mongoose.isValidObjectId(id)) return null;
  return eventsCol(ctx).findOne({ _id: new mongoose.Types.ObjectId(id) });
}
const setDiscord = async (
  ctx: BotContext,
  id: mongoose.Types.ObjectId,
  patch: Partial<DiscordInfo>,
) => {
  // The website stores `discord: null` on new events; MongoDB cannot set 'discord.x' inside null.
  await eventsCol(ctx).updateOne({ _id: id, discord: null }, { $set: { discord: {} } });
  return eventsCol(ctx).updateOne(
    { _id: id },
    { $set: Object.fromEntries(Object.entries(patch).map(([k, v]) => [`discord.${k}`, v])) },
  );
};

const site = (ev: KartEvent, ctx: BotContext) =>
  (ev.discord?.siteUrl ?? ctx.env.WEBSITE_URL ?? '').replace(/\/$/, '');
const ts = (d: Date, f = 'F') => `<t:${Math.floor(new Date(d).getTime() / 1000)}:${f}>`;
const gbp = (p?: number | null) => (p ? `£${(p / 100).toFixed(2)}` : 'Free');
const keyOf = (accountId: string) => `acc:${accountId}`;

/* ── Who is who (Discord ids for every place) ── */
async function people(ctx: BotContext, ev: KartEvent) {
  const accIds = [
    ...new Set([
      ...ev.registrations.map(
        (r) => r.accountId ?? (r.driverId.startsWith('acc:') ? r.driverId.slice(4) : null),
      ),
      ...ev.waitingList.filter((w) => w.startsWith('acc:')).map((w) => w.slice(4)),
    ]),
  ].filter((x): x is string => !!x);
  const driverIds = ev.registrations
    .map((r) => r.driverId)
    .filter((d) => mongoose.isValidObjectId(d));
  const drivers = driverIds.length
    ? await driversCol(ctx)
        .find({ _id: { $in: driverIds.map((d) => new mongoose.Types.ObjectId(d)) } })
        .toArray()
    : [];
  for (const d of drivers) if (d.accountId) accIds.push(d.accountId);
  const accounts = accIds.length
    ? await accountsCol(ctx)
        .find({ sdkAccountId: { $in: accIds } })
        .toArray()
    : [];
  const byAcc = new Map(accounts.map((a) => [a.sdkAccountId, a]));
  const driverById = new Map(drivers.map((d) => [String(d._id), d]));
  const discordOf = (k: string, r?: Reg): string | null => {
    if (r?.discordId) return r.discordId;
    const accId =
      r?.accountId ?? (k.startsWith('acc:') ? k.slice(4) : driverById.get(k)?.accountId) ?? null;
    return accId ? (byAcc.get(accId)?.discordId ?? null) : null;
  };
  const label = (k: string, r?: Reg) => {
    const d = discordOf(k, r);
    return d ? `<@${d}>` : (r?.name ?? driverById.get(k)?.name ?? 'Member');
  };
  return { discordOf, label };
}

/* ── The sign-up post ── */
type State = '' | 'locked' | 'closed' | 'cancelled' | 'postponed';
function stateOf(ev: KartEvent): State {
  if (ev.status === 'cancelled') return 'cancelled';
  if (ev.status === 'postponed') return 'postponed';
  if (ev.status === 'finished') return 'closed';
  if (Date.now() >= new Date(ev.startsAt).getTime()) return 'locked';
  return '';
}

/** EDKC team from Team Management (website): selected drivers and reserves, men and women. */
async function edkcTeam(ctx: BotContext): Promise<string | null> {
  const sel = await websiteDb(ctx)
    .collection<{
      key: string;
      captains?: Record<string, string | null>;
      selected?: Record<string, string[]>;
      reserves?: Record<string, string[]>;
    }>('team_selections')
    .findOne({ key: 'edkc' });
  if (!sel) return null;
  const ids = [...Object.values(sel.selected ?? {}), ...Object.values(sel.reserves ?? {})].flat();
  const drivers = ids.length
    ? await driversCol(ctx)
        .find({
          _id: {
            $in: ids
              .filter((i) => mongoose.isValidObjectId(i))
              .map((i) => new mongoose.Types.ObjectId(i)),
          },
        })
        .toArray()
    : [];
  const n = new Map(drivers.map((d) => [String(d._id), d.name]));
  const line = (g: 'men' | 'women', label: string) => {
    const s = (sel.selected?.[g] ?? []).map(
      (d) => `${n.get(d) ?? 'Driver'}${sel.captains?.[g] === d ? ' (C)' : ''}`,
    );
    const r = (sel.reserves?.[g] ?? []).map((d) => n.get(d) ?? 'Driver');
    return s.length || r.length
      ? `**${label}:** ${s.join(', ') || '-'}${r.length ? `\nReserves: ${r.join(', ')}` : ''}`
      : '';
  };
  return [line('men', 'Men'), line('women', 'Women')].filter(Boolean).join('\n') || null;
}

async function render(
  ctx: BotContext,
  ev: KartEvent,
  logos?: { sdk: boolean; host: string | null },
) {
  const st = stateOf(ev);
  const { label } = await people(ctx, ev);
  const booked = ev.registrations.filter((r) => r.state !== 'pending_so');
  const pending = ev.registrations.filter((r) => r.state === 'pending_so');
  const free = Math.max(0, ev.capacity - ev.registrations.length);
  const colour =
    st === 'cancelled'
      ? COLOURS.error
      : st === 'postponed'
        ? COLOURS.warning
        : st
          ? COLOURS.neutral
          : COLOURS.brand;
  const prefix =
    st === 'cancelled'
      ? 'CANCELLED · '
      : st === 'postponed'
        ? 'POSTPONED · '
        : st === 'closed'
          ? 'FINISHED · '
          : '';
  const lines = [
    ev.details?.slice(0, 1500) || '',
    st === 'cancelled' && ev.cancelled
      ? `\n**Cancelled by SDK:** ${ev.cancelled.reason}${ev.cancelled.movedTo ? '\nEveryone booked has been moved to another SDK event (see #event-calendar).' : ''}`
      : '',
    st === 'postponed' && ev.cancelled
      ? `\n**Postponed:** ${ev.cancelled.reason}\nPlaces are kept. The new date will follow.`
      : '',
  ].filter(Boolean);
  const circuitPay = ev.payMethod === 'circuit';
  const e = new EmbedBuilder()
    .setColor(colour)
    .setAuthor({ name: `SCOTLAND DEAF KARTING · ${TYPE_LABEL[ev.type] ?? 'Event'}` })
    .setTitle(`${prefix}${ev.name}`.slice(0, 256))
    .setDescription(
      lines.join('\n').slice(0, 3000) || 'Written briefing and event instructions will follow.',
    )
    .addFields(
      {
        name: 'When',
        value: `${ts(ev.startsAt)}${ev.external?.endsAt ? ` to ${ts(ev.external.endsAt)}` : ''} · ${ts(ev.startsAt, 'R')}`,
      },
      {
        name: 'Where',
        value: `${ev.circuit}${ev.external ? `, ${ev.external.country}` : ''}`.slice(0, 1024),
        inline: true,
      },
    );
  const ext = ev.external;
  if (ext) {
    e.setDescription(
      [
        'Hosted by another club. SDK shares it so members can see who is going and travel together.',
        lines.join('\n'),
      ]
        .filter(Boolean)
        .join('\n\n')
        .slice(0, 3000),
    );
    e.addFields(
      { name: 'Host', value: ext.hostClub.slice(0, 1024), inline: true },
      ...(ext.entryDeadline
        ? [
            {
              name: 'Entry deadline',
              value: `${ts(ext.entryDeadline, 'D')} · ${ts(ext.entryDeadline, 'R')}`,
              inline: true,
            },
          ]
        : []),
      ...(ext.feeText
        ? [{ name: 'Entry fee', value: `${ext.feeText} (paid to the host club)`, inline: true }]
        : []),
      {
        name: 'How to enter',
        value: (ev.payInfo && !ev.payInfo.startsWith('https://')
          ? `${ev.payInfo}\nEnter and pay the host club directly. SDK takes no money.`
          : 'Enter and pay the host club directly. Press **Pay / My booking** for the entry link. SDK takes no money.'
        ).slice(0, 1024),
      },
    );
  } else
    e.addFields(
      {
        name: 'Fee',
        value: `${gbp(ev.feePence)}${circuitPay && ev.feePence ? ' (paid to the circuit)' : ''}`,
        inline: true,
      },
      {
        name: 'Places',
        value:
          ev.capacity >= NO_LIMIT
            ? `${ev.registrations.length} going · no limit`
            : `${ev.registrations.length} / ${ev.capacity}${free === 0 ? ' · FULL' : ` · ${free} left`}`,
        inline: true,
      },
    );
  if (ev.accessNotes) e.addFields({ name: 'Communication', value: ev.accessNotes.slice(0, 1024) });
  if (ev.feePence && !ext)
    e.addFields({
      name: 'How to pay',
      value: circuitPay
        ? 'Pay the circuit yourself: online or on the day. Press **Pay / My booking** for details.'
        : 'Bank transfer to SDK. Press **Pay / My booking** for the amount and your booking.',
    });
  e.addFields({
    name: `Going (${booked.length})`,
    value: (booked.map((r) => label(r.driverId, r)).join(', ') || '-').slice(0, 1024),
  });
  if (pending.length)
    e.addFields({
      name: `Waiting for Safeguarding (${pending.length})`,
      value: pending
        .map((r) => label(r.driverId, r))
        .join(', ')
        .slice(0, 1024),
    });
  if (ev.type === 'practice' && ev.waitingList.length)
    e.addFields({
      name: `Waiting list (${ev.waitingList.length})`,
      value:
        ev.waitingList
          .map((w) => label(w))
          .join(', ')
          .slice(0, 1024) + '\n-# Moves up automatically when a place frees.',
    });
  const by = ev.createdBy
    ? `Created by ${ev.createdBy.staff ? 'SDK staff' : 'SDK member'} ${ev.createdBy.name}. `
    : '';
  if (ev.champ) e.addFields({ name: 'Championship', value: ev.champ.round, inline: true });
  if (ev.teams?.length) {
    const nameOf = (k: string) => {
      const reg = ev.registrations.find((x) => x.driverId === k);
      return reg ? label(k, reg) : 'Driver';
    };
    e.addFields({
      name: 'Teams (drawn on the wheel)',
      value: (
        ev.teams
          .map((t) => ({
            ...t,
            drivers: t.drivers.filter((k) => ev.registrations.some((x) => x.driverId === k)),
          }))
          .filter((t) => t.drivers.length)
          .map((t) => `**${t.name}:** ${t.drivers.map(nameOf).join(' + ')}`)
          .join('\n') + (ev.drawLink ? `\n[Wheel result](${ev.drawLink})` : '')
      ).slice(0, 1024),
    });
  }
  if (ev.type === 'edkc_team') {
    const team = await edkcTeam(ctx);
    if (team) e.addFields({ name: 'EDKC team (Team Management)', value: team.slice(0, 1024) });
  }
  const sdkLogo = logos?.sdk ?? !!ev.discord?.logo;
  const hostLogo = logos?.host ?? ev.discord?.hostLogo ?? null;
  if (sdkLogo) e.setThumbnail(`attachment://${SDK_LOGO}`);
  if (hostLogo) e.setImage(`attachment://${hostLogo}`);
  e.setFooter({
    text: `${by}${st ? 'Sign-up closed.' : 'Fees are non-refundable and cannot be transferred to another person.'}`.slice(
      0,
      2048,
    ),
  });

  const id = String(ev._id);
  const full = free === 0;
  const row = new ActionRowBuilder<ButtonBuilder>();
  if (st !== 'cancelled' && st !== 'closed')
    row.addComponents(
      new ButtonBuilder()
        .setCustomId(customId(PREFIX, 'register', id))
        .setLabel(
          st === 'locked'
            ? 'Locked'
            : full
              ? ev.type === 'practice'
                ? 'Join waiting list'
                : 'Full'
              : 'Register (SDK members)',
        )
        .setStyle(ButtonStyle.Success)
        .setDisabled(!!st || (full && ev.type !== 'practice')),
      new ButtonBuilder()
        .setCustomId(customId(PREFIX, 'mine', id))
        .setLabel('Pay / My booking')
        .setStyle(ButtonStyle.Primary),
    );
  return {
    embeds: [e],
    components: row.components.length ? [row] : [],
    allowedMentions: { parse: [] as const },
  };
}

/* ── Discord Event (server Events list) ── */
async function upsertScheduled(guild: Guild, ev: KartEvent): Promise<string | null> {
  const existing = ev.discord?.scheduledEventId
    ? await guild.scheduledEvents.fetch(ev.discord.scheduledEventId).catch(() => null)
    : null;
  if (ev.status === 'cancelled') {
    if (existing && existing.status === GuildScheduledEventStatus.Scheduled)
      await existing.setStatus(GuildScheduledEventStatus.Canceled).catch(() => existing.delete());
    return null;
  }
  const start = new Date(ev.startsAt);
  if (start.getTime() < Date.now() + 60_000) return existing?.id ?? null; // Discord refuses start times in the past
  const opts = {
    name: ev.name.slice(0, 100),
    description: [
      `${TYPE_LABEL[ev.type] ?? 'Event'} · Fee ${gbp(ev.feePence)}`,
      ev.accessNotes ? `Communication: ${ev.accessNotes}` : '',
      'Sign up in #event-calendar.',
    ]
      .filter(Boolean)
      .join('\n')
      .slice(0, 1000),
    scheduledStartTime: start,
    scheduledEndTime:
      ev.external?.endsAt && new Date(ev.external.endsAt) > start
        ? new Date(ev.external.endsAt)
        : new Date(start.getTime() + EVENT_HOURS * 3600_000),
    privacyLevel: GuildScheduledEventPrivacyLevel.GuildOnly,
    entityType: GuildScheduledEventEntityType.External,
    entityMetadata: { location: ev.circuit.slice(0, 100) },
  } as const;
  if (existing) return (await existing.edit(opts)).id;
  return (await guild.scheduledEvents.create(opts)).id;
}

async function channel(ctx: BotContext, name: string): Promise<SendableChannels | null> {
  return getSendableChannel(ctx.client, findChannel(ctx.guild, name), ctx.logger, name);
}
async function fetchMessage(
  ctx: BotContext,
  channelId?: string | null,
  messageId?: string | null,
): Promise<Message | null> {
  if (!channelId || !messageId) return null;
  const ch = await ctx.client.channels.fetch(channelId).catch(() => null);
  if (!ch?.isTextBased()) return null;
  return ch.messages.fetch(messageId).catch(() => null);
}

/** Who is pinged when an event is first announced. */
/** Roles pinged when an event is announced. External events also go to Guests (non-members hear about it too). */
function pingRoles(ctx: BotContext, ev: KartEvent): string[] {
  const r = ctx.guild.roles;
  const list =
    ev.type === 'practice'
      ? [r.selfAssign.practiceSessions || r.sdkMember]
      : ev.type === 'external'
        ? [r.sdkMember, r.guest]
        : [r.sdkMember];
  return [...new Set(list.filter(Boolean))];
}

/** Bring Discord in line with the website's event record. */
export async function syncEvent(ctx: BotContext, id: string, siteUrl?: string): Promise<void> {
  const ev = await loadEvent(ctx, id);
  if (!ev) return;
  if (siteUrl && siteUrl !== ev.discord?.siteUrl) {
    await setDiscord(ctx, ev._id, { siteUrl });
    ev.discord = { ...ev.discord, siteUrl };
  }
  const guild = ctx.client.guilds.cache.get(ctx.guild.guildId);
  if (!guild) throw new Error('SDK server not available');
  // A draft or a member's event waiting for staff approval has nothing in Discord.
  if (ev.status === 'draft' || ev.status === 'awaiting_approval') {
    const msg = await fetchMessage(ctx, ev.discord?.channelId, ev.discord?.messageId);
    await msg?.delete().catch(() => undefined);
    if (ev.discord?.messageId) await setDiscord(ctx, ev._id, { messageId: null, channelId: null });
    return;
  }

  const scheduledEventId = await upsertScheduled(guild, ev).catch((e: unknown) => {
    ctx.logger.warn(
      { err: e instanceof Error ? e.message : e, eventId: id },
      'Discord Event not updated',
    );
    return ev.discord?.scheduledEventId ?? null;
  });

  let msg = await fetchMessage(ctx, ev.discord?.channelId, ev.discord?.messageId);
  // Logos: the SDK logo goes on once; an uploaded host club logo is sent once, then deleted from the database.
  const files: AttachmentBuilder[] = [];
  const needSdk = !msg || !ev.discord?.logo;
  if (needSdk)
    files.push(
      new AttachmentBuilder(path.join(ASSETS_DIR, 'branding', SDK_LOGO), { name: SDK_LOGO }),
    );
  const upload =
    ev.status === 'upcoming'
      ? await mongoose.connection.db
          ?.collection<{ eventId: string; name: string; data: mongoose.mongo.Binary }>(
            'event_logos',
          )
          .findOne({ eventId: id })
      : null;
  if (upload)
    files.push(new AttachmentBuilder(Buffer.from(upload.data.buffer), { name: upload.name }));
  const hostLogo = upload?.name ?? ev.discord?.hostLogo ?? null;
  const post = {
    ...(await render(ctx, ev, { sdk: true, host: hostLogo })),
    ...(files.length ? { files } : {}),
  };
  if (msg) await msg.edit(post);
  else if (ev.status === 'upcoming') {
    const ch = await channel(ctx, 'eventCalendar');
    if (!ch) throw new Error('#event-calendar is not set in guild.json');
    msg = await ch.send(post);
  }
  if (msg) {
    await setDiscord(ctx, ev._id, { logo: true, hostLogo });
    if (upload) await mongoose.connection.db?.collection('event_logos').deleteOne({ eventId: id });
  }
  await setDiscord(ctx, ev._id, {
    scheduledEventId,
    messageId: msg?.id ?? null,
    channelId: msg?.channelId ?? null,
  });

  // Announce once, when first published: short post in #announcement pointing to the sign-up post.
  if (ev.status === 'upcoming' && msg && !ev.discord?.announceMessageId) {
    const ann = await channel(ctx, 'announcement');
    if (ann) {
      const roles = pingRoles(ctx, ev);
      const ext = ev.external;
      const sent = await ann.send({
        content: `${roles.map((x) => `<@&${x}>`).join(' ')}${roles.length ? ' ' : ''}**New event: ${ev.name}** · ${ts(ev.startsAt, 'D')} · ${ev.circuit}${ext ? `, ${ext.country}\nHosted by ${ext.hostClub}. Everyone can read the details. SDK members can register to show they are going and share travel.` : ''}\n**Details: ${msg.url}**`,
        allowedMentions: { roles },
      });
      await setDiscord(ctx, ev._id, { announceMessageId: sent.id });
    }
  }
  if (ev.status === 'cancelled' && ev.discord?.announceMessageId) {
    const ann = await channel(ctx, 'announcement');
    const a =
      ann && 'messages' in ann
        ? await ann.messages.fetch(ev.discord.announceMessageId).catch(() => null)
        : null;
    if (a && !a.content.startsWith('**Cancelled'))
      await a.edit({
        content: `**Cancelled by SDK:** ~~${ev.name}~~ · ${ev.cancelled?.reason ?? ''}`.slice(
          0,
          2000,
        ),
        allowedMentions: { parse: [] },
      });
  }
}

/* ── Booking from Discord (same rules as the website) ── */
export type BookResult = { ok: boolean; text: string };

async function whoIs(ctx: BotContext, member: GuildMember) {
  const account = await accountsCol(ctx).findOne({ discordId: member.id });
  const staff =
    getPermissionLevel(toMemberIdentity(member), ctx.guild.roles) >= PermissionLevel.Volunteer;
  return { account, staff };
}

export async function register(
  ctx: BotContext,
  member: GuildMember,
  id: string,
): Promise<BookResult> {
  const ev = await loadEvent(ctx, id);
  if (!ev || ev.status !== 'upcoming' || new Date(ev.startsAt).getTime() < Date.now())
    return { ok: false, text: 'This event is not open for sign-up.' };
  const { account, staff } = await whoIs(ctx, member);
  const url = site(ev, ctx);
  if (!account)
    return {
      ok: false,
      text: `Please sign in to the SDK website once (with Discord), then try again.${url ? `\n${url}/signin` : ''}`,
    };
  if (account.membershipStatus !== 'active' && !staff)
    return {
      ok: false,
      text: ev.external
        ? `Registering is for SDK members. You can still enter with the host club yourself${ev.payInfo?.startsWith('https://') ? `: ${ev.payInfo}` : ''}.\nSDK membership is not open yet: it opens once the SDK constitution is approved.`
        : 'Event sign-up is for active SDK members and staff.',
    };
  const k = keyOf(account.sdkAccountId);
  if (ev.registrations.some((r) => r.driverId === k || r.accountId === account.sdkAccountId))
    return { ok: false, text: 'You are already signed up.' };
  const junior = account.membershipCategory === 'junior';
  const reg: Reg = {
    driverId: k,
    accountId: account.sdkAccountId,
    discordId: member.id,
    name: account.discordDisplayName || account.discordUsername,
    category: junior ? 'junior' : 'adult',
    state: junior ? 'pending_so' : 'booked',
    paid: false,
    checkedIn: false,
    heat: null,
    at: new Date(),
    claimedAt: null,
    movedFrom: null,
  };
  // Only books while there is room, in one step (two people tapping at once cannot overfill it).
  const r = await eventsCol(ctx).updateOne(
    {
      _id: ev._id,
      status: 'upcoming',
      'registrations.driverId': { $ne: k },
      $expr: { $lt: [{ $size: '$registrations' }, '$capacity'] },
    },
    { $push: { registrations: reg }, $pull: { waitingList: k } },
  );
  if (r.modifiedCount === 0) {
    if (ev.type !== 'practice') return { ok: false, text: 'Sorry, this event is full.' };
    await eventsCol(ctx).updateOne({ _id: ev._id }, { $addToSet: { waitingList: k } });
    return {
      ok: true,
      text: 'The session is full, so you are on the **waiting list**. You move up automatically when a place frees.',
    };
  }
  if (junior) {
    const officers = await channel(ctx, 'officerText');
    await officers?.send({
      content: `A junior event booking for **${ev.name}** needs Safeguarding approval. Approve on the website: Staff → Events.`,
      allowedMentions: { parse: [] },
    });
    return {
      ok: true,
      text: 'Thanks. Your place is held. The **Safeguarding Officer** will check with your parent or guardian, then confirm. You can see it in the Member Portal.',
    };
  }
  return {
    ok: true,
    text: `You are registered for **${ev.name}**.\n${TERMS}${ev.feePence ? '\nPress **Pay / My booking** to see how to pay.' : ''}`,
  };
}

export async function cancelPlace(
  ctx: BotContext,
  member: GuildMember,
  id: string,
): Promise<BookResult> {
  const ev = await loadEvent(ctx, id);
  if (!ev) return { ok: false, text: 'Event not found.' };
  const account = await accountsCol(ctx).findOne({ discordId: member.id });
  const k = account ? keyOf(account.sdkAccountId) : null;
  if (k && ev.waitingList.includes(k)) {
    await eventsCol(ctx).updateOne({ _id: ev._id }, { $pull: { waitingList: k } });
    return { ok: true, text: 'Removed you from the waiting list.' };
  }
  const mine = k ? ev.registrations.find((r) => r.driverId === k) : undefined;
  if (!mine) return { ok: false, text: 'You are not signed up for this event.' };
  if (mine.paid || mine.claimedAt)
    return {
      ok: false,
      text: 'You have already paid. Fees are non-refundable: please contact the Fixture & Event Officer.',
    };
  await eventsCol(ctx).updateOne(
    { _id: ev._id },
    { $pull: { registrations: { driverId: mine.driverId } } },
  );
  // Practice: the first person on the waiting list moves up.
  if (ev.type === 'practice') {
    const fresh = await loadEvent(ctx, id);
    const next = fresh?.waitingList[0];
    if (fresh && next && fresh.registrations.length < fresh.capacity) {
      const acc = next.startsWith('acc:')
        ? await accountsCol(ctx).findOne({ sdkAccountId: next.slice(4) })
        : null;
      const junior = acc?.membershipCategory === 'junior';
      await eventsCol(ctx).updateOne(
        { _id: fresh._id, waitingList: next },
        {
          $pull: { waitingList: next },
          $push: {
            registrations: {
              driverId: next,
              accountId: acc?.sdkAccountId ?? null,
              discordId: acc?.discordId ?? null,
              name: acc ? acc.discordDisplayName || acc.discordUsername : null,
              category: junior ? 'junior' : 'adult',
              state: junior ? 'pending_so' : 'booked',
              paid: false,
              checkedIn: false,
              heat: null,
              at: new Date(),
            },
          },
        },
      );
      const ch = await channel(ctx, 'eventCalendar');
      if (acc && ch)
        await ch.send({
          content: `<@${acc.discordId}> a place came free: you are now booked on **${fresh.name}**.`,
          allowedMentions: { users: [acc.discordId] },
        });
    }
  }
  return { ok: true, text: 'Removed you from this event.' };
}

/** "Pay / My booking": only the person sees it. */
export async function myBooking(
  ctx: BotContext,
  member: GuildMember,
  id: string,
): Promise<{ text: string; components: ActionRowBuilder<ButtonBuilder>[] }> {
  const ev = await loadEvent(ctx, id);
  if (!ev) return { text: 'Event not found.', components: [] };
  const account = await accountsCol(ctx).findOne({ discordId: member.id });
  const k = account ? keyOf(account.sdkAccountId) : null;
  const mine = k
    ? ev.registrations.find((r) => r.driverId === k || r.accountId === account?.sdkAccountId)
    : undefined;
  const url = site(ev, ctx);
  const link = url ? `${url}/portal/events?id=${id}` : '';
  if (k && ev.waitingList.includes(k))
    return {
      text: `You are on the **waiting list** for **${ev.name}**. You move up automatically when a place frees.`,
      components: [actions(id, { cancel: true, link })],
    };
  if (!mine)
    return {
      text: 'You are not registered for this event. Press **Register** first.',
      components: [],
    };
  const head = `**Your booking: ${ev.name}**\n${ts(ev.startsAt)} · ${ev.circuit}`;
  if (mine.state === 'pending_so')
    return {
      text: `${head}\nYour place is held. The Safeguarding Officer will check with your parent or guardian, then confirm.`,
      components: [actions(id, { cancel: true, link })],
    };
  if (ev.external) {
    const x = ev.external;
    const row = new ActionRowBuilder<ButtonBuilder>();
    if (ev.payInfo?.startsWith('https://'))
      row.addComponents(
        new ButtonBuilder()
          .setStyle(ButtonStyle.Link)
          .setLabel('Host entry page')
          .setURL(ev.payInfo),
      );
    if (x.docLinks?.startsWith('https://'))
      row.addComponents(
        new ButtonBuilder()
          .setStyle(ButtonStyle.Link)
          .setLabel('Regulations / documents')
          .setURL(x.docLinks),
      );
    row.addComponents(
      new ButtonBuilder()
        .setCustomId(customId(PREFIX, 'cancel', id))
        .setLabel('Cancel my place')
        .setStyle(ButtonStyle.Danger),
    );
    return {
      text: `${head}\nYou are on SDK's Going list.\n**You still need to enter with the host club (${x.hostClub})**${x.entryDeadline ? ` by ${ts(x.entryDeadline, 'D')}` : ''}.${ev.payInfo && !ev.payInfo.startsWith('https://') ? `\n${ev.payInfo}` : ''}${x.feeText ? `\nEntry fee ${x.feeText}, paid to the host club.` : ''} SDK takes no money.\nTravel and hotel: talk with the others going.`,
      components: [row],
    };
  }
  if (!ev.feePence)
    return {
      text: `${head}\nYou are registered. This event is free.`,
      components: [actions(id, { cancel: true, link })],
    };
  if (ev.payMethod === 'circuit')
    return {
      text: `${head}\nSDK does not take the money for this event. Book and pay the circuit yourself (${gbp(ev.feePence)}):\n${ev.payInfo || 'The organiser will add how to pay.'}\nTell the circuit you are with Scotland Deaf Karting.`,
      components: [actions(id, { cancel: true, link })],
    };
  if (mine.paid) return { text: `${head}\nPaid. You are booked. See you there.`, components: [] };
  if (mine.claimedAt)
    return {
      text: `${head}\nThank you. You said you have paid ${gbp(ev.feePence)}. Staff will mark it paid when it reaches SDK's bank.`,
      components: link ? [actions(id, { link })] : [],
    };
  return {
    text: `${head}\nPay **${gbp(ev.feePence)}** by bank transfer to SDK. The SDK bank details and your payment reference are on your booking page (signed in).\nThen press **I have paid**. ${TERMS}`,
    components: [actions(id, { paid: true, cancel: true, link })],
  };
}

function actions(id: string, o: { paid?: boolean; cancel?: boolean; link?: string }) {
  const row = new ActionRowBuilder<ButtonBuilder>();
  if (o.paid)
    row.addComponents(
      new ButtonBuilder()
        .setCustomId(customId(PREFIX, 'paid', id))
        .setLabel('I have paid')
        .setStyle(ButtonStyle.Success),
    );
  if (o.link)
    row.addComponents(
      new ButtonBuilder()
        .setStyle(ButtonStyle.Link)
        .setLabel('Bank details and booking')
        .setURL(o.link),
    );
  if (o.cancel)
    row.addComponents(
      new ButtonBuilder()
        .setCustomId(customId(PREFIX, 'cancel', id))
        .setLabel('Cancel my place')
        .setStyle(ButtonStyle.Danger),
    );
  return row;
}

/** "I have paid" (SDK bank transfer). Staff then mark it Paid on the website. */
export async function claimPaid(
  ctx: BotContext,
  member: GuildMember,
  id: string,
): Promise<BookResult> {
  const ev = await loadEvent(ctx, id);
  const account = await accountsCol(ctx).findOne({ discordId: member.id });
  if (!ev || !account) return { ok: false, text: 'Booking not found.' };
  if (ev.payMethod === 'circuit')
    return { ok: false, text: 'For this event you pay the circuit directly, not SDK.' };
  const k = keyOf(account.sdkAccountId);
  const r = await eventsCol(ctx).updateOne(
    {
      _id: ev._id,
      registrations: {
        $elemMatch: { driverId: k, state: { $ne: 'pending_so' }, paid: false, claimedAt: null },
      },
    },
    { $set: { 'registrations.$.claimedAt': new Date() } },
  );
  return r.modifiedCount
    ? { ok: true, text: "Thank you. Staff will mark it paid when it reaches SDK's bank." }
    : { ok: false, text: 'Nothing to mark as paid.' };
}

/* ── Events made with Discord's own "Create Event" ── */
const payCodeFor = (type: string, d: Date) =>
  `${{ race: 'R', practice: 'P', social: 'S' }[type] ?? 'E'}${String(d.getUTCDate()).padStart(2, '0')}${String(d.getUTCMonth() + 1).padStart(2, '0')}`;

/**
 * Someone made an event with Discord's "Create Event". Guardian copies it to the website so
 * the website stays the one list of SDK events:
 *  - staff (Volunteer and above) → Draft: they add type, places, fee and payment on the website,
 *    then press Publish (Discord's form has none of these).
 *  - active adult members → a practice session, published straight away. Payment is always
 *    "pay the circuit yourself"; the Discord Event's description is shown as how to pay.
 *  - Once published, Guardian uses this same Discord Event (no second one) and posts the sign-up.
 * Events Guardian makes itself (from the website) are ignored here.
 */
export async function importScheduled(ctx: BotContext, se: GuildScheduledEvent): Promise<void> {
  if (se.guildId !== ctx.guild.guildId || se.creatorId === ctx.client.user.id) return;
  if (await eventsCol(ctx).findOne({ 'discord.scheduledEventId': se.id })) return;
  const start = se.scheduledStartAt;
  if (!start) return;
  const creator = se.creatorId
    ? await se.guild?.members.fetch(se.creatorId).catch(() => null)
    : null;
  const officers = await channel(ctx, 'officerText');
  const who = creator ? await whoIs(ctx, creator) : { account: null, staff: false };
  const member =
    who.account?.membershipStatus === 'active' && who.account.membershipCategory !== 'junior';
  if (!who.staff && !member) {
    // Not allowed to create SDK events: tell the officers instead of copying it.
    await officers?.send({
      content: `A Discord Event "${se.name}" was made by ${creator?.displayName ?? 'someone'}, who cannot create SDK events (active adult members and staff only). It was not added to the website. Check it in the Events list.`,
      allowedMentions: { parse: [] },
    });
    return;
  }
  const now = new Date();
  const id = new mongoose.Types.ObjectId();
  const doc = {
    _id: id,
    name: se.name.slice(0, 120),
    type: 'practice',
    circuit: (se.entityMetadata?.location ?? se.channel?.name ?? 'To be confirmed').slice(0, 120),
    startsAt: start,
    status: who.staff ? 'draft' : 'upcoming',
    capacity: 20,
    feePence: null,
    details: se.description?.slice(0, 4000) || null,
    registrations: [],
    waitingList: [],
    payCode: payCodeFor('practice', start),
    accessNotes: null,
    cancelled: null,
    circuitPayment: null,
    unpaidAlertAt: null,
    discord: { scheduledEventId: se.id, fromDiscord: true },
    payMethod: 'circuit',
    payInfo: who.staff ? null : se.description?.slice(0, 500) || 'See the event details.',
    createdBy: who.account
      ? {
          accountId: who.account.sdkAccountId,
          name: who.account.discordDisplayName || who.account.discordUsername,
          staff: who.staff,
        }
      : null,
    createdAt: now,
    updatedAt: now,
  } as unknown as KartEvent;
  await eventsCol(ctx).insertOne(doc);
  const url = (ctx.env.WEBSITE_URL ?? '').replace(/\/$/, '');
  const link = url ? `\n${url}/staff/events?id=${String(id)}` : '';
  if (!who.staff) {
    // Member practice session: published straight away (sign-up post + announcement).
    await syncEvent(ctx, String(id));
    await officers?.send({
      content: `New practice session by member ${creator?.displayName ?? 'unknown'}: **${doc.name}** (${ts(start, 'f')}). Published. Places set to 20: change on the website if needed.${link}`,
      allowedMentions: { parse: [] },
    });
    return;
  }
  await officers?.send({
    content: `New event from Discord by staff ${creator?.displayName ?? 'unknown'}: **${doc.name}** (${ts(start, 'f')}). It is a Draft: add the type, places, fee and how to pay, then press Publish.${link}`,
    allowedMentions: { parse: [] },
  });
}

/** Discord Event edited: copy name, time, place and description while the event is not yet published. */
export async function updateScheduled(ctx: BotContext, se: GuildScheduledEvent): Promise<void> {
  if (se.guildId !== ctx.guild.guildId || se.creatorId === ctx.client.user.id) return;
  const start = se.scheduledStartAt;
  await eventsCol(ctx).updateOne(
    { 'discord.scheduledEventId': se.id, status: { $in: ['draft', 'awaiting_approval'] } },
    {
      $set: {
        name: se.name.slice(0, 120),
        ...(start ? { startsAt: start } : {}),
        ...(se.entityMetadata?.location
          ? { circuit: se.entityMetadata.location.slice(0, 120) }
          : {}),
        details: se.description?.slice(0, 4000) || null,
        updatedAt: new Date(),
      },
    },
  );
}

/** Discord Event deleted before it was published: remove the website copy too. */
export async function deleteScheduled(
  ctx: BotContext,
  se: { id: string; guildId: string },
): Promise<void> {
  if (se.guildId !== ctx.guild.guildId) return;
  await eventsCol(ctx).deleteOne({
    'discord.scheduledEventId': se.id,
    status: { $in: ['draft', 'awaiting_approval'] },
    registrations: { $size: 0 },
  });
}

/* ── Reminders + lock ── */
const DEADLINE_DAYS = [7, 1];

/** External events: remind people going to enter with the host club, 7 days and 1 day before entries close. */
async function deadlineTick(ctx: BotContext, now: number): Promise<void> {
  const list = await eventsCol(ctx)
    .find({
      status: 'upcoming',
      type: 'external',
      'discord.messageId': { $ne: null },
      'external.entryDeadline': { $gt: new Date(now), $lt: new Date(now + 8 * 86400_000) },
    })
    .toArray();
  for (const ev of list) {
    const deadline = ev.external?.entryDeadline ? new Date(ev.external.entryDeadline).getTime() : 0;
    const sent = ev.discord?.deadlineReminders ?? [];
    const due = DEADLINE_DAYS.filter((d) => now >= deadline - d * 86400_000 && !sent.includes(d));
    if (!due.length) continue;
    const d = Math.min(...due);
    await eventsCol(ctx).updateOne(
      { _id: ev._id },
      {
        $addToSet: { 'discord.deadlineReminders': { $each: DEADLINE_DAYS.filter((x) => x >= d) } },
      },
    );
    const { discordOf } = await people(ctx, ev);
    const going = [
      ...new Set(
        ev.registrations.map((r) => discordOf(r.driverId, r)).filter((x): x is string => !!x),
      ),
    ];
    const ch = ev.discord?.channelId
      ? await ctx.client.channels.fetch(ev.discord.channelId).catch(() => null)
      : null;
    if (ch?.isSendable() && going.length)
      await ch.send({
        content:
          `**Reminder:** entries for **${ev.name}** close ${ts(new Date(deadline), 'R')} (${ts(new Date(deadline), 'D')}). If you are going, enter with the host club now.\n${going.map((g) => `<@${g}>`).join(' ')}`.slice(
            0,
            2000,
          ),
        allowedMentions: { users: going.slice(0, 100) },
      });
  }
}

async function tick(ctx: BotContext): Promise<void> {
  const now = Date.now();
  await deadlineTick(ctx, now).catch((e: unknown) => {
    ctx.logger.warn({ err: e instanceof Error ? e.message : e }, 'Entry deadline reminders failed');
  });
  const list = await eventsCol(ctx)
    .find({
      status: 'upcoming',
      'discord.messageId': { $ne: null },
      startsAt: { $gt: new Date(now - EVENT_HOURS * 3600_000), $lt: new Date(now + 49 * 3600_000) },
    })
    .toArray();
  for (const ev of list) {
    const start = new Date(ev.startsAt).getTime();
    const sent = ev.discord?.reminders ?? [];
    const due = REMINDER_HOURS.filter(
      (h) => now >= start - h * 3600_000 && now < start && !sent.includes(h),
    );
    if (due.length) {
      const h = Math.min(...due); // late start (e.g. published 5 h before): send the latest one only
      await eventsCol(ctx).updateOne(
        { _id: ev._id },
        { $addToSet: { 'discord.reminders': { $each: REMINDER_HOURS.filter((x) => x >= h) } } },
      );
      const { discordOf } = await people(ctx, ev);
      const going = [
        ...new Set(
          ev.registrations
            .filter((r) => r.state !== 'pending_so')
            .map((r) => discordOf(r.driverId, r))
            .filter((x): x is string => !!x),
        ),
      ];
      const ch = ev.discord?.channelId
        ? await ctx.client.channels.fetch(ev.discord.channelId).catch(() => null)
        : null;
      if (ch?.isSendable() && going.length) {
        const msg = await fetchMessage(ctx, ev.discord?.channelId, ev.discord?.messageId);
        await ch.send({
          content:
            `**${ev.name}** starts in **${h} hour${h === 1 ? '' : 's'}** (${ts(ev.startsAt, 't')}) at ${ev.circuit}.\n${going.map((d) => `<@${d}>`).join(' ')}`.slice(
              0,
              2000,
            ),
          allowedMentions: { users: going.slice(0, 100) },
          ...(msg ? { reply: { messageReference: msg.id, failIfNotExists: false } } : {}),
        });
      }
    }
    // Event started: close the buttons once.
    if (now >= start && !ev.discord?.locked) {
      await setDiscord(ctx, ev._id, { locked: true });
      const msg = await fetchMessage(ctx, ev.discord?.channelId, ev.discord?.messageId);
      if (msg) await msg.edit(await render(ctx, ev));
    }
  }
}

/* ── Jobs from the website ── */
/** Event deleted on the website: remove the sign-up post, the announcement and the Discord Event. */
async function removeDiscord(ctx: BotContext, d: DiscordInfo): Promise<void> {
  const msg = await fetchMessage(ctx, d.channelId, d.messageId);
  await msg?.delete().catch(() => undefined);
  if (d.announceMessageId) {
    const ann = await channel(ctx, 'announcement');
    const a =
      ann && 'messages' in ann
        ? await ann.messages.fetch(d.announceMessageId).catch(() => null)
        : null;
    await a?.delete().catch(() => undefined);
  }
  const guild = ctx.client.guilds.cache.get(ctx.guild.guildId);
  if (d.scheduledEventId && guild)
    await guild.scheduledEvents.delete(d.scheduledEventId).catch(() => undefined);
}

async function poll(ctx: BotContext): Promise<void> {
  const col = jobs();
  if (!col) return;
  for (let i = 0; i < 10; i++) {
    const job = await col.findOneAndUpdate(
      {
        status: 'pending',
        type: { $in: ['event.sync', 'event.delete'] },
        runAt: { $lte: new Date() },
      },
      { $set: { status: 'running', startedAt: new Date() } },
      { sort: { runAt: 1 }, returnDocument: 'after' },
    );
    if (job === null) return;
    try {
      if (job.type === 'event.delete') await removeDiscord(ctx, job.discord ?? {});
      else await syncEvent(ctx, job.eventId, job.siteUrl);
      await col.updateOne({ _id: job._id }, { $set: { status: 'done', doneAt: new Date() } });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await col.updateOne(
        { _id: job._id },
        { $set: { status: 'failed', error: message.slice(0, 300), doneAt: new Date() } },
      );
      ctx.logger.warn({ eventId: job.eventId, err: message }, 'Event sync failed');
    }
  }
}

export function startEventJobs(ctx: BotContext): void {
  let busy = false;
  let lastTick = 0;
  const run = (): void => {
    if (busy) return;
    busy = true;
    const work = async () => {
      await poll(ctx);
      if (Date.now() - lastTick >= 60_000) {
        lastTick = Date.now();
        await tick(ctx);
      }
    };
    work()
      .catch((error: unknown) => {
        ctx.logger.warn({ err: error }, 'Event jobs failed');
      })
      .finally(() => {
        busy = false;
      });
  };
  void jobs()
    ?.updateMany(
      { status: 'running', type: { $in: ['event.sync', 'event.delete'] } },
      { $set: { status: 'pending' } },
    )
    .catch(() => undefined);
  setInterval(run, POLL_MS).unref();
}
