/**
 * Server (guild) configuration.
 *
 * All Discord channel, role and emoji IDs live in `config/guild.json`.
 * Code never contains raw IDs — it always uses names such as
 * `findChannel(guild, 'sdkRules')`.
 */
import { readFileSync } from 'node:fs';
import { z } from 'zod';

/** A required Discord ID. */
const id = z.string().regex(/^\d{17,20}$/, 'must be a Discord ID (17–20 digits)');

/** An ID that may be left empty until the feature that needs it is built. */
const optionalId = z.union([id, z.literal('')]);

/** Custom emoji in Discord format, e.g. <:sdk_logo:123…> or <a:flag:123…>. */
const customEmoji = z.union([
  z.string().regex(/^<a?:\w{2,32}:\d{17,20}>$/, 'must look like <:name:id>'),
  z.literal(''),
]);

/**
 * Channels are grouped by category, using any names you like:
 *   { "welcomeAndSdkServer": { "welcome": "123…" }, … }
 * The bot finds a channel by its name (e.g. "sdkRules") in any category,
 * so you can rename or move categories without changing code.
 * Channel names must be unique across all categories.
 */
const channelsSchema = z.record(z.string(), z.record(z.string(), optionalId));

const rolesSchema = z.object({
  // Club roles are required: permission checks depend on them.
  sdkFounder: id,
  admins: id,
  chairperson: id,
  secretary: id,
  treasurer: id,
  trustees: id,
  volunteer: id,
  sdkMember: id,
  sdkJuniorMember: id,
  guest: id,
  // Officer roles (SDK organisational structure). Empty until created in Discord.
  offices: z
    .object({
      fixturesEventsOfficer: optionalId.default(''),
      safeguardingOfficer: optionalId.default(''),
      mensTeamCaptain: optionalId.default(''),
      womensTeamCaptain: optionalId.default(''),
      mensTeamManager: optionalId.default(''),
      womensTeamManager: optionalId.default(''),
      socialMediaOfficer: optionalId.default(''),
    })
    .prefault({}),
  // Opt-in notification roles (#choose-your-roles).
  selfAssign: z.object({
    sdkNews: optionalId,
    agmMeetings: optionalId,
    practiceSessions: optionalId,
  }),
});

type Channels = z.infer<typeof channelsSchema>;

/** A channel reference such as "sdkInformation.announcement". */
const channelPath = z.string().regex(/^\w+\.\w+$/, 'must look like "category.channel"');

export const guildConfigSchema = z
  .object({
    guildId: id,
    channels: channelsSchema,
    /** Categories whose messages are never copied to the message log (e.g. "sdkOfficers"). */
    privateCategories: z.array(z.string()).default([]),
    roles: rolesSchema,
    emojis: z.record(z.string(), customEmoji).default({}),
    notifications: z
      .object({
        sdkNews: channelPath,
        agmMeetings: channelPath,
        practiceSessions: channelPath,
      })
      .partial()
      .default({}),
  })
  .superRefine((config, ctx) => {
    // Channel names must be unique so name lookup is unambiguous.
    const seen = new Map<string, string>();
    for (const [category, group] of Object.entries(config.channels)) {
      for (const name of Object.keys(group)) {
        const first = seen.get(name);
        if (first !== undefined) {
          ctx.addIssue({
            code: 'custom',
            path: ['channels', category, name],
            message: `channel name "${name}" is also used in "${first}"; names must be unique`,
          });
        } else seen.set(name, category);
      }
    }
    for (const [index, category] of config.privateCategories.entries()) {
      if (!(category in config.channels)) {
        ctx.addIssue({
          code: 'custom',
          path: ['privateCategories', index],
          message: `"${category}" is not a category in "channels"`,
        });
      }
    }
    // Every notification must point at a channel that exists in "channels".
    for (const [key, target] of Object.entries(config.notifications)) {
      if (target === undefined) continue;
      if (resolveChannelPath(config.channels, target) === undefined) {
        ctx.addIssue({
          code: 'custom',
          path: ['notifications', key],
          message: `"${target}" is not a channel in "channels"`,
        });
      }
    }
  });

export type GuildConfig = z.infer<typeof guildConfigSchema>;

/** Thrown when guild.json is missing or invalid. */
export class GuildConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GuildConfigError';
  }
}

/**
 * Look up a channel ID from a "category.channel" path.
 * Returns undefined if the path does not exist (empty string if not filled in yet).
 */
export function resolveChannelPath(channels: Channels, target: string): string | undefined {
  const [category, channel] = target.split('.');
  if (category === undefined || channel === undefined) return undefined;
  const group = (channels as Record<string, Record<string, string> | undefined>)[category];
  return group?.[channel];
}

/**
 * Find a channel ID by its name, in any category. Returns '' when the
 * channel is not in guild.json or not filled in, so callers can skip safely.
 */
export function findChannel(config: Pick<GuildConfig, 'channels'>, name: string): string {
  for (const group of Object.values(config.channels)) {
    const value = group[name];
    if (value !== undefined) return value;
  }
  return '';
}

/** Validate already-parsed JSON. Pure function so it is easy to test. */
export function parseGuildConfig(raw: unknown): GuildConfig {
  const result = guildConfigSchema.safeParse(raw);
  if (!result.success) {
    const problems = result.error.issues.map(
      (issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`,
    );
    throw new GuildConfigError(`Invalid guild config:\n  - ${problems.join('\n  - ')}`);
  }
  return result.data;
}

/** Read and validate a guild config file (absolute path). */
export function loadGuildConfig(fullPath: string): GuildConfig {
  let text: string;
  try {
    text = readFileSync(fullPath, 'utf8');
  } catch {
    throw new GuildConfigError(
      `Could not read ${fullPath}. Copy config/guild.example.json to that path and fill in the IDs.`,
    );
  }

  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new GuildConfigError(`${fullPath} is not valid JSON: ${reason}`);
  }
  return parseGuildConfig(json);
}

/** Every configured channel and role ID with a readable name, for /config check. */
export function listConfiguredIds(config: GuildConfig): {
  channels: { name: string; id: string }[];
  roles: { name: string; id: string }[];
} {
  const channels = Object.entries(config.channels).flatMap(([category, group]) =>
    Object.entries(group).map(([name, value]) => ({ name: `${category}.${name}`, id: value })),
  );

  const { selfAssign, offices, ...clubRoles } = config.roles;
  const roles = [
    ...Object.entries(clubRoles).map(([name, value]) => ({ name, id: value })),
    ...Object.entries(offices).map(([name, value]) => ({ name: `offices.${name}`, id: value })),
    ...Object.entries(selfAssign).map(([name, value]) => ({
      name: `selfAssign.${name}`,
      id: value,
    })),
  ];
  return { channels, roles };
}
