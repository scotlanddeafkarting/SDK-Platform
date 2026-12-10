import Image from 'next/image';
import Link from 'next/link';
import { Lock, ShieldAlert, X } from 'lucide-react';
import { PageTitle } from '@/components/dashboard';
import { SectionTabs } from '@/components/SectionTabs';
import { avatarUrl } from '@/lib/auth/discord';
import { requirePermission } from '@/lib/auth/session';
import { connectDb } from '@/lib/db';
import { Account } from '@/lib/models';
import { CATEGORY_LABEL, CATEGORY_PILL, LOCKED_ROLES, PERMISSION_AREAS, PERM_LABEL, SENSITIVE, UNGROUPED } from '@/lib/permission-labels';
import { MEMBERSHIP_STATUS_LABELS } from '@/lib/rbac';
import { listRoles } from '@/lib/roles';
import { changeRole, saveRolePermissions } from '../actions';

export const dynamic = 'force-dynamic';

const AREAS = UNGROUPED.length ? [...PERMISSION_AREAS, { area: 'Other', perms: UNGROUPED.map((key) => ({ key, label: key, sensitive: false })) }] : PERMISSION_AREAS;

export default async function RolesPage({ searchParams }: { searchParams: Promise<{ tab?: string; who?: string; q?: string; role?: string; msg?: string }> }) {
  const actor = await requirePermission('permissions.manage');
  const sp = await searchParams;
  const tab = sp.tab === 'roles' ? 'roles' : sp.tab === 'overview' ? 'overview' : 'people';
  await connectDb();
  const roles = await listRoles();
  const roleByKey = new Map(roles.map((r) => [r.key, r]));
  const accounts = await Account.find({}, { sdkAccountId: 1, sdkMemberId: 1, discordId: 1, discordUsername: 1, discordDisplayName: 1, discordAvatar: 1, profilePhoto: 1, roles: 1, membershipStatus: 1 }).sort({ discordDisplayName: 1 }).limit(500).lean();
  const permsOf = (keys: string[]) => new Set(keys.flatMap((k) => roleByKey.get(k)?.permissions ?? []));
  const sensCount = (keys: string[]) => [...permsOf(keys)].filter((p) => SENSITIVE.has(p)).length;
  const tabs = [{ href: '/staff/roles?tab=people', label: 'People' }, { href: '/staff/roles?tab=roles', label: 'Roles' }, { href: '/staff/roles?tab=overview', label: 'Overview' }];

  return <>
    <PageTitle title="Roles & Permissions" intro="Give people roles. Roles decide what each person can see and do. Permissions come from here — never from Discord role names." />
    <SectionTabs tabs={tabs} current={`/staff/roles?tab=${tab}`} />
    {sp.msg === 'saved' ? <p role="status" className="mb-4 rounded-lg bg-emerald-50 p-3 text-sm font-semibold text-emerald-700 ring-1 ring-emerald-200">Role saved. The change applies to everyone with this role and was logged.</p> : null}

    {tab === 'people' ? (() => {
      const q = (sp.q ?? '').trim().toLowerCase().slice(0, 64);
      const list = accounts.filter((a) => !q || `${a.discordDisplayName ?? ''} ${a.discordUsername} ${a.sdkMemberId}`.toLowerCase().includes(q));
      const cur = accounts.find((a) => a.sdkAccountId === sp.who) ?? list[0];
      if (!cur) return <p className="text-sm text-slate-500">No accounts yet.</p>;
      const has = permsOf(cur.roles);
      const addable = roles.filter((r) => !cur.roles.includes(r.key));
      const photo = (a: (typeof accounts)[number]) => (a.profilePhoto?.startsWith('data:image/') ? a.profilePhoto : avatarUrl(a.discordId, a.discordAvatar ?? null));
      return <div className="flex flex-wrap items-start gap-5">
        <section className="w-full max-w-sm flex-[1_1_300px] rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
          <form method="get" role="search"><input type="hidden" name="tab" value="people" /><label htmlFor="role-q" className="mb-1 block text-xs font-semibold text-slate-500">Search people</label><input id="role-q" type="search" name="q" defaultValue={sp.q} maxLength={64} placeholder="Name, @username or SDK ID" className="h-10 w-full rounded-md border px-3 text-sm" /></form>
          <ul className="mt-3 max-h-[60vh] space-y-1 overflow-y-auto">{list.map((a) => { const n = sensCount(a.roles); const on = a.sdkAccountId === cur.sdkAccountId; return <li key={a.sdkAccountId}>
            <Link href={`/staff/roles?tab=people&who=${a.sdkAccountId}${q ? `&q=${encodeURIComponent(q)}` : ''}`} aria-current={on ? 'true' : undefined} className={`flex items-center gap-3 rounded-lg p-2 text-sm ring-1 ${on ? 'bg-blue-50 ring-blue-200' : 'ring-transparent hover:bg-mist'}`}>
              <Image src={photo(a)} unoptimized alt="" width={32} height={32} className="h-8 w-8 rounded-full object-cover" />
              <span className="min-w-0 flex-1"><span className="block truncate font-semibold text-ink">{a.discordDisplayName ?? a.discordUsername}</span><span className="block truncate text-xs text-slate-500">{a.roles.map((k) => roleByKey.get(k)?.name ?? k).join(' · ')}</span></span>
              {n ? <span className="whitespace-nowrap text-[11px] font-bold text-red-700">{n} sensitive</span> : null}</Link></li>; })}</ul>
        </section>
        <section className="min-w-0 flex-[3_1_560px] rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
          <div className="flex items-center gap-4"><Image src={photo(cur)} unoptimized alt="" width={56} height={56} className="h-14 w-14 rounded-full object-cover ring-2 ring-slate-200" />
            <div><h2 className="text-xl font-semibold text-ink">{cur.discordDisplayName ?? cur.discordUsername}</h2><p className="text-sm text-slate-500">@{cur.discordUsername} · {cur.sdkMemberId} · {MEMBERSHIP_STATUS_LABELS[cur.membershipStatus]}</p></div></div>
          <h3 className="mt-5 font-display text-sm font-bold uppercase tracking-wide text-ink">Roles</h3>
          <ul className="mt-2 flex flex-wrap gap-2">{cur.roles.map((k) => { const r = roleByKey.get(k); const self = k === 'platform_admin' && cur.sdkAccountId === actor.accountId; return <li key={k}>
            <form action={changeRole} className={`inline-flex items-center gap-1 rounded-full py-1 pl-3 pr-1 text-sm font-bold ring-1 ${CATEGORY_PILL[r?.category ?? 'membership']}`}>
              {r?.name ?? k}<input type="hidden" name="accountId" value={cur.sdkAccountId} /><input type="hidden" name="roleKey" value={k} /><input type="hidden" name="op" value="remove" />
              {self ? <span title="You cannot remove your own Platform Administrator role" className="p-1"><Lock className="h-3.5 w-3.5" aria-label="Locked" /></span>
                : <button type="submit" aria-label={`Remove ${r?.name ?? k}`} className="rounded-full p-1 hover:bg-black/10"><X className="h-3.5 w-3.5" aria-hidden="true" /></button>}
            </form></li>; })}</ul>
          {addable.length ? <form action={changeRole} className="mt-4 flex flex-wrap items-end gap-2">
            <input type="hidden" name="accountId" value={cur.sdkAccountId} /><input type="hidden" name="op" value="add" />
            <label className="min-w-[260px] flex-1 text-sm font-semibold">Add a role<select name="roleKey" required className="mt-1 block h-10 w-full rounded-md border px-2 text-sm">
              {addable.map((r) => { const extra = r.permissions.filter((p) => SENSITIVE.has(p) && !has.has(p)).length; return <option key={r.key} value={r.key}>{r.name} ({CATEGORY_LABEL[r.category] ?? r.category}){extra ? ` — adds ${extra} sensitive` : ''}</option>; })}
            </select></label>
            <button type="submit" className="h-10 rounded-md bg-saltire px-4 text-sm font-semibold text-white hover:bg-saltire-dark">Add role</button>
          </form> : null}
          <p className="mt-2 flex items-start gap-1.5 text-xs text-amber-700"><ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />Roles marked “adds sensitive” give access to personal, safeguarding or financial data. Only give them if the person’s job needs it.</p>
          <h3 className="mt-6 font-display text-sm font-bold uppercase tracking-wide text-ink">What this person can do</h3>
          <p className="text-xs text-slate-500">Combined from all their roles. <span className="font-semibold text-red-700">Red</span> = sensitive.</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{AREAS.map((a) => <div key={a.area} className="rounded-lg p-3 ring-1 ring-slate-200">
            <p className="text-sm font-bold text-ink">{a.area}</p>
            <ul className="mt-1 space-y-0.5 text-xs">{a.perms.map((p) => <li key={p.key} className={has.has(p.key) ? (p.sensitive ? 'font-semibold text-red-700' : 'text-emerald-700') : 'text-slate-400'}>{has.has(p.key) ? '✔' : '—'} {p.label}</li>)}</ul></div>)}</div>
          <p className="mt-4 text-xs text-slate-500">Every add or remove is written to the Audit Log. You cannot remove your own Platform Administrator role.</p>
        </section>
      </div>;
    })() : tab === 'roles' ? (() => {
      const cur = roles.find((r) => r.key === sp.role) ?? roles[0]!;
      const locked = LOCKED_ROLES.has(cur.key);
      return <>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{roles.map((r) => { const people = accounts.filter((a) => a.roles.includes(r.key)).length; const s = r.permissions.filter((p) => SENSITIVE.has(p)).length; return <Link key={r.key} href={`/staff/roles?tab=roles&role=${r.key}`} aria-current={r.key === cur.key ? 'true' : undefined} className={`rounded-xl bg-white p-4 shadow-sm ring-1 ${r.key === cur.key ? 'ring-2 ring-saltire' : 'ring-slate-200 hover:ring-slate-300'}`}>
          <span className="flex items-baseline justify-between gap-2"><strong className="text-ink">{r.name}</strong><span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold ring-1 ${CATEGORY_PILL[r.category] ?? ''}`}>{CATEGORY_LABEL[r.category] ?? r.category}</span></span>
          <span className="mt-1 block text-xs text-slate-500">{r.description}</span>
          <span className="mt-2 flex gap-4 text-xs text-slate-600"><span>{people} {people === 1 ? 'person' : 'people'}</span><span>{r.permissions.length} permissions</span>{s ? <span className="font-semibold text-red-700">{s} sensitive</span> : null}{LOCKED_ROLES.has(r.key) ? <span>🔒 Built-in</span> : null}</span></Link>; })}</div>
        <section className="mt-5 rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
          <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className="font-display text-sm font-bold uppercase tracking-wide text-ink">{cur.name} — permissions</h2>{locked ? <span className="text-xs font-semibold text-amber-700">🔒 Built-in role — permissions are fixed</span> : null}</div>
          <p className="mt-1 text-sm text-slate-500">{cur.description}</p>
          <form action={saveRolePermissions} className="mt-4">
            <input type="hidden" name="roleKey" value={cur.key} />
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{AREAS.map((a) => <fieldset key={a.area} className="rounded-lg p-3 ring-1 ring-slate-200"><legend className="px-1 text-sm font-bold text-ink">{a.area}</legend>
              {a.perms.map((p) => { const fixed = locked || p.key === 'permissions.manage'; return <label key={p.key} className={`flex min-h-8 items-center gap-2 text-sm ${fixed ? 'opacity-60' : ''}`}>
                <input type="checkbox" name="perms" value={p.key} defaultChecked={cur.permissions.includes(p.key)} disabled={fixed} className="h-4 w-4" />{p.label}{p.sensitive ? <span className="ml-auto text-[10px] font-bold uppercase text-red-700">Sensitive</span> : null}</label>; })}
            </fieldset>)}</div>
            {!locked ? <div className="mt-4 flex flex-wrap items-center gap-3"><button type="submit" className="h-10 rounded-md bg-saltire px-4 text-sm font-semibold text-white hover:bg-saltire-dark">Save role</button><span className="text-xs text-slate-500">Applies to everyone with this role. Logged in the Audit Log. “Give roles &amp; edit permissions” stays with the Platform Administrator only.</span></div> : null}
          </form>
        </section>
      </>;
    })() : (
      <section className="overflow-x-auto rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
        <h2 className="font-display text-sm font-bold uppercase tracking-wide text-ink">Who can do what</h2>
        <table className="mt-3 min-w-[900px] text-left text-xs"><caption className="sr-only">Permissions by role</caption>
          <thead><tr><th scope="col" className="px-2 py-2 text-slate-500">Permission</th>{roles.map((r) => <th key={r.key} scope="col" className="h-32 px-1 align-bottom font-semibold text-slate-600"><span className="inline-block [writing-mode:vertical-rl] rotate-180">{r.name}</span></th>)}</tr></thead>
          <tbody>{AREAS.flatMap((a) => [<tr key={a.area}><th colSpan={roles.length + 1} scope="colgroup" className="bg-mist px-2 py-1.5 text-left text-xs font-bold uppercase text-ink">{a.area}</th></tr>,
            ...a.perms.map((p) => <tr key={p.key} className="border-t border-slate-100"><th scope="row" className={`whitespace-nowrap px-2 py-1.5 font-normal ${p.sensitive ? 'text-red-700' : 'text-slate-700'}`}>{PERM_LABEL[p.key] ?? p.key}</th>
              {roles.map((r) => <td key={r.key} className="text-center font-bold text-emerald-700">{r.permissions.includes(p.key) ? <span aria-label="Yes">✔</span> : <span className="sr-only">No</span>}</td>)}</tr>)])}</tbody>
        </table>
        <p className="mt-3 text-xs text-slate-500">Red rows are sensitive. Read-only — change roles in the Roles tab.</p>
      </section>
    )}
  </>;
}
