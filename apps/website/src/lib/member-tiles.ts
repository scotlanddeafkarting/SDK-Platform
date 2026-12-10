import 'server-only';
import { connectDb } from './db';
import { getRoster, getRulesState, hasRole } from './discord-roster';
import { paymentState, type PaymentState } from './membership';
import { Account } from './models';
import { avatarUrl } from './auth/discord';

/** Only Discord's CDN is allowed as an image source. */
const safeAvatar = (u?: string) => (u && /^https:\/\/cdn\.discordapp\.com\//.test(u) ? u : undefined);
import type { MembershipStatus } from './rbac';

export interface MemberTile {
  discordId: string;
  displayName: string;
  avatarUrl: string;
  customPhoto: boolean;
  username: string;
  roles: string[];
  joinedAt: Date | null;
  kind: 'SDK Member' | 'Guest' | null;
  rules: { state: 'current' | 'old' | 'none'; version?: number; at?: Date };
  status: MembershipStatus | null;
  pay: PaymentState | null;
}

/** Discord roster (SDK Guardian) + rules acceptance + website membership, one tile per person. */
export async function getMemberTiles(): Promise<{ updatedAt: Date | null; total: number; tiles: MemberTile[] }> {
  const roster = await getRoster();
  if (!roster) return { updatedAt: null, total: 0, tiles: [] };
  const ids = roster.members.map((m) => m.discordId);
  const rules = await getRulesState(ids);
  await connectDb();
  const accounts = ids.length ? await Account.find({ discordId: { $in: ids } }, { discordId: 1, discordAvatar: 1, profilePhoto: 1, membershipStatus: 1, membershipPaidAt: 1, membershipExpiresAt: 1 }).lean() : [];
  const byId = new Map(accounts.map((a) => [a.discordId, a]));
  const tiles = roster.members.map((m): MemberTile => {
    const acc = rules.accepted.get(m.discordId);
    const current = acc && (rules.currentVersion === null || acc.version >= rules.currentVersion);
    const a = byId.get(m.discordId);
    const status = (a?.membershipStatus as MembershipStatus | undefined) ?? null;
    return {
      discordId: m.discordId, displayName: m.displayName, customPhoto: Boolean(a?.profilePhoto?.startsWith('data:image/')), avatarUrl: (a?.profilePhoto?.startsWith('data:image/') ? a.profilePhoto : undefined) ?? safeAvatar(m.avatarUrl) ?? avatarUrl(m.discordId, a?.discordAvatar ?? null), username: m.username, roles: m.roles, joinedAt: m.joinedAt,
      kind: hasRole(m, 'SDK Member') ? 'SDK Member' : hasRole(m, 'Guest') ? 'Guest' : null,
      rules: acc ? { state: current ? 'current' : 'old', version: acc.version, at: acc.acceptedAt } : { state: 'none' },
      status,
      pay: status ? paymentState(status, a?.membershipPaidAt, a?.membershipExpiresAt) : null,
    };
  });
  return { updatedAt: roster.updatedAt, total: roster.total, tiles };
}

export const MEMBER_FILTERS = [
  ['', 'All', () => true],
  ['members', 'SDK Members', (t: MemberTile) => t.kind === 'SDK Member'],
  ['guests', 'Guests', (t: MemberTile) => t.kind === 'Guest'],
  ['rules', 'Rules not accepted', (t: MemberTile) => t.rules.state !== 'current'],
  ['due', 'Renewal due', (t: MemberTile) => t.pay?.label.startsWith('Renewal due') ?? false],
  ['expired', 'Expired', (t: MemberTile) => t.pay?.tone === 'red'],
  ['noacc', 'No website account', (t: MemberTile) => t.status === null],
] as const;
