import 'server-only';
import type { CurrentUser } from './auth/session';
import { adminDiscordIds, env } from './env';

export function isDeveloperPreview(user: CurrentUser): boolean {
 return process.env.NODE_ENV === 'development' && ['localhost','127.0.0.1','[::1]'].includes(new URL(env().APP_URL).hostname) && adminDiscordIds().has(user.discordId);
}

export function hasMemberAccess(user: CurrentUser): boolean {
 return isDeveloperPreview(user) || (user.membershipStatus === 'active' && user.inGuild && user.permissions.includes('portal.access'));
}
