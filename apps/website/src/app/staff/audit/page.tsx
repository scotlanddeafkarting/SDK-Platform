import Link from 'next/link';
import { Lock } from 'lucide-react';
import { PageTitle } from '@/components/dashboard';
import { SectionTabs } from '@/components/SectionTabs';
import { requirePermission } from '@/lib/auth/session';
import { connectDb } from '@/lib/db';
import { countDiscordClear, discordLog } from '@/lib/discord-audit';
import { financeAccess } from '@/lib/finance/access';
import { AuditLog } from '@/lib/models';
import { DISCORD_AGES, WEBSITE_AGES, countWebsiteClear, keptUntil } from '@/lib/retention';
import { clearOldEntries } from './actions';

export const dynamic = 'force-dynamic';

const AREA_OF = (a: string) => a.startsWith('safeguarding.') || a.startsWith('report.') ? 'Safeguarding' : a.startsWith('membership.') || a.startsWith('member.') || a.startsWith('enquiry.') ? 'Members'
  : a.startsWith('finance.') ? 'Finance' : /^(leadership|board|meeting|vote|decision|document|management)\./.test(a) ? 'Governance'
  : /^(event|driver|team|championship)\./.test(a) ? 'Racing' : 'System';
const AREAS = ['Members', 'Safeguarding', 'Governance', 'Racing', 'Finance', 'System'] as const;
const DISCORD_AREAS = ['Moderation', 'Onboarding', 'Reports', 'Bot jobs'] as const;
const fmt = (d: Date) => new Date(d).toLocaleString('en-GB', { timeZone: 'Europe/London', dateStyle: 'short', timeStyle: 'short' });
const human = (a: string) => a.replace(/[._]/g, ' ').replace(/^\w/, (c) => c.toUpperCase());

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ tab?: string; area?: string; q?: string; msg?: string; n?: string; clear?: string }> }) {
  const user = await requirePermission('audit.read');
  const sp = await searchParams;
  const tab = sp.tab === 'discord' ? 'discord' : sp.tab === 'hub' ? 'hub' : 'web';
  const canClear = user.permissions.includes('audit.manage');
  const q = (sp.q ?? '').trim().toLowerCase().slice(0, 64);
  const tabs = [{ href: '/staff/audit?tab=web', label: 'Website' }, { href: '/staff/audit?tab=discord', label: 'Discord (SDK Guardian)' }, { href: '/staff/audit?tab=hub', label: 'SDK HUB (planned)' }];
  const msg = sp.msg === 'cleared' ? `${Number(sp.n) || 0} old entries deleted. This action was logged.` : sp.msg === 'confirm' ? 'Type CLEAR to confirm.' : null;

  return <>
    <PageTitle title="Audit Log" intro="Who did what, and when — on the website and in Discord. Entries cannot be edited. Old entries can be cleared to save space; every clear is logged." />
    <SectionTabs tabs={tabs} current={`/staff/audit?tab=${tab}`} />
    {msg ? <p role="status" className={`mb-4 rounded-lg p-3 text-sm font-semibold ring-1 ${sp.msg === 'cleared' ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-red-50 text-red-700 ring-red-300'}`}>{msg}</p> : null}
    {tab === 'hub' ? <section className="rounded-xl bg-white p-10 text-center shadow-sm ring-1 ring-slate-200"><p className="inline-block rounded-full bg-amber-50 px-3 py-1 text-xs font-extrabold uppercase tracking-widest text-amber-700 ring-1 ring-amber-200">Planned</p><h2 className="mt-3 text-2xl font-semibold text-ink">SDK HUB log</h2><p className="mx-auto mt-2 max-w-lg text-sm text-slate-600">When SDK HUB is built, its actions (welcome messages, role sync, reminders) will be logged here with the same search, export and clear tools.</p></section>
      : tab === 'web' ? <WebsiteTab area={sp.area} q={q} canClear={canClear} showClear={sp.clear === '1'} financeOk={financeAccess(user).read} />
      : <DiscordTab area={sp.area} q={q} canClear={canClear} showClear={sp.clear === '1'} />}
  </>;
}

function Toolbar({ tab, areas, area, q, canClear }: { tab: string; areas: readonly string[]; area?: string; q: string; canClear: boolean }) {
  const href = (a?: string) => `/staff/audit?tab=${tab}${a ? `&area=${encodeURIComponent(a)}` : ''}${q ? `&q=${encodeURIComponent(q)}` : ''}`;
  return <div className="flex flex-wrap items-end gap-3">
    <form method="get" role="search" className="w-full max-w-xs"><input type="hidden" name="tab" value={tab} />{area ? <input type="hidden" name="area" value={area} /> : null}
      <label htmlFor="audit-q" className="mb-1 block text-xs font-semibold text-slate-500">Search</label><input id="audit-q" type="search" name="q" defaultValue={q} maxLength={64} placeholder="Person, action or record" className="h-10 w-full rounded-md border px-3 text-sm" /></form>
    <nav aria-label="Filter by area" className="flex flex-wrap gap-1.5">{['', ...areas].map((a) => <Link key={a || 'all'} href={href(a || undefined)} aria-current={(area ?? '') === a ? 'page' : undefined} className={`rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ${(area ?? '') === a ? 'bg-saltire text-white ring-saltire' : 'text-saltire ring-slate-300 hover:underline'}`}>{a || 'All'}</Link>)}</nav>
    <div className="ml-auto flex gap-2">
      <a href={`/api/audit/export?source=${tab}`} className="inline-flex h-10 items-center rounded-md px-4 text-sm font-semibold ring-1 ring-slate-300 hover:bg-mist">⬇ Export CSV</a>
      {canClear ? <Link href={`/staff/audit?tab=${tab}&clear=1`} className="inline-flex h-10 items-center rounded-md px-4 text-sm font-semibold text-red-700 ring-1 ring-red-300 hover:bg-red-50">Clear old entries…</Link> : null}
    </div>
  </div>;
}

async function ClearPanel({ source }: { source: 'web' | 'discord' }) {
  const ages = source === 'web' ? WEBSITE_AGES : DISCORD_AGES;
  const counts = await Promise.all(ages.map((m) => (source === 'web' ? countWebsiteClear(m) : countDiscordClear(m))));
  return <section aria-label="Clear old entries" className="mt-4 rounded-xl bg-white p-5 shadow-sm ring-2 ring-red-300">
    <h2 className="font-display text-sm font-bold uppercase tracking-wide text-red-700">Clear old {source === 'web' ? 'website' : 'Discord'} entries</h2>
    <form action={clearOldEntries} className="mt-3 grid gap-3 text-sm sm:max-w-xl">
      <input type="hidden" name="source" value={source} />
      <fieldset><legend className="font-semibold">Delete entries older than</legend>
        <div className="mt-1 flex flex-wrap gap-3">{ages.map((m, i) => <label key={m} className="flex items-center gap-2"><input type="radio" name="months" value={m} defaultChecked={i === 0} className="h-4 w-4" />{m} months <span className="text-slate-500">({counts[i]} entries)</span></label>)}</div></fieldset>
      <p className="text-slate-600"><a href={`/api/audit/export?source=${source}`} className="font-semibold text-saltire hover:underline">Download a CSV copy first</a> (recommended).</p>
      <ul className="list-disc space-y-1 pl-5 text-slate-600">
        {source === 'web' ? <li><strong>Kept anyway:</strong> safeguarding, membership, role, finance, appointments, votes and decisions — until 6 years old.</li>
          : <li><strong>Only removes:</strong> finished bot jobs and <strong>closed</strong> Discord reports (with transcripts). Moderation cases (Guardian deletes them itself) and rules acceptance are never removed here.</li>}
        <li>A record “Audit log cleared by you” is added and cannot be cleared early.</li>
      </ul>
      <label className="font-semibold">Type <strong>CLEAR</strong> to confirm<input name="confirm" required autoComplete="off" className="mt-1 block h-10 w-48 rounded-md border px-2" /></label>
      <div className="flex gap-2"><button type="submit" className="h-10 rounded-md bg-red-700 px-4 font-semibold text-white hover:bg-red-800">Delete old entries</button><Link href={`/staff/audit?tab=${source}`} className="inline-flex h-10 items-center rounded-md px-4 font-semibold ring-1 ring-slate-300">Cancel</Link></div>
    </form>
  </section>;
}

async function WebsiteTab({ area, q, canClear, showClear, financeOk }: { area?: string; q: string; canClear: boolean; showClear: boolean; financeOk: boolean }) {
  await connectDb();
  const [logs, total] = await Promise.all([AuditLog.find({}).sort({ createdAt: -1 }).limit(300).lean(), AuditLog.estimatedDocumentCount()]);
  const rows = logs.map((l) => ({ l, area: AREA_OF(l.action) })).filter(({ l, area: a }) => (!area || a === area) && (!q || `${l.action} ${l.reason ?? ''} ${l.actorDiscordId ?? ''} ${l.targetId ?? ''}`.toLowerCase().includes(q))).slice(0, 150);
  return <>
    <Toolbar tab="web" areas={AREAS} area={area} q={q} canClear={canClear} />
    {canClear && showClear ? <ClearPanel source="web" /> : null}
    <div className="mt-4 overflow-x-auto rounded-xl bg-white shadow-sm ring-1 ring-slate-200">
      <table className="w-full min-w-[760px] text-left text-sm"><caption className="sr-only">Website audit log</caption>
        <thead><tr className="border-b border-slate-200 text-xs uppercase text-slate-500"><th scope="col" className="px-4 py-2.5">When</th><th scope="col" className="px-2 py-2.5">Area</th><th scope="col" className="px-2 py-2.5">What happened</th><th scope="col" className="px-2 py-2.5">By</th><th scope="col" className="px-4 py-2.5">Kept until</th></tr></thead>
        <tbody className="divide-y divide-slate-100">{rows.map(({ l, area: a }) => { const k = keptUntil(l.action, l.createdAt); const hide = l.action.startsWith('finance.') && !financeOk; return <tr key={String(l._id)}>
          <td className="whitespace-nowrap px-4 py-2 text-slate-600">{fmt(l.createdAt)}</td><td className="px-2 py-2"><span className="rounded-full px-2 py-0.5 text-[11px] font-bold ring-1 ring-slate-300">{a}</span></td>
          <td className="px-2 py-2"><span className="font-semibold text-ink">{human(l.action)}</span>{!hide && l.reason ? <span className="block text-xs text-slate-500">{l.reason}</span> : null}{hide ? <span className="block text-xs text-slate-500">Finance details hidden (finance access needed)</span> : null}</td>
          <td className="px-2 py-2 font-mono text-xs">{l.actorAccountId === 'system' ? 'System' : l.actorDiscordId ?? l.actorAccountId ?? '—'}</td>
          <td className={`whitespace-nowrap px-4 py-2 text-xs ${k.due ? 'font-semibold text-amber-700' : 'text-slate-500'}`}>{k.text}{k.due ? ' — due' : ''}</td></tr>; })}</tbody></table>
    </div>
    <p className="mt-3 flex items-start gap-1.5 text-xs text-slate-500"><Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />Showing {rows.length} of {total} entries. Single entries cannot be deleted — only old entries, by retention — so nobody can hide what they did.</p>
  </>;
}

async function DiscordTab({ area, q, canClear, showClear }: { area?: string; q: string; canClear: boolean; showClear: boolean }) {
  let data: Awaited<ReturnType<typeof discordLog>> | null = null;
  try { data = await discordLog(); } catch { data = null; }
  if (!data) return <p className="text-sm text-red-700">Could not read SDK Guardian&apos;s records. Check the Guardian database connection.</p>;
  const rows = data.rows.filter((r) => (!area || r.area === area) && (!q || `${r.who} ${r.what}`.toLowerCase().includes(q)));
  return <>
    <Toolbar tab="discord" areas={DISCORD_AREAS} area={area} q={q} canClear={canClear} />
    {canClear && showClear ? <ClearPanel source="discord" /> : null}
    <div className="mt-4 overflow-x-auto rounded-xl bg-white shadow-sm ring-1 ring-slate-200">
      <table className="w-full min-w-[760px] text-left text-sm"><caption className="sr-only">Discord activity log</caption>
        <thead><tr className="border-b border-slate-200 text-xs uppercase text-slate-500"><th scope="col" className="px-4 py-2.5">When</th><th scope="col" className="px-2 py-2.5">Area</th><th scope="col" className="px-2 py-2.5">What happened</th><th scope="col" className="px-2 py-2.5">By</th><th scope="col" className="px-4 py-2.5">Kept until</th></tr></thead>
        <tbody className="divide-y divide-slate-100">{rows.map((r, i) => <tr key={i}>
          <td className="whitespace-nowrap px-4 py-2 text-slate-600">{fmt(r.at)}</td><td className="px-2 py-2"><span className="rounded-full px-2 py-0.5 text-[11px] font-bold ring-1 ring-slate-300">{r.area}</span></td>
          <td className="px-2 py-2 text-ink">{r.what}</td><td className="px-2 py-2">{r.who}</td>
          <td className={`whitespace-nowrap px-4 py-2 text-xs ${r.due ? 'font-semibold text-amber-700' : 'text-slate-500'}`}>{r.keep}{r.due ? ' — due' : ''}</td></tr>)}</tbody></table>
    </div>
    <p className="mt-3 text-xs text-slate-500">Showing {rows.length} recent records from SDK Guardian. Message logs are posted to Discord log channels, not stored in the database.</p>
  </>;
}
