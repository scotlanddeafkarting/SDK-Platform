/**
 * The Discord calls SDK API needs. Only official Discord API endpoints are used
 * (https://discord.com/developers/docs). Behind an interface so tests can use a fake.
 */
const API = 'https://discord.com/api/v10';
const TIMEOUT_MS = 10_000;

export interface DiscordUser {
  id: string;
  username: string;
  globalName: string | null;
  avatar: string | null;
}

export interface DiscordGuildMember {
  roleIds: string[];
  nick: string | null;
}

export interface DiscordApi {
  /** Build the "Log in with Discord" page address. */
  authorizeUrl(state: string): string;
  /** Swap the one-time code from Discord for a short-lived user access token. */
  exchangeCode(code: string): Promise<string>;
  /** Who is logging in (needs the user access token). */
  getCurrentUser(accessToken: string): Promise<DiscordUser>;
  /** The person's roles in the SDK server, or null if they are not in it. */
  getGuildMember(guildId: string, userId: string): Promise<DiscordGuildMember | null>;
  /** The server owner's Discord ID. */
  getGuildOwnerId(guildId: string): Promise<string>;
}

export class DiscordApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = 'DiscordApiError';
  }
}

interface Credentials {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  botToken: string;
}

async function readJson(response: Response, what: string): Promise<unknown> {
  if (!response.ok) {
    throw new DiscordApiError(`Discord ${what} failed (${response.status})`, response.status);
  }
  return response.json();
}

export function createDiscordApi(creds: Credentials): DiscordApi {
  const ownerCache = new Map<string, string>();
  const botHeaders = { Authorization: `Bot ${creds.botToken}` };

  return {
    authorizeUrl(state) {
      const params = new URLSearchParams({
        client_id: creds.clientId,
        redirect_uri: creds.redirectUri,
        response_type: 'code',
        scope: 'identify',
        state,
        prompt: 'none',
      });
      return `https://discord.com/oauth2/authorize?${params.toString()}`;
    },

    async exchangeCode(code) {
      const response = await fetch(`${API}/oauth2/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          code,
          redirect_uri: creds.redirectUri,
          client_id: creds.clientId,
          client_secret: creds.clientSecret,
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      const data = (await readJson(response, 'token exchange')) as { access_token?: unknown };
      if (typeof data.access_token !== 'string') {
        throw new DiscordApiError('Discord token exchange returned no token', 502);
      }
      return data.access_token;
    },

    async getCurrentUser(accessToken) {
      const response = await fetch(`${API}/users/@me`, {
        headers: { Authorization: `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      const data = (await readJson(response, 'user lookup')) as {
        id: string;
        username: string;
        global_name?: string | null;
        avatar?: string | null;
      };
      return {
        id: data.id,
        username: data.username,
        globalName: data.global_name ?? null,
        avatar: data.avatar ?? null,
      };
    },

    async getGuildMember(guildId, userId) {
      const response = await fetch(`${API}/guilds/${guildId}/members/${userId}`, {
        headers: botHeaders,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (response.status === 404) return null;
      const data = (await readJson(response, 'member lookup')) as {
        roles: string[];
        nick?: string | null;
      };
      return { roleIds: data.roles, nick: data.nick ?? null };
    },

    async getGuildOwnerId(guildId) {
      const cached = ownerCache.get(guildId);
      if (cached !== undefined) return cached;
      const response = await fetch(`${API}/guilds/${guildId}`, {
        headers: botHeaders,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      const data = (await readJson(response, 'server lookup')) as { owner_id: string };
      ownerCache.set(guildId, data.owner_id);
      return data.owner_id;
    },
  };
}

/** Discord's CDN address for a profile picture. */
export function avatarUrl(user: { id: string; avatar: string | null }): string | null {
  return user.avatar === null
    ? null
    : `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png?size=128`;
}
