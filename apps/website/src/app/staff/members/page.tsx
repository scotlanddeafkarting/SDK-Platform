import Image from 'next/image';
import Link from 'next/link';
import { AlertCircle, CheckCircle2, XCircle } from 'lucide-react';
import { PageTitle, StatusBadge } from '@/components/dashboard';
import { getCurrentUser, requirePermission } from '@/lib/auth/session';
import { redirect } from 'next/navigation';
import { SectionTabs, allowedTabs } from '@/components/SectionTabs';
import { Account } from '@/lib/models';
import { connectDb } from '@/lib/db';
import { APPLICATION_STAGES } from '@/lib/membership';
import { getMemberTiles, MEMBER_FILTERS } from '@/lib/member-tiles';
import { MEMBERSHIP_STATUS_LABELS } from '@/lib/rbac';
import { staffRemovePhoto, staffUploadPhoto } from './actions';

export const dynamic = 'force-dynamic';

const TONE = { green: 'text-emerald-700', amber: 'text-amber-700', red: 'text-red-700', grey: 'text-slate-500' } as const;
const fmt = (d: Date) => new Date(d).toLocaleString('en-GB', { timeZone: 'Europe/London', dateStyle: 'short', timeStyle: 'short' });
const Icon = ({ tone }: { tone: keyof typeof TONE }) => tone === 'green' ? <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" /> : tone === 'red' ? <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" /> : <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />;

const PHOTO_MSG: Record<string, string> = { saved: 'Photo updated.', removed: 'Photo removed — using the Discord picture again.', invalid: 'Please choose a JPG, PNG or WebP image under 2 MB.', noaccount: 'This person has no website account yet, so a photo can’t be saved.' };

export default async function MemberManagement({ searchParams }: { searchParams: Promise<{ f?: string; q?: string; photo?: string }> }) {
  {
    const me = await getCurrentUser();
    if (me && !me.permissions.includes('members.read') && me.permissions.includes('members.approve')) redirect('/staff/members/applications');
  }
  const user = await requirePermission('members.read');
  const canEdit = user.permissions.includes('members.update');
  const { f = '', q = '', photo } = await searchParams;
  await connectDb();
  const { updatedAt, total, tiles } = await getMemberTiles();
  const query = q.trim().toLowerCase().slice(0, 64);
  const match = (t: (typeof tiles)[number]) => !query || `${t.displayName} ${t.username}`.toLowerCase().includes(query);
  const active = MEMBER_FILTERS.find(([k]) => k === f) ?? MEMBER_FILTERS[0];
  const shown = tiles.filter((t) => active[2](t) && match(t));
  const href = (k: string) => { const p = new URLSearchParams(); if (k) p.set('f', k); if (q) p.set('q', q); const s = p.toString(); return s ? `/staff/members?${s}` : '/staff/members'; };

  return <>
    <PageTitle title="Members" intro="Everyone in the SDK Discord server, with rules, membership and payment status." />
    <SectionTabs current="/staff/members" tabs={allowedTabs(user.permissions, [{ href: '/staff/members', label: 'Members List', perm: 'members.read' }, { href: '/staff/members/applications', label: 'Applications', perm: 'members.approve', badge: await Account.countDocuments({ membershipStatus: { $in: [...APPLICATION_STAGES] } }) }])} />
    <div className="flex flex-wrap items-end gap-3">
      <form method="get" className="w-full max-w-md" role="search">
        {f ? <input type="hidden" name="f" value={f} /> : null}
        <label htmlFor="member-q" className="mb-1 block text-xs font-semibold text-slate-500">Search</label>
        <input id="member-q" type="search" name="q" defaultValue={q} maxLength={64} placeholder="Name or @username" className="h-11 w-full rounded-md border px-3 text-sm" />
      </form>
      <nav aria-label="Filter members" className="flex flex-wrap gap-1.5">
        {MEMBER_FILTERS.map(([k, label, fn]) => <Link key={k} href={href(k)} aria-current={active[0] === k ? 'page' : undefined} className={`rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ${active[0] === k ? 'bg-saltire text-white ring-saltire' : 'text-saltire ring-slate-300 hover:underline'}`}>{label} ({tiles.filter((t) => fn(t) && match(t)).length})</Link>)}
      </nav>
    </div>
    {photo && PHOTO_MSG[photo] ? <p role="status" className={`mt-3 text-sm font-semibold ${photo === 'saved' || photo === 'removed' ? 'text-emerald-700' : 'text-red-700'}`}>{PHOTO_MSG[photo]}</p> : null}
    <p className="mt-3 text-xs text-slate-500">{updatedAt ? `From SDK Guardian · ${total} on Discord · updated ${fmt(updatedAt)} · refreshes every 5 min` : 'No SDK Guardian snapshot yet. Check SDK Guardian is online.'}</p>
    {shown.length === 0 ? <p className="mt-6 text-sm text-slate-500">No members match this search or filter.</p> : (
      <ul className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">{shown.map((t) => {
        const rTone = t.rules.state === 'current' ? 'green' : t.rules.state === 'old' ? 'amber' : 'red';
        return <li key={t.discordId} className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 items-center gap-3"><Image src={t.avatarUrl} unoptimized alt="" width={48} height={48} className="h-12 w-12 shrink-0 rounded-full ring-2 ring-slate-200" /><div className="min-w-0"><p className="truncate font-semibold text-ink">{t.displayName}</p><p className="truncate text-xs text-slate-500">@{t.username}</p></div></div>
            {t.kind ? <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold ring-1 ${t.kind === 'SDK Member' ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-blue-50 text-saltire ring-blue-200'}`}>{t.kind}</span> : null}
          </div>
          <dl className="mt-3 space-y-2 text-xs">
            <div className="flex justify-between gap-2"><dt className="text-slate-500">Joined</dt><dd className="text-ink">{t.joinedAt ? fmt(t.joinedAt) : '—'}</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-slate-500">Rules</dt><dd className={`flex items-center gap-1 text-right font-semibold ${TONE[rTone]}`}><Icon tone={rTone} />{t.rules.at ? `${t.rules.state === 'current' ? 'Accepted' : `Old version (v${t.rules.version})`} · ${fmt(t.rules.at)}` : 'Not accepted'}</dd></div>
            <div className="flex items-center justify-between gap-2"><dt className="text-slate-500">Membership</dt><dd>{t.status ? <StatusBadge status={MEMBERSHIP_STATUS_LABELS[t.status] ?? t.status} /> : <span className="text-slate-500">No website account</span>}</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-slate-500">Payment</dt><dd className={`flex items-center gap-1 text-right font-semibold ${TONE[t.pay?.tone ?? 'grey']}`}>{t.pay ? <><Icon tone={t.pay.tone} />{t.pay.label}</> : '—'}</dd></div>
          </dl>
          <ul className="mt-3 flex flex-wrap gap-1 border-t border-slate-200 pt-3">{t.roles.map((r) => <li key={r} className="rounded-full bg-saltire/10 px-2 py-0.5 text-[11px] font-semibold text-saltire">{r}</li>)}</ul>
          <p className="mt-2 text-[11px] text-slate-500">Picture: {t.customPhoto ? 'SDK photo' : 'Discord'}</p>
          {canEdit && t.status ? <details className="mt-2 text-xs">
            <summary className="cursor-pointer font-semibold text-saltire">Change photo</summary>
            <form action={staffUploadPhoto} className="mt-2 grid gap-2">
              <input type="hidden" name="discordId" value={t.discordId} />
              <label className="sr-only" htmlFor={`photo-${t.discordId}`}>Photo for {t.displayName}</label>
              <input id={`photo-${t.discordId}`} type="file" name="photo" accept="image/jpeg,image/png,image/webp" required className="text-xs" />
              <p className="text-slate-500">JPG, PNG or WebP · max 2 MB</p>
              <button type="submit" className="h-9 rounded-md bg-saltire px-3 font-semibold text-white hover:bg-saltire-dark">Upload photo</button>
            </form>
            {t.customPhoto ? <form action={staffRemovePhoto} className="mt-2"><input type="hidden" name="discordId" value={t.discordId} /><button type="submit" className="h-9 w-full rounded-md px-3 font-semibold ring-1 ring-slate-300 hover:bg-mist">Use Discord picture</button></form> : null}
          </details> : null}
        </li>;
      })}</ul>
    )}
  </>;
}
