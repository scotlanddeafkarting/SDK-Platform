/**
 * SDK events in Discord (website ↔ SDK Guardian).
 *
 * The website's event record (`kart_events` in the website database) is the source of truth.
 *  - Website → job `event.sync {eventId}` whenever an event is published, changed, booked or cancelled.
 *    Guardian then keeps the Discord Event, the sign-up post in #event-calendar and (once) the
 *    announcement in #announcement up to date.
 *  - Discord sign-up: Attend / Not attending buttons on the post. Guardian books directly on the
 *    website's event record (same rules as the website), so both always show the same list.
 *  - Reminders 48 h, 24 h, 6 h, 3 h and 1 h before, in #event-calendar, pinging only people going.
 *
 * Rules: practice + social are booked by active members and staff; races are entered by the
 * Fixture & Event Officer. Juniors can sign up; their place waits for the Safeguarding Officer,
 * who checks with the parent or guardian. Waiting list: practice only. Fees are non-refundable.
 */
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  GuildScheduledEventEntityType,
  GuildScheduledEventPrivacyLevel,
  GuildScheduledEventStatus,
  type Guild,
  type GuildMember,
  type Message,
  type SendableChannels,
} from 'discord.js';
import mongoose from 'mongoose';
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
  race: 'Championship race',
  practice: 'Practice',
  social: 'Social / rental',
  other: 'Event',
};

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
}
export interface KartEvent {
  _id: mongoose.Types.ObjectId;
  name: string;
  type: 'race' | 'practice' | 'social' | 'other';
  circuit: string;
  startsAt: Date;
  status: 'draft' | 'upcoming' | 'postponed' | 'cancelled' | 'finished';
  capacity: number;
  feePence?: number | null;
  details?: string | null;
  accessNotes?: string | null;
  registrations: Reg[];
  waitingList: string[];
  cancelled?: { reason: string; movedTo: string | null } | null;
  discord?: DiscordInfo | null;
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

async function render(ctx: BotContext, ev: KartEvent) {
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
  const title = `${st === 'cancelled' ? '🚫 CANCELLED · ' : st === 'postponed' ? '⏸ POSTPONED · ' : st === 'closed' ? '🏁 FINISHED · ' : '🏁 '}${ev.name}`;
  const lines = [
    ev.details?.slice(0, 1500) || '',
    st === 'cancelled' && ev.cancelled
      ? `\n**Cancelled by SDK:** ${ev.cancelled.reason}${ev.cancelled.movedTo ? '\nEveryone booked has been moved to another SDK event (see #event-calendar).' : ''}`
      : '',
    st === 'postponed' && ev.cancelled
      ? `\n**Postponed:** ${ev.cancelled.reason}\nPlaces are kept. The new date will follow.`
      : '',
  ].filter(Boolean);
  const e = new EmbedBuilder()
    .setColor(colour)
    .setAuthor({ name: `SCOTLAND DEAF KARTING · ${TYPE_LABEL[ev.type] ?? 'Event'}` })
    .setTitle(title.slice(0, 256))
    .setDescription(
      lines.join('\n').slice(0, 3000) || 'Written briefing and event instructions will follow.',
    )
    .addFields(
      { name: '🗓 When', value: `${ts(ev.startsAt)} · ${ts(ev.startsAt, 'R')}` },
      { name: '📍 Where', value: ev.circuit.slice(0, 1024), inline: true },
      { name: '💷 Fee', value: gbp(ev.feePence), inline: true },
      {
        name: '👥 Places',
        value: `${ev.registrations.length} / ${ev.capacity}${free === 0 ? ' · FULL' : ` · ${free} left`}`,
        inline: true,
      },
    );
  if (ev.accessNotes)
    e.addFields({ name: '🤟 Communication', value: ev.accessNotes.slice(0, 1024) });
  e.addFields({
    name:
      ev.type === 'race' ? `🏎 Entered drivers (${booked.length})` : `✅ Going (${booked.length})`,
    value: (booked.map((r) => label(r.driverId, r)).join(', ') || '—').slice(0, 1024),
  });
  if (pending.length)
    e.addFields({
      name: `⏳ Waiting for Safeguarding (${pending.length})`,
      value: pending
        .map((r) => label(r.driverId, r))
        .join(', ')
        .slice(0, 1024),
    });
  if (ev.type === 'practice' && ev.waitingList.length)
    e.addFields({
      name: `🕒 Waiting list (${ev.waitingList.length})`,
      value:
        ev.waitingList
          .map((w) => label(w))
          .join(', ')
          .slice(0, 1024) + '\n-# Moves up automatically when a place frees.',
    });
  e.setFooter({
    text:
      ev.type === 'race'
        ? 'Race entries are made by the Fixture & Event Officer.'
        : st
          ? 'Sign-up closed.'
          : 'Tap Attend to book. Fees are non-refundable. Juniors: Safeguarding checks with your parent / guardian.',
  });

  const rows: ActionRowBuilder<ButtonBuilder>[] = [];
  const row = new ActionRowBuilder<ButtonBuilder>();
  const id = String(ev._id);
  if (!st && ev.type !== 'race') {
    row.addComponents(
      new ButtonBuilder()
        .setCustomId(customId(PREFIX, 'attend', id))
        .setLabel(free === 0 && ev.type === 'practice' ? 'Join waiting list' : 'Attend')
        .setEmoji('✅')
        .setStyle(ButtonStyle.Success)
        .setDisabled(free === 0 && ev.type !== 'practice'),
      new ButtonBuilder()
        .setCustomId(customId(PREFIX, 'leave', id))
        .setLabel('Not attending')
        .setEmoji('❌')
        .setStyle(ButtonStyle.Secondary),
    );
  }
  const url = site(ev, ctx);
  if (url && st !== 'cancelled')
    row.addComponents(
      new ButtonBuilder()
        .setStyle(ButtonStyle.Link)
        .setLabel('Open on SDK website')
        .setURL(`${url}/portal/events?id=${id}`),
    );
  if (row.components.length) rows.push(row);
  return { embeds: [e], components: rows, allowedMentions: { parse: [] as const } };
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
    scheduledEndTime: new Date(start.getTime() + EVENT_HOURS * 3600_000),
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
function pingRole(ctx: BotContext, ev: KartEvent): string {
  return ev.type === 'practice'
    ? ctx.guild.roles.selfAssign.practiceSessions || ctx.guild.roles.sdkMember
    : ctx.guild.roles.sdkMember;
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
  // A draft (unpublished) event has nothing in Discord.
  if (ev.status === 'draft') {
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

  const post = await render(ctx, ev);
  let msg = await fetchMessage(ctx, ev.discord?.channelId, ev.discord?.messageId);
  if (msg) await msg.edit(post);
  else if (ev.status === 'upcoming') {
    const ch = await channel(ctx, 'eventCalendar');
    if (!ch) throw new Error('#event-calendar is not set in guild.json');
    msg = await ch.send(post);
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
      const role = pingRole(ctx, ev);
      const sent = await ann.send({
        content: `${role ? `<@&${role}> ` : ''}🏁 **New event: ${ev.name}** · ${ts(ev.startsAt, 'D')} · ${ev.circuit}\n${ev.type === 'race' ? 'Race entries are made by the Fixture & Event Officer.' : `**Sign up in ${msg.url}**`}`,
        allowedMentions: { roles: role ? [role] : [] },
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
    if (a && !a.content.startsWith('🚫'))
      await a.edit({
        content: `🚫 **Cancelled by SDK:** ~~${ev.name}~~ · ${ev.cancelled?.reason ?? ''}`.slice(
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

export async function attend(
  ctx: BotContext,
  member: GuildMember,
  id: string,
): Promise<BookResult> {
  const ev = await loadEvent(ctx, id);
  if (!ev || ev.status !== 'upcoming' || new Date(ev.startsAt).getTime() < Date.now())
    return { ok: false, text: 'This event is not open for sign-up.' };
  if (ev.type === 'race')
    return { ok: false, text: 'Race entries are made by the Fixture & Event Officer.' };
  const { account, staff } = await whoIs(ctx, member);
  const url = site(ev, ctx);
  if (!account)
    return {
      ok: false,
      text: `Please sign in to the SDK website once (with Discord), then try again.${url ? `\n${url}/signin` : ''}`,
    };
  if (account.membershipStatus !== 'active' && !staff)
    return { ok: false, text: 'Event sign-up is for active SDK members and staff.' };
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
      text: '🕒 The session is full, so you are on the **waiting list**. You move up automatically when a place frees.',
    };
  }
  if (junior) {
    const officers = await channel(ctx, 'officerText');
    await officers?.send({
      content: `⏳ A junior event booking for **${ev.name}** needs Safeguarding approval. Approve on the website: Staff → Events.`,
      allowedMentions: { parse: [] },
    });
    return {
      ok: true,
      text: '⏳ Thanks! Your place is held. The **Safeguarding Officer** will check with your parent or guardian, then confirm. You can see it in the Member Portal.',
    };
  }
  return {
    ok: true,
    text: `✅ You are booked on **${ev.name}**.${ev.feePence ? `\nPay ${gbp(ev.feePence)} to SDK by bank transfer: the bank details and your reference are in the Member Portal${url ? `: ${url}/portal/events?id=${id}` : ''}.` : ''}`,
  };
}

export async function leave(ctx: BotContext, member: GuildMember, id: string): Promise<BookResult> {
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
  if (mine.paid)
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

/* ── Reminders + lock ── */
async function tick(ctx: BotContext): Promise<void> {
  const now = Date.now();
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
            `⏰ **${ev.name}** starts in **${h} hour${h === 1 ? '' : 's'}** (${ts(ev.startsAt, 't')}) at ${ev.circuit}.\n${going.map((d) => `<@${d}>`).join(' ')}`.slice(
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
