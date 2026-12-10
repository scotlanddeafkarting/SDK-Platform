import Image from 'next/image';
import Link from 'next/link';
import { AlertCircle, CheckCircle2, XCircle } from 'lucide-react';
import { PageTitle, StatusBadge } from '@/components/dashboard';
import { SectionTabs, allowedTabs } from '@/components/SectionTabs';
import { avatarUrl } from '@/lib/auth/discord';
import { requirePermission } from '@/lib/auth/session';
import { connectDb } from '@/lib/db';
import { getRulesState } from '@/lib/discord-roster';
import { APPLICATION_NEXT, APPLICATION_STAGES } from '@/lib/membership';
import { Account } from '@/lib/models';
import { MEMBERSHIP_STATUSES, MEMBERSHIP_STATUS_LABELS } from '@/lib/rbac';
import { changeMembershipStatus } from '../../actions';
import { moveApplication } from '../actions';

export const dynamic = 'force-dynamic';

const STAGE_FILTERS = [['', 'All'], ['application_submitted', 'Submitted'], ['under_review', 'Under review'], ['awaiting_payment', 'Awaiting payment']] as const;
const MSG: Record<string, [string, boolean]> = {
  under_review: ['Moved to Under Review.', true], awaiting_payment: ['Moved to Awaiting Payment.', true],
  active: ['Now an Active Member. Paid today, expires in 1 year.', true], rejected: ['Application rejected. Reason saved in the Audit Log.', true],
  reason: ['Please write a reason before rejecting.', false], moved: ['That application had already moved on.', false],
};
const fmt = (d: Date) => new Date(d).toLocaleDateString('en-GB', { timeZone: 'Europe/London' });
const days = (d: Date) => Math.max(0, Math.floor((Date.now() - new Date(d).getTime()) / 864e5));

export default async function Applications({ searchParams }: { searchParams: Promise<{ s?: string; msg?: string }> }) {
  const user = await requirePermission('members.approve');
  const { s = '', msg } = await searchParams;
  await connectDb();
  const queue = await Account.find({ membershipStatus: { $in: [...APPLICATION_STAGES] } }, { sdkAccountId: 1, sdkMemberId: 1, discordId: 1, discordUsername: 1, discordDisplayName: 1, discordAvatar: 1, profilePhoto: 1, membershipStatus: 1, membershipCategory: 1, inGuild: 1, createdAt: 1, updatedAt: 1 }).sort({ updatedAt: 1 }).lean();
  const rules = await getRulesState(queue.map((a) => a.discordId));
  const shown = queue.filter((a) => !s || a.membershipStatus === s);
  const others = await Account.find({ membershipStatus: { $nin: [...APPLICATION_STAGES] } }, { sdkAccountId: 1, sdkMemberId: 1, discordUsername: 1, discordDisplayName: 1, membershipStatus: 1 }).sort({ discordDisplayName: 1 }).limit(300).lean();
  const m = msg ? MSG[msg] : undefined;

  return <>
    <PageTitle title="Members" intro="Membership applications, oldest first. Each step is checked on the server and written to the Audit Log." />
    <SectionTabs current="/staff/members/applications" tabs={allowedTabs(user.permissions, [{ href: '/staff/members', label: 'Members List', perm: 'members.read' }, { href: '/staff/members/applications', label: 'Applications', perm: 'members.approve', badge: queue.length }])} />
    {m ? <p role="status" className={`mb-4 rounded-lg p-3 text-sm font-semibold ring-1 ${m[1] ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-red-50 text-red-700 ring-red-300'}`}>{m[0]}</p> : null}
    <nav aria-label="Filter by stage" className="flex flex-wrap gap-1.5">
      {STAGE_FILTERS.map(([k, label]) => <Link key={k} href={k ? `/staff/members/applications?s=${k}` : '/staff/members/applications'} aria-current={s === k ? 'page' : undefined} className={`rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ${s === k ? 'bg-saltire text-white ring-saltire' : 'text-saltire ring-slate-300 hover:underline'}`}>{label} ({queue.filter((a) => !k || a.membershipStatus === k).length})</Link>)}
    </nav>

    {shown.length === 0 ? <p className="mt-6 text-sm text-slate-500">No applications at this stage.</p> : (
      <ul className="mt-4 space-y-4">{shown.map((a) => {
        const stage = a.membershipStatus as (typeof APPLICATION_STAGES)[number];
        const next = APPLICATION_NEXT[stage];
        const acc = rules.accepted.get(a.discordId);
        const rulesOk = acc && (rules.currentVersion === null || acc.version >= rules.currentVersion);
        const photo = a.profilePhoto?.startsWith('data:image/') ? a.profilePhoto : avatarUrl(a.discordId, a.discordAvatar ?? null);
        const chk = (ok: boolean, yes: string, no: string, warn = false) => { const I = ok ? CheckCircle2 : warn ? AlertCircle : XCircle; return <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${ok ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : warn ? 'bg-amber-50 text-amber-700 ring-amber-200' : 'bg-red-50 text-red-700 ring-red-300'}`}><I className="h-3.5 w-3.5" aria-hidden="true" />{ok ? yes : no}</span>; };
        return <li key={a.sdkAccountId} className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-3"><Image src={photo} unoptimized alt="" width={48} height={48} className="h-12 w-12 rounded-full object-cover ring-2 ring-slate-200" />
              <div><p className="text-lg font-semibold text-ink">{a.discordDisplayName ?? a.discordUsername} <span className="text-sm font-normal text-slate-500">@{a.discordUsername}</span></p>
                <p className="text-xs text-slate-500">{a.sdkMemberId}{a.membershipCategory ? ` · ${a.membershipCategory}` : ''} · account since {fmt(a.createdAt)} · at this stage {days(a.updatedAt)} day{days(a.updatedAt) === 1 ? '' : 's'}</p></div></div>
            <StatusBadge status={MEMBERSHIP_STATUS_LABELS[stage]} />
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {chk(Boolean(rulesOk), `Rules accepted${acc ? ` ${fmt(acc.acceptedAt)}` : ''}`, acc ? 'Old rules version' : 'Rules not accepted', Boolean(acc))}
            {chk(a.inGuild, 'In the Discord server', 'Not in the Discord server')}
          </div>
          <p className="mt-2 text-xs text-slate-500">Application form details (contact, emergency contact, declarations, guardian consent for juniors) will show here once the online application form is built. Until then, check the emailed application.</p>
          <div className="mt-4 flex flex-wrap items-start gap-2 border-t border-slate-200 pt-3">
            <form action={moveApplication}><input type="hidden" name="accountId" value={a.sdkAccountId} /><input type="hidden" name="to" value={next.to} />
              <button type="submit" className={`h-10 rounded-md px-4 text-sm font-semibold text-white ${next.to === 'active' ? 'bg-emerald-700 hover:bg-emerald-800' : 'bg-saltire hover:bg-saltire-dark'}`}>{next.label}</button></form>
            <details className="text-sm"><summary className="flex h-10 cursor-pointer items-center rounded-md px-4 font-semibold text-red-700 ring-1 ring-red-300 hover:bg-red-50">Reject…</summary>
              <form action={moveApplication} className="mt-2 grid w-72 gap-2"><input type="hidden" name="accountId" value={a.sdkAccountId} /><input type="hidden" name="to" value="rejected" />
                <label htmlFor={`r-${a.sdkAccountId}`} className="text-xs font-semibold">Reason (staff only, not sent automatically)</label>
                <textarea id={`r-${a.sdkAccountId}`} name="reason" required minLength={3} maxLength={500} rows={3} className="rounded-md border p-2 text-sm" />
                <button type="submit" className="h-10 rounded-md bg-red-700 px-4 font-semibold text-white hover:bg-red-800">Reject application</button></form></details>
          </div>
        </li>;
      })}</ul>
    )}

    <details className="mt-8 rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
      <summary className="cursor-pointer text-sm font-semibold text-saltire">Change another member&apos;s status (suspend, expire, cancel…)</summary>
      <ul className="mt-3 divide-y divide-slate-100">{others.map((a) => <li key={a.sdkAccountId} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
        <span><span className="font-semibold text-ink">{a.discordDisplayName ?? a.discordUsername}</span> <span className="font-mono text-xs text-slate-500">{a.sdkMemberId}</span></span>
        <form action={changeMembershipStatus} className="flex items-center gap-2"><input type="hidden" name="accountId" value={a.sdkAccountId} />
          <label className="sr-only" htmlFor={`st-${a.sdkAccountId}`}>Status for {a.discordDisplayName ?? a.discordUsername}</label>
          <select id={`st-${a.sdkAccountId}`} name="status" defaultValue={a.membershipStatus} className="h-9 rounded border px-2 text-sm">{MEMBERSHIP_STATUSES.map((st) => <option key={st} value={st}>{MEMBERSHIP_STATUS_LABELS[st]}</option>)}</select>
          <button type="submit" className="h-9 rounded bg-saltire px-3 text-xs font-semibold text-white">Save</button></form>
      </li>)}</ul>
    </details>
  </>;
}
