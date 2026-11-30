/**
 * Message log helpers: which channels are logged, text formatting, and
 * working out who deleted a message. Pure functions where possible (tested).
 */
import { findChannel, type GuildConfig } from '../../config/guild.js';

export const NOT_AVAILABLE = '*Text not available (sent before the bot started)*';

/** Log channels: never logged, wherever they sit. */
const LOG_CHANNELS = [
  'botAuditLogs',
  'moderatorLogs',
  'sdkRulesLog',
  'membershipLogs',
  'discordCommunityUpdatesLog',
];

/**
 * Channels whose messages are never logged: every channel in a private
 * category (guild.json "privateCategories") and the log channels.
 */
export function excludedChannelIds(config: GuildConfig): Set<string> {
  const ids = [
    ...config.privateCategories.flatMap((category) =>
      Object.values(config.channels[category] ?? {}),
    ),
    ...LOG_CHANNELS.map((name) => findChannel(config, name)),
  ];
  return new Set(ids.filter((id) => id !== ''));
}

/** Report channels (text and video) are private: their messages are never copied to the log. */
export const REPORT_CHANNEL_PREFIX = 'report-case-';

export function isReportChannel(channel: object): boolean {
  return (
    'name' in channel &&
    typeof channel.name === 'string' &&
    (channel.name.startsWith(REPORT_CHANNEL_PREFIX) || channel.name.startsWith('Report Case #'))
  );
}

/** True if a message in this channel (or a thread inside it) should be logged. */
export function shouldLogChannel(
  excluded: ReadonlySet<string>,
  channelId: string,
  parentId: string | null,
): boolean {
  return !excluded.has(channelId) && (parentId === null || !excluded.has(parentId));
}

/** Maximum characters of message text shown in a log entry. */
export const MAX_LOG_TEXT = 1500;

/**
 * Show message text as a Discord quote ("> " on each line).
 * `strike` crosses it out (used for the old text of an edit).
 */
export function quoteText(text: string | null | undefined, strike = false): string {
  if (text === null || text === undefined) return NOT_AVAILABLE;
  if (text.trim() === '') return '*(no text)*';
  const short = text.length > MAX_LOG_TEXT ? `${text.slice(0, MAX_LOG_TEXT)}…` : text;
  return short
    .split('\n')
    .map((line) => {
      if (line.trim() === '') return '>';
      return strike ? `> ~~${line}~~` : `> ${line}`;
    })
    .join('\n');
}

/** Fit text into an embed field (max 1024 characters). */
export function fieldText(text: string | null | undefined): string {
  if (text === null || text === undefined) return NOT_AVAILABLE;
  if (text.trim() === '') return '*(no text)*';
  return text.length > 1000 ? `${text.slice(0, 1000)}…` : text;
}

export interface DeleteAuditEntry {
  executorId: string | null;
  targetId: string | null;
  channelId: string | null;
  createdTimestamp: number;
}

export type Deleter =
  { kind: 'moderator'; id: string } | { kind: 'author'; id: string } | { kind: 'unknown' };

/**
 * Discord only records a deletion in the audit log when someone ELSE deletes
 * the message. So: a recent matching entry → that person; no entry → the
 * author probably deleted it themselves (shown by name); author unknown → "Unknown".
 */
export function pickDeleter(
  entries: readonly DeleteAuditEntry[],
  authorId: string | null,
  channelId: string,
  now: number,
  windowMs = 10_000,
): Deleter {
  if (authorId === null) return { kind: 'unknown' };
  const match = entries.find(
    (entry) =>
      entry.targetId === authorId &&
      entry.channelId === channelId &&
      now - entry.createdTimestamp <= windowMs &&
      entry.executorId !== null,
  );
  if (match?.executorId != null) return { kind: 'moderator', id: match.executorId };
  return { kind: 'author', id: authorId };
}

export function describeDeleter(deleter: Deleter): string {
  switch (deleter.kind) {
    case 'moderator':
    case 'author':
      return `<@${deleter.id}>`;
    case 'unknown':
      return 'Unknown';
  }
}

/* ── Purge transcripts ───────────────────────────────────────────── */

/** /purge notes who ran it, so the bulk-delete log can name them (the bot does the delete). */
const pendingPurges = new Map<string, { userId: string; at: number }>();

export function notePurge(channelId: string, userId: string, now = Date.now()): void {
  pendingPurges.set(channelId, { userId, at: now });
}

/** Who ran /purge in this channel in the last 30 seconds (used once). */
export function takePurge(channelId: string, now = Date.now()): string | null {
  const entry = pendingPurges.get(channelId);
  pendingPurges.delete(channelId);
  return entry !== undefined && now - entry.at <= 30_000 ? entry.userId : null;
}

export interface TranscriptMessage {
  createdAt: Date;
  authorId: string | null;
  authorName: string | null;
  content: string | null;
  attachments: string[];
}

function stamp(date: Date): string {
  // e.g. 29 Nov 2026 01:25 (UK time)
  return date.toLocaleString('en-GB', {
    timeZone: 'Europe/London',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** Plain-text record of every deleted message, oldest first. Pure function. */
export function buildTranscript(
  messages: readonly TranscriptMessage[],
  header: {
    channelName: string;
    deletedBy: string;
    at: Date;
    /** Defaults: "deleted messages", "Deleted by", "Deleted at". */
    title?: string;
    byLabel?: string;
    atLabel?: string;
  },
): string {
  const lines = [
    `SDK Guardian — ${header.title ?? 'deleted messages'}`,
    `Channel: #${header.channelName}`,
    `${header.byLabel ?? 'Deleted by'}: ${header.deletedBy}`,
    `${header.atLabel ?? 'Deleted at'}: ${stamp(header.at)}`,
    `Messages: ${messages.length}`,
    '',
  ];
  const sorted = [...messages].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  for (const message of sorted) {
    const who =
      message.authorId === null
        ? 'Unknown'
        : `${message.authorName ?? 'Unknown'} (${message.authorId})`;
    const text = message.content === null ? '[text not available]' : message.content || '[no text]';
    lines.push(`[${stamp(message.createdAt)}] ${who}`);
    lines.push(...text.split('\n').map((line) => `  ${line}`));
    if (message.attachments.length > 0)
      lines.push(`  Attachments: ${message.attachments.join(', ')}`);
    lines.push('');
  }
  return lines.join('\n');
}
