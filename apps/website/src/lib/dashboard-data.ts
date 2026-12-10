import 'server-only';
import type { CurrentUser } from './auth/session';
import { connectDb } from './db';
import { countUnclaimed } from './discord-reports';
import { Enquiry } from './enquiries';
import { currentFinancialYear, summary } from './finance/reports';
import { KartEvent, Championship } from './karting';
import { getMemberTiles } from './member-tiles';
import { Meeting } from './meetings';
import { Account } from './models';
import { checkPlatform } from './platform';
import { DEFAULT_ROLES } from './rbac';
import { SafeguardingReport } from './safeguarding';
import { Vote } from './votes';
import { Announcement } from './announcements';

export type Tone = 'green' | 'amber' | 'red' | 'blue' | 'grey';
export interface WidgetView { membership?: {members:number;guests:number;other:number}; value?: string; lines: { text: string; tone: Tone }[]; href?: string; linkLabel?: string }

const day = (d: Date) => new Date(d).toLocaleDateString('en-GB', { timeZone: 'Europe/London', weekday: 'short', day: 'numeric', month: 'short' });
const gbp = (p: number) => `£${(p / 100).toLocaleString('en-GB', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

/** Builds only the widgets in the layout. Each loader is isolated: one failure shows "Unavailable", never breaks the page. */
export async function loadWidgets(ids: string[], user: CurrentUser): Promise<Map<string, WidgetView>> {
  await connectDb();
  const need = new Set(ids);
  const tilesP = need.has('action') || need.has('members') || need.has('renew') ? getMemberTiles() : null;
  const loaders: Record<string, () => Promise<WidgetView>> = {
    action: async () => {
      const { tiles } = await tilesP!;
      const rules = tiles.filter((t) => t.rules.state !== 'current').length;
      const awaiting = tiles.filter((t) => t.status === 'awaiting_payment').length;
      const expired = tiles.filter((t) => t.pay?.tone === 'red').length;
      const due = tiles.filter((t) => t.pay?.label.startsWith('Renewal due')).length;
      const lines: WidgetView['lines'] = [];
      if (rules) lines.push({ text: `${rules} ${rules === 1 ? "person hasn't" : "people haven't"} accepted the rules`, tone: 'amber' });
      if (awaiting) lines.push({ text: `${awaiting} awaiting payment`, tone: 'amber' });
      if (expired) lines.push({ text: `${plural(expired, 'membership')} expired`, tone: 'red' });
      if (due) lines.push({ text: `${plural(due, 'renewal')} due within 30 days`, tone: 'amber' });
      if (!lines.length) lines.push({ text: 'Nothing needs action', tone: 'green' });
      return { value: String(rules + awaiting + expired + due), lines, href: '/staff/members?f=rules', linkLabel: 'View' };
    },
    members: async () => {
      const { tiles, total, updatedAt } = await tilesP!;
      if (!updatedAt) return { value: '—', lines: [{ text: 'No SDK Guardian snapshot yet', tone: 'amber' }] };
      const m = tiles.filter((t) => t.kind === 'SDK Member').length; const g = tiles.filter((t) => t.kind === 'Guest').length;
      return { membership: {members:m,guests:g,other:Math.max(0,total-m-g)}, value: String(m), lines: [{ text: `${m} SDK Members · ${g} Guests`, tone: 'blue' }, { text: `${total} on Discord`, tone: 'grey' }], href: '/staff/members', linkLabel: 'Members' };
    },
    renew: async () => {
      const { tiles } = await tilesP!;
      const due = tiles.filter((t) => t.pay?.label.startsWith('Renewal due')).length; const exp = tiles.filter((t) => t.pay?.tone === 'red').length;
      return { value: String(due + exp), lines: [{ text: `${due} due within 30 days`, tone: due ? 'amber' : 'green' }, { text: `${exp} expired`, tone: exp ? 'red' : 'green' }], href: '/staff/members?f=due', linkLabel: 'Details' };
    },
    apps: async () => {
      const [sub, rev] = await Promise.all([Account.countDocuments({ membershipStatus: 'application_submitted' }), Account.countDocuments({ membershipStatus: 'under_review' })]);
      return { value: String(sub + rev), lines: [{ text: `${sub} submitted`, tone: sub ? 'amber' : 'green' }, { text: `${rev} under review`, tone: rev ? 'amber' : 'green' }], href: '/staff/members/applications', linkLabel: 'Review' };
    },
    enq: async () => {
      const filter = user.permissions.includes('safeguarding.read') ? { status: 'new' as const } : { status: 'new' as const, topic: { $ne: 'safeguarding' as const } };
      const n = await Enquiry.countDocuments(filter);
      return { value: String(n), lines: [{ text: n ? `${n} unread` : 'Inbox clear', tone: n ? 'amber' : 'green' }], href: '/staff/enquiries', linkLabel: 'Inbox' };
    },
    sg: async () => {
      const [n, open] = await Promise.all([SafeguardingReport.countDocuments({ status: 'new' }), SafeguardingReport.countDocuments({ status: { $ne: 'closed' } })]);
      return { value: String(open), lines: [{ text: n ? `${n} new (not yet opened)` : 'No new reports', tone: n ? 'red' : 'green' }, { text: `${open} open in total`, tone: open ? 'amber' : 'green' }], href: '/staff/safeguarding', linkLabel: 'Open' };
    },
    reports: async () => {
      const n = await countUnclaimed();
      return { value: String(n), lines: [{ text: n ? `${n} waiting to be claimed` : 'No unclaimed reports', tone: n ? 'amber' : 'green' }], href: '/staff/reports', linkLabel: 'Reports' };
    },
    guardian: async () => {
      const g = (await checkPlatform()).find((s) => s.name === 'SDK Guardian');
      const ok = g?.status === 'connected';
      return { value: ok ? 'Online' : 'Offline', lines: [{ text: g?.detail ?? 'Not checked', tone: ok ? 'green' : 'red' }], href: '/staff/platform', linkLabel: 'Status' };
    },
    championships: async () => {
      const rows = await Championship.find().sort({season:-1}).limit(6).lean();
      return {value:String(rows.length),lines:rows.length?rows.map(c=>({text:`${c.season} · ${c.name} · ${c.rounds.filter(r=>r.status==='published').length}/${c.rounds.length} rounds published`,tone:'blue' as const})):[{text:'No championships configured yet',tone:'grey'}],href:'/staff/championship',linkLabel:'Championships'};
    },
    calendar: async () => {
      const rows = await Meeting.find({startsAt:{$gte:new Date()}}).sort({startsAt:1}).limit(4).lean();
      return {value:String(rows.length),lines:rows.length?rows.map(m=>({text:`${day(m.startsAt)} · ${m.title}`,tone:'blue' as const})):[{text:'No upcoming meetings',tone:'grey'}],href:'/staff/meetings',linkLabel:'Meetings'};
    },
    events: async () => {
      const ev = await KartEvent.find({ status: 'upcoming', startsAt: { $gte: new Date() } }, { name: 1, startsAt: 1, circuit: 1, capacity: 1, registrations: 1 }).sort({ startsAt: 1 }).limit(3).lean();
      return { value: String(ev.length), lines: ev.length ? ev.map((e) => ({ text: `${day(e.startsAt)} · ${e.name}${e.circuit ? ` (${e.circuit})` : ''} · ${e.registrations.length}/${e.capacity} booked`, tone: 'blue' as const })) : [{ text: 'No upcoming events', tone: 'grey' }], href: '/staff/events', linkLabel: 'Events' };
    },
    ann: async () => {
      const a = await Announcement.findOne({ status: 'published', $or: [{ publishAt: null }, { publishAt: { $lte: new Date() } }] }, { title: 1, createdAt: 1, publishAt: 1 }).sort({ createdAt: -1 }).lean();
      return { lines: [{ text: a ? `${a.title} · ${day(a.publishAt ?? a.createdAt)}` : 'No announcements yet', tone: 'grey' }], href: user.permissions.includes('announcements.manage') ? '/staff/announcements' : '/portal/notifications', linkLabel: 'All' };
    },
    finance: async () => {
      const fy = currentFinancialYear(); const s = await summary(fy);
      return { value: gbp(s.net), lines: [{ text: `Net ${fy} · income ${gbp(s.incomePaid)}`, tone: 'blue' }, { text: s.outstandingCount ? `${gbp(s.outstandingIncome)} outstanding (${s.outstandingCount})` : 'Nothing outstanding', tone: s.outstandingCount ? 'amber' : 'green' }], href: '/staff/finance', linkLabel: 'Finance' };
    },
    board: async () => {
      const [votes, meeting] = await Promise.all([Vote.find({ status: 'open' }, { title: 1, closesAt: 1 }).sort({ closesAt: 1 }).limit(2).lean(), Meeting.findOne({ startsAt: { $gte: new Date() } }, { title: 1, startsAt: 1 }).sort({ startsAt: 1 }).lean()]);
      const lines: WidgetView['lines'] = votes.map((v) => ({ text: `Open vote: ${v.title}${v.closesAt ? ` · closes ${day(v.closesAt)}` : ''}`, tone: 'amber' }));
      lines.push({ text: meeting ? `Next meeting: ${day(meeting.startsAt)}` : 'No meeting scheduled', tone: meeting ? 'blue' : 'grey' });
      return { value: String(votes.length), lines, href: '/staff/voting', linkLabel: 'Voting' };
    },
    access: async () => ({ value: String(user.permissions.length), lines: [{ text: user.roles.map((k) => DEFAULT_ROLES.find((r) => r.key === k)?.name ?? k).join(' · '), tone: 'blue' }, { text: 'Permissions come from the SDK database, not Discord role names.', tone: 'grey' }] }),
  };
  const out = new Map<string, WidgetView>();
  await Promise.all(ids.map(async (id) => {
    const fn = loaders[id];
    if (!fn) return;
    try { out.set(id, await fn()); } catch { out.set(id, { value: '—', lines: [{ text: 'Unavailable right now', tone: 'grey' }] }); }
  }));
  return out;
}