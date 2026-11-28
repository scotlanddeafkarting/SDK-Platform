import type { GuildConfig } from '@sdk/shared/guild';
import type { Logger } from '@sdk/shared/logger';
import type { MemberAccess } from '@sdk/shared/permissions';
import type { NewAuditEntry } from '@sdk/shared/models/audit';
import type { Session, SessionStore } from './auth/sessionStore.js';
import type { Env } from './config/env.js';
import type { DiscordApi } from './discord/discordApi.js';

/** Everything the API needs, passed in so tests can swap parts for fakes. */
export interface ApiDeps {
  env: Env;
  guild: GuildConfig;
  logger: Logger;
  discord: DiscordApi;
  sessions: SessionStore;
  audit: (entry: Omit<NewAuditEntry, 'source'>) => Promise<void>;
  databaseStatus: () => string;
  version: string;
}

/** Who is making the request (set by the authenticate hook). */
export interface AuthContext {
  session: Session;
  access: MemberAccess;
}

declare module 'fastify' {
  interface FastifyRequest {
    auth: AuthContext | null;
  }
}
