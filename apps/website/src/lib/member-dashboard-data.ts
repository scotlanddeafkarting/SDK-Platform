import 'server-only';
import { portalAnnouncements, shownAt } from './announcements';
import type { CurrentUser } from './auth/session';
import type { WidgetView } from './dashboard-data';
import { connectDb } from './db';
import { getRulesState } from './discord-roster';
import { canSee, latest, PolicyAcceptance, SdkDocument } from './documents';
import { memberPayments } from './finance/reports';
import { Championship, Driver, KartEvent, standings } from './karting';
import { paymentState } from './membership';
import { Account } from './models';
import { MEMBERSHIP_STATUS_LABELS } from './rbac';

const day = (d: Date) => new Date(d).toLocaleDateString('en-GB', { timeZone: 'Europe/London', weekday: 'short', day: 'numeric', month: 'short' });
const gbp = (p: number) => `£${(p / 100).toLocaleString('en-GB', { maximumFractionDigits: 2 })}`;
const ord = (n: number) => `${n}${['th', 'st', 'nd', 'rd'][n % 100 >= 11 && n % 100 <= 13 ? 0 : Math.min(n % 10, 4) % 4] ?? 'th'}`;

/** Builds only the member's chosen widgets. Each loads on its own; a failure shows "Unavailable", never breaks the page. */
export async function loadMemberWidgets(ids: string[], user: CurrentUser): Promise<Map<string, WidgetView>> {
  await connectDb();
  const acc = await Account.findOne({ sdkAccountId: user.accountId }, { membershipPaidAt: 1, membershipExpiresAt: 1, membershipCategory: 1 }).lean();
  const driverP = acc ? Driver.findOne({ accountId: String(acc._id) }).lean() : Promise.resolve(null);
  const champsP = driverP.then((d) => (d ? Championship.find({ 'rounds.results.driverId': String(d._id) }).sort({ season: -1, createdAt: -1 }).lean() : []));
  const pay = paymentState(user.membershipStatus, acc?.membershipPaidAt, acc?.membershipExpiresAt);

  const loaders: Record<string, () => Promise<WidgetView>> = {
    todo: async () => {
      const lines: WidgetView['lines'] = [];
      const rules = await getRulesState([user.discordId]);
      const r = rules.accepted.get(user.discordId);
      if (!r) lines.push({ text: 'Accept the SDK rules in Discord (#sdk-rules)', tone: 'red' });
      else if (rules.currentVersion && r.version < rules.currentVersion) lines.push({ text: `Accept the updated rules (v${rules.currentVersion}) in Discord`, tone: 'amber' });
      const docs = (await SdkDocument.find({ requiresAcceptance: true, status: 'approved' }, { title: 1, visibility: 1, status: 1, versions: 1 }).lean()).filter((d) => canSee(d, user));
      const accepted = new Set((await PolicyAcceptance.find({ accountId: user.accountId }, { documentId: 1, version: 1 }).lean()).map((a) => `${a.documentId}:${a.version}`));
      for (const d of docs) if (!accepted.has(`${String(d._id)}:${latest(d)?.v}`)) lines.push({ text: `Read and accept: ${d.title}`, tone: 'amber' });
      if (user.membershipStatus === 'awaiting_payment') lines.push({ text: 'Pay your membership fee', tone: 'amber' });
      if (pay?.label.startsWith('Renewal due')) lines.push({ text: 'Renew your membership', tone: 'amber' });
      if (!lines.length) lines.push({ text: 'Nothing to do — you are all up to date', tone: 'green' });
      return { value: lines[0]?.tone === 'green' ? '0' : String(lines.length), lines, href: '/portal/documents', linkLabel: 'Documents' };
    },
    membership: async () => ({ value: MEMBERSHIP_STATUS_LABELS[user.membershipStatus], lines: [...(pay ? [{ text: pay.label, tone: pay.tone }] : []), { text: `${user.sdkMemberId}${acc?.membershipCategory ? ` · ${acc.membershipCategory}` : ''}`, tone: 'grey' as const }], href: '/portal/membership', linkLabel: 'Details' }),
    card: async () => ({ lines: [{ text: `Member ${user.sdkMemberId} — show it at the track or SDK events`, tone: 'blue' }], href: '/portal/card', linkLabel: 'Open card' }),
    events: async () => {
      const [ev, d] = await Promise.all([KartEvent.find({ status: 'upcoming', startsAt: { $gte: new Date() } }, { name: 1, startsAt: 1, circuit: 1, registrations: 1 }).sort({ startsAt: 1 }).limit(3).lean(), driverP]);
      const id = d ? String(d._id) : null;
      return { value: String(ev.length), lines: ev.length ? ev.map((e) => { const booked = !!id && e.registrations.some((r) => r.driverId === id); return { text: `${day(e.startsAt)} · ${e.name} — ${booked ? 'booked' : 'not booked'}`, tone: booked ? 'green' as const : 'amber' as const }; }) : [{ text: 'No upcoming events yet', tone: 'grey' }], href: '/portal/events', linkLabel: 'Events' };
    },
    results: async () => {
      const [d, champs] = await Promise.all([driverP, champsP]);
      if (!d) return { lines: [{ text: 'No driver record linked to your account yet', tone: 'grey' }], href: '/portal/results', linkLabel: 'Results' };
      const rows = champs.flatMap((c) => c.rounds.filter((r) => r.status === 'published').flatMap((r) => r.results.filter((x) => x.driverId === String(d._id)).map((x) => ({ c: c.name, r: r.name, x, at: r.publishedAt ?? c.createdAt }))))
        .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime()).slice(0, 3);
      return { value: rows[0] ? (rows[0].x.status === 'finished' && rows[0].x.position ? `P${rows[0].x.position}` : rows[0].x.status.toUpperCase()) : '—',
        lines: rows.length ? rows.map((o) => ({ text: `${o.c} · ${o.r} · ${o.x.status === 'finished' ? `P${o.x.position}` : o.x.status.toUpperCase()}${o.x.points ? ` · ${o.x.points} pts` : ''}`, tone: 'blue' as const })) : [{ text: 'No published results yet', tone: 'grey' }], href: '/portal/results', linkLabel: 'All results' };
    },
    champ: async () => {
      const [d, champs] = await Promise.all([driverP, champsP]);
      const c = champs[0];
      if (!d || !c) return { lines: [{ text: 'Not in a championship yet', tone: 'grey' }], href: '/portal/championship', linkLabel: 'Standings' };
      const table = standings(c); const i = table.findIndex((s) => s.driverId === String(d._id));
      return { value: i >= 0 ? ord(i + 1) : '—', lines: [{ text: `${c.name} ${c.season}${i >= 0 ? ` · ${table[i]!.total} pts` : ''}`, tone: 'blue' }, ...(c.standingsPublished ? [] : [{ text: 'Provisional — not yet published', tone: 'amber' as const }])], href: '/portal/championship', linkLabel: 'Standings' };
    },
    team: async () => {
      const d = await driverP;
      return { lines: d ? [{ text: `Driver #${d.number} · ${d.category === 'junior' ? 'Junior' : 'Adult'}${d.selectionGroup ? ` · ${d.selectionGroup === 'men' ? 'Men’s' : 'Women’s'} squad` : ''}`, tone: 'blue' }] : [{ text: 'No team assignment yet', tone: 'grey' }], href: '/portal/team', linkLabel: 'Team' };
    },
    ann: async () => {
      const anns = await portalAnnouncements(user, 3);
      return { lines: anns.length ? anns.map((a) => ({ text: `${a.title} · ${day(shownAt(a))}`, tone: 'grey' as const })) : [{ text: 'No news yet', tone: 'grey' }], href: '/portal/notifications', linkLabel: 'All news' };
    },
    pay: async () => {
      const { txs } = await memberPayments(user.accountId);
      const owed = txs.filter((t) => t.status === 'outstanding');
      const sum = owed.reduce((s, t) => s + t.amountPence, 0);
      return { value: gbp(sum), lines: [{ text: owed.length ? `${owed.length} payment${owed.length === 1 ? '' : 's'} outstanding` : 'Nothing outstanding', tone: owed.length ? 'amber' : 'green' }], href: '/portal/payments', linkLabel: 'History' };
    },
    profile: async () => ({ lines: [{ text: `Picture: ${user.profilePhoto ? 'your SDK photo' : 'your Discord picture'}`, tone: 'grey' }, { text: 'Photo, contact and communication preferences', tone: 'grey' }], href: '/portal/profile', linkLabel: 'Edit' }),
  };
  const out = new Map<string, WidgetView>();
  await Promise.all(ids.map(async (id) => {
    const fn = loaders[id];
    if (!fn) return;
    try { out.set(id, await fn()); } catch { out.set(id, { value: '—', lines: [{ text: 'Unavailable right now', tone: 'grey' }] }); }
  }));
  return out;
}
