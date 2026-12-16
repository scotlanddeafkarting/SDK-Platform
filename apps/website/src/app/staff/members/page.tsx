import Image from 'next/image';
import Link from 'next/link';
import { AlertCircle, CheckCircle2, XCircle, Users, ShieldCheck, UserRound, Clock, LayoutGrid, List, Eye, Pencil } from 'lucide-react';
import { StatusBadge } from '@/components/dashboard';
import { MemberProfileModal } from './MemberProfileModal';
import { Driver, Championship } from '@/lib/karting';
import { SaltireHero } from '@/components/SaltireHero';
import { getCurrentUser, requirePermission } from '@/lib/auth/session';
import { redirect } from 'next/navigation';
import { SectionTabs, allowedTabs } from '@/components/SectionTabs';
import { Account } from '@/lib/models';
import { connectDb } from '@/lib/db';
import { MembershipApplication } from '@/lib/membership/models';
import { getMemberTiles, MEMBER_FILTERS } from '@/lib/member-tiles';
import { MEMBERSHIP_STATUS_LABELS } from '@/lib/rbac';
import { staffRemovePhoto, staffUploadPhoto } from './actions';

export const dynamic = 'force-dynamic';

const TONE = { green: 'text-emerald-700', amber: 'text-amber-700', red: 'text-red-700', grey: 'text-slate-500' } as const;
const fmt = (d: Date) => new Date(d).toLocaleString('en-GB', { timeZone: 'Europe/London', dateStyle: 'short', timeStyle: 'short' });
const Icon = ({ tone }: { tone: keyof typeof TONE }) =>
  tone === 'green' ? (
    <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
  ) : tone === 'red' ? (
    <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
  ) : (
    <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
  );

const PHOTO_MSG: Record<string, string> = {
  saved: 'Photo updated.',
  removed: 'Photo removed — using the Discord picture again.',
  invalid: 'Please choose a JPG, PNG or WebP image under 2 MB.',
  noaccount: 'This person has no website account yet, so a photo can’t be saved.',
};

export default async function MemberManagement({
  searchParams,
}: {
  searchParams: Promise<{ f?: string; q?: string; photo?: string; view?: string; page?: string; size?: string; member?: string; edit?: string }>;
}) {
  {
    const me = await getCurrentUser();
    if (me && !me.permissions.includes('members.read') && me.permissions.includes('members.approve')) redirect('/staff/members/applications');
  }
  const user = await requirePermission('members.read');
  const canEdit = user.permissions.includes('members.update');
  const { f = '', q = '', photo, view = 'grid', page = '1', size = '12', member, edit } = await searchParams;
  await connectDb();
  const { updatedAt, total, tiles } = await getMemberTiles();
  const query = q.trim().toLowerCase().slice(0, 64);
  const match = (t: (typeof tiles)[number]) => !query || `${t.displayName} ${t.username}`.toLowerCase().includes(query);
  const active = MEMBER_FILTERS.find(([k]) => k === f) ?? MEMBER_FILTERS[0];
  const shown = tiles.filter((t) => active[2](t) && match(t));
  const perPage = [12, 24, 48].includes(Number(size)) ? Number(size) : 12;
  const pages = Math.max(1, Math.ceil(shown.length / perPage));
  const current = Math.min(pages, Math.max(1, Math.floor(Number(page) || 1)));
  const visible = shown.slice((current - 1) * perPage, current * perPage);
  const href = (k: string, v = view, n = 1) => {
    const p = new URLSearchParams();
    if (k) p.set('f', k);
    if (q) p.set('q', q);
    p.set('view', v);
    p.set('page', String(n));
    p.set('size', String(perPage));
    return `/staff/members?${p.toString()}`;
  };
  const selected = tiles.find((t) => t.discordId === member);
  const selectedAccount = selected
    ? await Account.findOne(
        { discordId: selected.discordId },
        { sdkMemberId: 1, membershipCategory: 1, membershipPaidAt: 1, membershipExpiresAt: 1, createdAt: 1 },
      ).lean()
    : null;
  const canRace = user.permissions.includes('races.manage') || user.permissions.includes('championship.manage');
  const driver = selectedAccount && canRace ? await Driver.findOne({ accountId: String(selectedAccount._id) }).lean() : null;
  const championships = driver ? await Championship.find({ 'rounds.results.driverId': String(driver._id) }).lean() : [];
  const raceRows = championships.flatMap((c) =>
    c.rounds
      .filter((r) => r.status === 'published')
      .flatMap((r) =>
        r.results
          .filter((x) => x.driverId === String(driver?._id))
          .map((x) => ({ season: c.season, championship: c.name, round: r.name, position: x.position, status: x.status, points: x.points ?? 0 })),
      ),
  );
  const detailHref = (id: string, editing = false) => href(active[0], view, current) + '&member=' + encodeURIComponent(id) + (editing ? '&edit=1' : '');
  const summaries = [
    { label: 'Discord roster', count: total, icon: Users, tone: 'text-sky-300' },
    { label: 'SDK Members', count: tiles.filter((t) => t.kind === 'SDK Member').length, icon: ShieldCheck, tone: 'text-emerald-300' },
    { label: 'Guests', count: tiles.filter((t) => t.kind === 'Guest').length, icon: UserRound, tone: 'text-sky-300' },
    { label: 'Rules outstanding', count: tiles.filter((t) => t.rules.state !== 'current').length, icon: AlertCircle, tone: 'text-amber-300' },
    { label: 'Renewal due', count: tiles.filter((t) => t.pay?.label.startsWith('Renewal due')).length, icon: Clock, tone: 'text-amber-300' },
  ];

  return (
    <>
      <div className="relative isolate overflow-hidden rounded-xl border border-sky-700/60 bg-[#0b192a] px-5 py-6 sm:px-7 sm:py-7">
        <div
          className="pointer-events-none absolute inset-y-0 right-0 w-full opacity-35 sm:w-3/5"
          style={{ maskImage: 'linear-gradient(to right, transparent, black 42%)' }}
        >
          <SaltireHero />
        </div>
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#081525] via-[#081525]/60 to-transparent" />
        <div className="relative flex items-center gap-4">
          <Users className="h-9 w-9 shrink-0 text-sky-200 sm:h-11 sm:w-11" aria-hidden="true" />
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">Members</h1>
            <p className="mt-1 text-sm text-slate-500">Manage the SDK community, Discord roles, membership and payment status.</p>
          </div>
        </div>
      </div>
      <SectionTabs
        current="/staff/members"
        tabs={allowedTabs(user.permissions, [
          { href: '/staff/members', label: 'Members List', perm: 'members.read' },
          {
            href: '/staff/members/applications',
            label: 'Applications',
            perm: 'members.approve',
            badge: await MembershipApplication.countDocuments({ stage: { $in: ['submitted', 'paid_claimed'] } }),
          },
        ])}
      />
      <div className="my-5 grid grid-cols-2 gap-3 lg:grid-cols-5">
        {summaries.map(({ label, count, icon: MetricIcon, tone }) => (
          <div key={label} className="rounded-xl border border-[#294661] bg-[#0c1b2e] p-4 shadow-sm">
            <MetricIcon className={`mb-2 h-5 w-5 ${tone}`} aria-hidden="true" />
            <p className="text-2xl font-bold tabular-nums text-white">{count}</p>
            <p className="text-xs text-slate-500">{label}</p>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <form method="get" className="w-full max-w-md" role="search">
          {f ? <input type="hidden" name="f" value={f} /> : null}
          <input type="hidden" name="view" value={view} />
          <input type="hidden" name="size" value={perPage} />
          <label htmlFor="member-q" className="mb-1 block text-xs font-semibold text-slate-500">
            Search
          </label>
          <input
            id="member-q"
            type="search"
            name="q"
            defaultValue={q}
            maxLength={64}
            placeholder="Search name or Discord username"
            className="h-11 w-full rounded-md border px-3 text-sm"
          />
        </form>
        <nav aria-label="Filter members" className="flex flex-wrap gap-1.5">
          {MEMBER_FILTERS.map(([k, label, fn]) => (
            <Link
              key={k}
              href={href(k)}
              aria-current={active[0] === k ? 'page' : undefined}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ${active[0] === k ? 'bg-saltire text-white ring-saltire' : 'text-saltire ring-slate-300 hover:underline'}`}
            >
              {label} ({tiles.filter((t) => fn(t) && match(t)).length})
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex rounded-lg border border-slate-200 p-1" aria-label="View mode">
          <Link
            href={href(active[0], 'grid')}
            aria-label="Grid view"
            aria-current={view !== 'table' ? 'page' : undefined}
            className={`rounded-md p-2 ${view !== 'table' ? 'bg-saltire text-white' : 'text-slate-500'}`}
          >
            <LayoutGrid className="h-4 w-4" />
          </Link>
          <Link
            href={href(active[0], 'table')}
            aria-label="Table view"
            aria-current={view === 'table' ? 'page' : undefined}
            className={`rounded-md p-2 ${view === 'table' ? 'bg-saltire text-white' : 'text-slate-500'}`}
          >
            <List className="h-4 w-4" />
          </Link>
        </div>
      </div>
      {photo && PHOTO_MSG[photo] ? (
        <p role="status" className={`mt-3 text-sm font-semibold ${photo === 'saved' || photo === 'removed' ? 'text-emerald-700' : 'text-red-700'}`}>
          {PHOTO_MSG[photo]}
        </p>
      ) : null}
      <p className="mt-3 text-xs text-slate-500">
        {updatedAt
          ? `From SDK Guardian · ${total} on Discord · updated ${fmt(updatedAt)} · refreshes every 5 min`
          : 'No SDK Guardian snapshot yet. Check SDK Guardian is online.'}
      </p>
      {shown.length === 0 ? (
        <p className="mt-6 text-sm text-slate-500">No members match this search or filter.</p>
      ) : view === 'table' ? (
        <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-mist text-xs text-slate-500">
              <tr>
                {['Member', 'Discord role', 'Membership', 'Rules', 'Payment', 'Joined', 'Actions'].map((h) => (
                  <th key={h} scope="col" className="px-4 py-3">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visible.map((t) => (
                <tr key={t.discordId} className="border-t border-slate-200">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <Image src={t.avatarUrl} unoptimized alt="" width={36} height={36} className="rounded-full" />
                      <div>
                        <p className="font-semibold text-ink">{t.displayName}</p>
                        <p className="text-xs text-slate-500">@{t.username}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">{t.kind ?? '—'}</td>
                  <td className="px-4 py-3">{t.status ? <StatusBadge status={MEMBERSHIP_STATUS_LABELS[t.status] ?? t.status} /> : 'No website account'}</td>
                  <td className="px-4 py-3">{t.rules.state === 'current' ? 'Accepted' : t.rules.state === 'old' ? 'Old version' : 'Not accepted'}</td>
                  <td className="px-4 py-3">{t.pay?.label ?? '—'}</td>
                  <td className="whitespace-nowrap px-4 py-3">{t.joinedAt ? fmt(t.joinedAt) : '—'}</td>
                  <td className="px-4 py-3">
                    <Link className="font-semibold text-saltire" href={detailHref(t.discordId)}>
                      View details
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <ul className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((t) => {
            const rTone = t.rules.state === 'current' ? 'green' : t.rules.state === 'old' ? 'amber' : 'red';
            return (
              <li
                key={t.discordId}
                className="relative overflow-hidden rounded-xl border border-[#305371] bg-gradient-to-br from-[#122b45] via-[#0d1d30] to-[#091523] p-5 shadow-[inset_0_-2px_0_#168ddd55] transition-colors hover:border-sky-500/60"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-3">
                    <Image src={t.avatarUrl} unoptimized alt="" width={64} height={64} className="h-16 w-16 shrink-0 rounded-full ring-2 ring-slate-200" />
                    <div className="min-w-0">
                      <p className="truncate text-base font-bold text-ink">{t.displayName}</p>
                      <p className="truncate text-xs text-slate-500">@{t.username}</p>
                    </div>
                  </div>
                  {t.kind ? (
                    <span
                      className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold ring-1 ${t.kind === 'SDK Member' ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-blue-50 text-saltire ring-blue-200'}`}
                    >
                      {t.kind}
                    </span>
                  ) : null}
                </div>
                <dl className="mt-3 space-y-2 text-xs">
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Joined</dt>
                    <dd className="text-ink">{t.joinedAt ? fmt(t.joinedAt) : '—'}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Rules</dt>
                    <dd className={`flex items-center gap-1 text-right font-semibold ${TONE[rTone]}`}>
                      <Icon tone={rTone} />
                      {t.rules.at ? `${t.rules.state === 'current' ? 'Accepted' : `Old version (v${t.rules.version})`} · ${fmt(t.rules.at)}` : 'Not accepted'}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-slate-500">Membership</dt>
                    <dd>
                      {t.status ? (
                        <StatusBadge status={MEMBERSHIP_STATUS_LABELS[t.status] ?? t.status} />
                      ) : (
                        <span className="text-slate-500">No website account</span>
                      )}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Payment</dt>
                    <dd className={`flex items-center gap-1 text-right font-semibold ${TONE[t.pay?.tone ?? 'grey']}`}>
                      {t.pay ? (
                        <>
                          <Icon tone={t.pay.tone} />
                          {t.pay.label}
                        </>
                      ) : (
                        '—'
                      )}
                    </dd>
                  </div>
                </dl>
                <ul className="mt-3 flex flex-wrap gap-1 border-t border-slate-200 pt-3">
                  {t.roles
                    .filter((r) => !/notification/i.test(r))
                    .map((r) => (
                      <li key={r} className="rounded-full bg-saltire/10 px-2 py-0.5 text-[11px] font-semibold text-saltire">
                        {r}
                      </li>
                    ))}
                </ul>
                {t.roles.some((r) => /notification/i.test(r)) ? (
                  <details className="mt-2 text-xs text-slate-500">
                    <summary className="cursor-pointer">Notification roles</summary>
                    <p className="mt-1">{t.roles.filter((r) => /notification/i.test(r)).join(' · ')}</p>
                  </details>
                ) : null}
                <p className="mt-2 text-[11px] text-slate-500">Picture: {t.customPhoto ? 'SDK photo' : 'Discord'}</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Link
                    href={detailHref(t.discordId)}
                    className="inline-flex items-center gap-2 rounded-md border border-sky-800 px-3 py-2 text-xs font-semibold text-sky-200 hover:bg-sky-900/40"
                  >
                    <Eye className="h-4 w-4" aria-hidden="true" />
                    View details
                  </Link>
                  {canEdit && t.status ? (
                    <Link
                      href={detailHref(t.discordId, true)}
                      className="inline-flex items-center gap-2 rounded-md bg-saltire px-3 py-2 text-xs font-semibold text-white"
                    >
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                      Edit card
                    </Link>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {selected ? (
        <MemberProfileModal
          closeHref={href(active[0], view, current)}
          initialTab={edit === '1' && canEdit ? 'edit' : 'details'}
          canEdit={Boolean(canEdit && selectedAccount)}
          details={
            <>
              <div className="flex items-center gap-4 rounded-xl border border-sky-800 bg-[#10243a] p-4">
                <Image src={selected.avatarUrl} unoptimized alt="" width={96} height={96} className="h-24 w-24 rounded-xl object-cover" />
                <div className="min-w-0">
                  <h3 className="break-words text-xl font-bold text-white">{selected.displayName}</h3>
                  <p className="text-sm text-slate-500">@{selected.username}</p>
                  <p className="mt-2 text-sm text-sky-200">{selectedAccount?.sdkMemberId ?? 'No website account'}</p>
                </div>
              </div>
              <h3 className="mb-3 mt-6 font-bold text-white">Membership & account</h3>
              <dl className="grid grid-cols-2 gap-3 text-sm">
                {[
                  ['Discord ID', selected.discordId],
                  ['Discord role', selected.kind ?? '—'],
                  ['Membership', selected.status ? (MEMBERSHIP_STATUS_LABELS[selected.status] ?? selected.status) : 'No website account'],
                  ['Category', selectedAccount?.membershipCategory ?? '—'],
                  ['Discord joined', selected.joinedAt ? fmt(selected.joinedAt) : '—'],
                  ['Website registered', selectedAccount?.createdAt ? fmt(selectedAccount.createdAt) : '—'],
                  ['Rules', selected.rules.state === 'current' ? 'Accepted' : selected.rules.state === 'old' ? 'Old version' : 'Not accepted'],
                  ['Rules accepted at', selected.rules.at ? fmt(selected.rules.at) : '—'],
                  ['Payment', selected.pay?.label ?? '—'],
                  ['Paid at', selectedAccount?.membershipPaidAt ? fmt(selectedAccount.membershipPaidAt) : '—'],
                  ['Expires', selectedAccount?.membershipExpiresAt ? fmt(selectedAccount.membershipExpiresAt) : '—'],
                  ['Picture source', selected.customPhoto ? 'SDK photo' : 'Discord'],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-lg border border-slate-200 p-3">
                    <dt className="text-xs text-slate-500">{label}</dt>
                    <dd className="mt-1 break-words font-semibold text-white">{value}</dd>
                  </div>
                ))}
              </dl>
              <h3 className="mb-2 mt-6 font-bold text-white">Discord roles</h3>
              <div className="flex flex-wrap gap-2">
                {selected.roles.map((role) => (
                  <span key={role} className="rounded-md bg-sky-900/40 px-2 py-1 text-xs text-sky-200">
                    {role}
                  </span>
                ))}
              </div>
            </>
          }
          discipline={
            <div className="rounded-xl border border-slate-200 p-5">
              <h3 className="font-bold text-white">Disciplinary history</h3>
              <p className="mt-2 text-sm text-slate-500">
                Formal disciplinary records are not connected to the platform yet. A clean disciplinary record cannot be confirmed.
              </p>
              <p className="mt-2 text-xs text-slate-500">Confidential safeguarding reports are not displayed here.</p>
            </div>
          }
          racing={
            <>
              {!canRace ? (
                <p className="text-sm text-slate-500">Racing management permission is required to view these records.</p>
              ) : !driver ? (
                <p className="text-sm text-slate-500">No linked driver record found.</p>
              ) : (
                <>
                  <p className="mb-4 text-sm text-sky-200">
                    Driver #{driver.number} · {driver.category}
                  </p>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {[
                      ['Published results', raceRows.length],
                      ['Wins', raceRows.filter((x) => x.status === 'finished' && x.position === 1).length],
                      ['Podiums', raceRows.filter((x) => x.status === 'finished' && x.position !== null && x.position <= 3).length],
                      ['Points', raceRows.reduce((n, x) => n + x.points, 0)],
                    ].map(([label, value]) => (
                      <div key={label} className="rounded-xl border border-sky-900 bg-[#10243a] p-4">
                        <p className="text-2xl font-bold text-white">{value}</p>
                        <p className="text-xs text-slate-500">{label}</p>
                      </div>
                    ))}
                  </div>
                  <h3 className="mb-3 mt-6 font-bold text-white">Official championship results</h3>
                  {raceRows.length ? (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead>
                          <tr>
                            {['Season', 'Championship', 'Round', 'Result', 'Points'].map((h) => (
                              <th key={h} className="p-2">
                                {h}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {raceRows.map((x, i) => (
                            <tr key={i} className="border-t border-slate-200">
                              <td className="p-2">{x.season}</td>
                              <td className="p-2">{x.championship}</td>
                              <td className="p-2">{x.round}</td>
                              <td className="p-2">{x.status === 'finished' ? (x.position ?? '—') : x.status.toUpperCase()}</td>
                              <td className="p-2">{x.points}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="text-sm text-slate-500">No published results for this driver.</p>
                  )}
                </>
              )}
            </>
          }
          editor={
            <>
              {' '}
              {canEdit && selectedAccount ? (
                <div className="mt-6 rounded-xl border border-slate-200 p-4">
                  <h3 className="mb-3 font-bold text-white">Edit profile picture</h3>
                  <form action={staffUploadPhoto} className="grid gap-3">
                    <input type="hidden" name="discordId" value={selected.discordId} />
                    <label htmlFor="selected-photo" className="text-sm">
                      Choose new picture
                    </label>
                    <input id="selected-photo" type="file" name="photo" accept="image/jpeg,image/png,image/webp" required />
                    <p className="text-xs text-slate-500">JPG, PNG or WebP · max 2 MB</p>
                    <button className="rounded-md bg-saltire px-4 py-2 font-semibold text-white">Save picture</button>
                  </form>
                  {selected.customPhoto ? (
                    <form action={staffRemovePhoto} className="mt-3">
                      <input type="hidden" name="discordId" value={selected.discordId} />
                      <button className="w-full rounded-md border border-slate-200 px-4 py-2">Restore Discord picture</button>
                    </form>
                  ) : null}
                </div>
              ) : (
                <p className="mt-6 text-sm text-slate-500">
                  {selectedAccount
                    ? 'You have read-only access.'
                    : 'This Discord user must register on the website before an SDK profile picture can be saved.'}
                </p>
              )}
              {user.permissions.includes('members.approve') && selectedAccount ? (
                <Link href="/staff/members/applications" className="mt-4 inline-block font-semibold text-saltire">
                  Manage membership status
                </Link>
              ) : null}
            </>
          }
        />
      ) : null}
      {shown.length > 0 ? (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 text-sm">
          <p className="text-slate-500">
            Showing {(current - 1) * perPage + 1}–{Math.min(current * perPage, shown.length)} of {shown.length}
          </p>
          <nav aria-label="Pagination" className="flex items-center gap-2">
            {current > 1 ? (
              <Link className="rounded-md border border-slate-200 px-3 py-2" href={href(active[0], view, current - 1)}>
                Previous
              </Link>
            ) : null}
            <span className="rounded-md bg-saltire px-3 py-2 text-white">
              Page {current} of {pages}
            </span>
            {current < pages ? (
              <Link className="rounded-md border border-slate-200 px-3 py-2" href={href(active[0], view, current + 1)}>
                Next
              </Link>
            ) : null}
          </nav>
          <form method="get" className="flex items-center gap-2">
            <input type="hidden" name="f" value={f} />
            <input type="hidden" name="q" value={q} />
            <input type="hidden" name="view" value={view} />
            <label htmlFor="member-size" className="text-slate-500">
              Per page
            </label>
            <select id="member-size" name="size" defaultValue={perPage} className="rounded-md border px-2 py-2">
              {[12, 24, 48].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
            <button className="rounded-md border border-slate-200 px-3 py-2">Apply</button>
          </form>
        </div>
      ) : null}
    </>
  );
}
