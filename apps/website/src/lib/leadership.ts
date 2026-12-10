import 'server-only';
import { avatarUrl } from './auth/discord';
import { TrusteeRecord, checkTone, type TrusteeRecordDoc } from './board';
import { connectDb } from './db';
import { getRoster } from './discord-roster';
import { listManagement, type ManagementCard } from './management';
import { Account, AuditLog } from './models';

export type CheckTone = 'green' | 'amber' | 'red' | 'grey';
export interface Check { label: string; text: string; tone: CheckTone }
export interface TeamTile {
  profile: ManagementCard;
  record: Partial<TrusteeRecordDoc>;
  vacant: boolean;
  account: { sdkAccountId: string; name: string; username: string; photo: string } | null;
  checks: Check[];
  missing: boolean;
}

const d = (v?: Date | null) => (v ? new Date(v).toLocaleDateString('en-GB', { timeZone: 'Europe/London' }) : '');
const norm = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '');
export const LEVEL_LABEL = { trustee: 'Trustee', officer: 'Officer', racing: 'Racing staff' } as const;

/** Every position (Public profiles list) with its check record, linked account and Discord role match. */
export async function listTeam(): Promise<TeamTile[]> {
  await connectDb();
  const profiles = await listManagement({ publishedOnly: false });
  const records = new Map((await TrusteeRecord.find({ profileId: { $in: profiles.map((p) => p.id) } }).lean()).map((r) => [r.profileId, r]));
  const accIds = [...records.values()].map((r) => r.accountId).filter((x): x is string => Boolean(x));
  const accounts = new Map((accIds.length ? await Account.find({ sdkAccountId: { $in: accIds } }, { sdkAccountId: 1, discordId: 1, discordUsername: 1, discordDisplayName: 1, discordAvatar: 1, profilePhoto: 1 }).lean() : []).map((a) => [a.sdkAccountId, a]));
  const roster = await getRoster();
  const rolesOf = new Map((roster?.members ?? []).map((m) => [m.discordId, m.roles]));

  return profiles.map((p) => {
    const r: Partial<TrusteeRecordDoc> = records.get(p.id) ?? {};
    const a = r.accountId ? accounts.get(r.accountId) : undefined;
    const vacant = !p.name.trim();
    const checks: Check[] = [];
    // PVG
    if (r.pvgRequired === false) checks.push({ label: 'PVG', text: 'Not required for this role', tone: 'grey' });
    else if (r.pvgStatus === 'done') { const t = checkTone(true, r.pvgRenewalDue); checks.push({ label: 'PVG', text: r.pvgRenewalDue ? `Done · renew ${d(r.pvgRenewalDue)}` : 'Done', tone: t }); }
    else checks.push({ label: 'PVG', text: r.pvgStatus === 'applied' ? 'Applied' : 'Not recorded', tone: r.pvgStatus === 'applied' ? 'amber' : 'red' });
    // Code of Conduct
    checks.push(r.cocStatus === 'signed' ? { label: 'Code of Conduct', text: `Signed${r.cocDate ? ` ${d(r.cocDate)}` : ''}`, tone: 'green' } : { label: 'Code of Conduct', text: 'Not signed', tone: 'red' });
    // Conflict of interest (trustees)
    if (p.group === 'trustee') checks.push(r.coiStatus === 'declared' ? { label: 'Conflict of interest', text: `Declared${r.coiDate ? ` ${d(r.coiDate)}` : ''}`, tone: 'green' } : { label: 'Conflict of interest', text: 'Due', tone: 'amber' });
    // Training
    if (r.trainingStatus === 'done') checks.push({ label: 'Safeguarding training', text: `Done${r.trainingDate ? ` ${d(r.trainingDate)}` : ''}`, tone: checkTone(true, r.trainingRenewalDue) });
    else checks.push({ label: 'Safeguarding training', text: r.trainingStatus === 'booked' ? 'Booked' : 'Needed', tone: r.trainingStatus === 'booked' ? 'amber' : 'red' });
    // Discord role match
    if (!a) checks.push({ label: 'Discord role', text: vacant ? '—' : 'SDK account not linked', tone: vacant ? 'grey' : 'amber' });
    else {
      const roles = rolesOf.get(a.discordId);
      if (!roles) checks.push({ label: 'Discord role', text: 'Not in snapshot', tone: 'grey' });
      else checks.push(roles.some((x) => norm(x) === norm(p.position)) ? { label: 'Discord role', text: 'Match', tone: 'green' } : { label: 'Discord role', text: `Missing “${p.position}” role`, tone: 'amber' });
    }
    return {
      profile: p, record: r, vacant,
      account: a ? { sdkAccountId: a.sdkAccountId, name: a.discordDisplayName ?? a.discordUsername, username: a.discordUsername, photo: a.profilePhoto?.startsWith('data:image/') ? a.profilePhoto : avatarUrl(a.discordId, a.discordAvatar ?? null) } : null,
      checks: vacant ? [] : checks,
      missing: !vacant && checks.some((c) => c.tone === 'red' || c.tone === 'amber'),
    };
  });
}

export async function leadershipHistory(limit = 8) {
  await connectDb();
  return AuditLog.find({ action: /^leadership\./ }, { action: 1, reason: 1, after: 1, before: 1, createdAt: 1 }).sort({ createdAt: -1 }).limit(limit).lean();
}
