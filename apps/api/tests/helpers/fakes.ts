import { readFileSync } from 'node:fs';
import { parseGuildConfig, type GuildConfig } from '@sdk/shared/guild';
import { pino } from 'pino';
import { buildApp } from '../../src/app.js';
import type { NewSession, Session, SessionStore } from '../../src/auth/sessionStore.js';
import { hashToken, newToken } from '../../src/auth/sessionStore.js';
import { parseEnv } from '../../src/config/env.js';
import type { DiscordApi, DiscordGuildMember, DiscordUser } from '../../src/discord/discordApi.js';
import type { ApiDeps } from '../../src/types.js';

export const fakeId = (n: number): string => `2000000000000000${String(n).padStart(3, '0')}`;

/** Valid guild config from the bot's example file, blanks filled with fake IDs. */
export function makeGuild(): GuildConfig {
  const example = JSON.parse(
    readFileSync(new URL('../../../bot/config/guild.example.json', import.meta.url), 'utf8'),
  ) as Record<string, unknown>;
  let n = 1;
  const fill = (value: unknown): unknown => {
    if (typeof value === 'string') return value === '' ? fakeId(n++) : value;
    if (Array.isArray(value)) return value;
    if (typeof value === 'object' && value !== null) {
      return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, fill(v)]));
    }
    return value;
  };
  return parseGuildConfig(fill({ ...example, notifications: {} }));
}

export const HUB = 'http://localhost:3000';

export const testEnv = parseEnv({
  DISCORD_TOKEN: 'x'.repeat(72),
  DISCORD_CLIENT_ID: '1562880881377415309',
  DISCORD_CLIENT_SECRET: 's'.repeat(32),
  DISCORD_REDIRECT_URI: 'http://localhost:4000/auth/discord/callback',
  MONGODB_URI: 'mongodb://127.0.0.1:27017/test',
  SESSION_SECRET: 'k'.repeat(40),
  HUB_URL: HUB,
  NODE_ENV: 'test',
});

/** In-memory session store with the same behaviour as the MongoDB one. */
export class MemorySessionStore implements SessionStore {
  readonly byHash = new Map<string, Session>();
  private next = 1;

  create(data: NewSession) {
    const token = newToken();
    const session: Session = { ...data, id: String(this.next++) };
    this.byHash.set(hashToken(token), session);
    return Promise.resolve({ token, session: { ...session } });
  }
  findByToken(token: string, now = new Date()) {
    const session = this.byHash.get(hashToken(token));
    return Promise.resolve(
      session !== undefined && session.expiresAt > now ? { ...session } : null,
    );
  }
  updateRoles(id: string, roleIds: string[], isServerOwner: boolean, at: Date) {
    for (const session of this.byHash.values()) {
      if (session.id === id) Object.assign(session, { roleIds, isServerOwner, rolesCheckedAt: at });
    }
    return Promise.resolve();
  }
  delete(id: string) {
    for (const [hash, session] of this.byHash) if (session.id === id) this.byHash.delete(hash);
    return Promise.resolve();
  }
  /** Test helper: pretend the roles were last checked long ago. */
  ageAll(minutes: number) {
    for (const session of this.byHash.values()) {
      session.rolesCheckedAt = new Date(Date.now() - minutes * 60_000);
    }
  }
}

export class FakeDiscord implements DiscordApi {
  user: DiscordUser = { id: fakeId(900), username: 'jamie', globalName: 'Jamie', avatar: null };
  member: DiscordGuildMember | null = { roleIds: [], nick: 'Jamie Mackenzie' };
  ownerId = fakeId(999);
  failExchange = false;

  authorizeUrl(state: string) {
    return `https://discord.com/oauth2/authorize?state=${state}`;
  }
  exchangeCode() {
    return this.failExchange ? Promise.reject(new Error('Discord down')) : Promise.resolve('token');
  }
  getCurrentUser() {
    return Promise.resolve(this.user);
  }
  getGuildMember() {
    return Promise.resolve(this.member);
  }
  getGuildOwnerId() {
    return Promise.resolve(this.ownerId);
  }
}

export async function makeApp(overrides: Partial<ApiDeps> = {}) {
  const guild = makeGuild();
  const discord = new FakeDiscord();
  const sessions = new MemorySessionStore();
  const audits: { actorId: string; action: string; details?: string | null }[] = [];
  const app = await buildApp({
    env: testEnv,
    guild,
    logger: pino({ level: 'silent' }),
    discord,
    sessions,
    audit: (entry) => {
      audits.push(entry);
      return Promise.resolve();
    },
    databaseStatus: () => 'connected',
    version: '0.1.0-test',
    ...overrides,
  });
  return { app, guild, discord, sessions, audits };
}
