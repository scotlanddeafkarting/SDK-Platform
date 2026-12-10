import Image from 'next/image';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AlertCircle, CheckCircle2, Lock, MinusCircle, XCircle } from 'lucide-react';
import { PageTitle } from '@/components/dashboard';
import { requirePermission } from '@/lib/auth/session';
import { connectDb } from '@/lib/db';
import { LEVEL_LABEL, leadershipHistory, listTeam, type CheckTone } from '@/lib/leadership';
import { Account } from '@/lib/models';
import { BoardContent } from '../board/BoardContent';
import { ManagementEditor } from '../ManagementEditor';
import { appointToPosition, saveStaffChecks, stepDown } from './actions';

export const dynamic = 'force-dynamic';

const TABS = [
  { key: 'team', label: 'Team', perm: 'staff.manage' },
  { key: 'board', label: 'Board', perm: 'governance.read' },
  { key: 'public', label: 'Public profiles', perm: 'website.manage' },
] as const;
const TONE: Record<CheckTone, string> = { green: 'text-emerald-700', amber: 'text-amber-700', red: 'text-red-700', grey: 'text-slate-500' };
const ICON = { green: CheckCircle2, amber: AlertCircle, red: XCircle, grey: MinusCircle };
const LEVEL_PILL = { trustee: 'bg-blue-50 text-saltire ring-blue-200', officer: 'bg-emerald-50 text-emerald-700 ring-emerald-200', racing: 'bg-amber-50 text-amber-700 ring-amber-200' } as const;
const FILTERS = [['', 'All'], ['trustee', 'Trustees'], ['officer', 'Officers'], ['racing', 'Racing staff'], ['missing', 'Checks missing']] as const;
const field = 'mt-1 block h-10 w-full rounded-md border px-2 text-sm';
const iso = (v?: Date | null) => (v ? new Date(v).toISOString().slice(0, 10) : '');
const MSG: Record<string, string> = { appointed: 'Appointed. The public profile is hidden until you publish it in Public profiles.', stepped: 'Stepped down. The position is now vacant.' };

export default async function Leadership({ searchParams }: { searchParams: Promise<{ tab?: string; f?: string; msg?: string }> }) {
  const user = await requirePermission('staff.access');
  const allowed = TABS.filter((t) => user.permissions.includes(t.perm));
  if (allowed.length === 0) redirect('/staff');
  const sp = await searchParams;
  const tab = allowed.find((t) => t.key === sp.tab) ?? allowed[0]!;

  return <>
    <PageTitle title="Leadership & Governance" intro="Trustees, officers and team leaders in one place: who does which job, their checks, the Board, and what the public sees." />
    <nav aria-label="Sections" className="mb-6 flex gap-1 border-b border-slate-200">
      {allowed.map((t) => <Link key={t.key} href={`/staff/leadership?tab=${t.key}`} aria-current={t.key === tab.key ? 'page' : undefined} className={`-mb-px border-b-[3px] px-4 py-2.5 text-sm font-bold ${t.key === tab.key ? 'border-saltire text-ink' : 'border-transparent text-slate-500 hover:text-ink'}`}>{t.label}</Link>)}
    </nav>
    {tab.key === 'board' ? <BoardContent /> : tab.key === 'public' ? <><p className="mb-6 text-sm text-slate-500">What the public Management page shows. Name is the main title; Position is shown underneath. Photos: PNG, JPEG or WebP, up to 2 MB. Only publish names and photos with each person&apos;s permission.</p><ManagementEditor /></> : <TeamTab f={sp.f ?? ''} msg={sp.msg} />}
  </>;
}

async function TeamTab({ f, msg }: { f: string; msg?: string }) {
  const [team, history] = await Promise.all([listTeam(), leadershipHistory()]);
  await connectDb();
  const accounts = await Account.find({ accountStatus: 'active' }, { sdkAccountId: 1, discordDisplayName: 1, discordUsername: 1 }).sort({ discordDisplayName: 1 }).limit(500).lean();
  const filled = team.filter((t) => !t.vacant);
  const vacant = team.filter((t) => t.vacant);
  const pick = (t: (typeof team)[number]) => !f || (f === 'missing' ? t.missing : t.profile.group === f);
  const shown = filled.filter(pick);
  const today = new Date().toISOString().slice(0, 10);
  const stat = (label: string, value: number, cls = 'text-ink') => <div className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200"><p className="text-sm text-slate-500">{label}</p><p className={`mt-1 font-display text-3xl font-bold ${cls}`}>{value}</p></div>;

  return <>
    {msg && MSG[msg] ? <p role="status" className="mb-4 rounded-lg bg-emerald-50 p-3 text-sm font-semibold text-emerald-700 ring-1 ring-emerald-200">{MSG[msg]}</p> : null}
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {stat('Staff', filled.length)}{stat('Trustees', filled.filter((t) => t.profile.group === 'trustee').length, 'text-saltire')}
      {stat('Checks missing', filled.filter((t) => t.missing).length, 'text-amber-700')}{stat('Vacant positions', vacant.length, 'text-red-700')}
    </div>

    <details className="mt-5 rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
      <summary className="cursor-pointer text-sm font-semibold text-saltire">Appoint to a position</summary>
      <form action={appointToPosition} className="mt-3 grid gap-3 sm:grid-cols-[1fr_1fr_180px_auto] sm:items-end">
        <label className="text-sm font-semibold">Person (SDK account)<select name="accountId" required className={field}><option value="">Choose…</option>{accounts.map((a) => <option key={a.sdkAccountId} value={a.sdkAccountId}>{a.discordDisplayName ?? a.discordUsername} (@{a.discordUsername})</option>)}</select></label>
        <label className="text-sm font-semibold">Position<select name="profileId" required className={field}><option value="">Choose…</option>{team.map((t) => <option key={t.profile.id} value={t.profile.id}>{t.profile.position} · {LEVEL_LABEL[t.profile.group]}{t.vacant ? ' (vacant)' : ` (now: ${t.profile.name})`}</option>)}</select></label>
        <label className="text-sm font-semibold">Start date<input type="date" name="appointedAt" defaultValue={today} className={field} /></label>
        <button type="submit" className="h-10 rounded-md bg-saltire px-4 text-sm font-semibold text-white hover:bg-saltire-dark">Appoint</button>
      </form>
      <p className="mt-2 text-xs text-slate-500">Appointing links the person&apos;s SDK account to the position. Trustee appointments should also be recorded as a Board decision. Permissions are still given in Roles &amp; Permissions. Every change is audited.</p>
    </details>

    <nav aria-label="Filter staff" className="mt-5 flex flex-wrap gap-1.5">
      {FILTERS.map(([k, label]) => <Link key={k} href={k ? `/staff/leadership?tab=team&f=${k}` : '/staff/leadership?tab=team'} aria-current={f === k ? 'page' : undefined} className={`rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ${f === k ? 'bg-saltire text-white ring-saltire' : 'text-saltire ring-slate-300 hover:underline'}`}>{label} ({filled.filter((t) => !k || (k === 'missing' ? t.missing : t.profile.group === k)).length})</Link>)}
    </nav>

    <ul className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {shown.map((t) => {
        const r = t.record;
        return <li key={t.profile.id} className={`rounded-xl bg-white p-4 shadow-sm ring-1 ${t.missing ? 'ring-amber-300' : 'ring-slate-200'}`}>
          <div className="flex items-center gap-3">
            {t.account ? <Image src={t.account.photo} unoptimized alt="" width={48} height={48} className="h-12 w-12 shrink-0 rounded-full object-cover ring-2 ring-slate-200" />
              : t.profile.photoUrl ? <Image src={t.profile.photoUrl} unoptimized alt="" width={48} height={48} className="h-12 w-12 shrink-0 rounded-full object-cover" />
              : <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-saltire font-bold text-white">{t.profile.name.split(' ').map((w) => w[0]).join('').slice(0, 2)}</span>}
            <div className="min-w-0 flex-1"><p className="truncate font-semibold text-ink">{t.profile.name}</p><p className="truncate text-xs text-slate-500">{t.account ? `@${t.account.username}` : 'No SDK account linked'}</p></div>
            <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold ring-1 ${LEVEL_PILL[t.profile.group]}`}>{LEVEL_LABEL[t.profile.group]}</span>
          </div>
          <p className="mt-3 flex justify-between gap-2 rounded-lg bg-mist px-3 py-2 text-sm"><strong className="text-ink">{t.profile.position}</strong><span className="text-slate-500">{r.appointedAt ? `since ${new Date(r.appointedAt).toLocaleDateString('en-GB')}` : 'start date not set'}</span></p>
          <dl className="mt-3 space-y-1.5 text-xs">
            {t.checks.map((c) => { const I = ICON[c.tone]; return <div key={c.label} className="flex justify-between gap-2"><dt className="text-slate-500">{c.label}</dt><dd className={`flex items-center gap-1 text-right font-semibold ${TONE[c.tone]}`}><I className="h-4 w-4 shrink-0" aria-hidden="true" />{c.text}</dd></div>; })}
          </dl>
          <details className="mt-3 rounded-lg ring-1 ring-slate-200">
            <summary className="cursor-pointer px-3 py-2 text-xs font-semibold text-saltire">Update checks</summary>
            <form action={saveStaffChecks} className="grid grid-cols-2 gap-2 p-3 text-xs">
              <input type="hidden" name="profileId" value={t.profile.id} />
              <label className="col-span-2 flex items-center gap-2 font-semibold"><input type="checkbox" name="pvgRequired" defaultChecked={r.pvgRequired !== false} className="h-4 w-4" />PVG required for this role</label>
              <label className="font-semibold">PVG<select name="pvgStatus" defaultValue={r.pvgStatus ?? 'not_recorded'} className={field}><option value="not_recorded">Not recorded</option><option value="applied">Applied</option><option value="done">Done</option></select></label>
              <label className="font-semibold">PVG renewal due<input type="date" name="pvgRenewalDue" defaultValue={iso(r.pvgRenewalDue)} className={field} /></label>
              <label className="font-semibold">Code of Conduct<select name="cocStatus" defaultValue={r.cocStatus ?? 'not_signed'} className={field}><option value="not_signed">Not signed</option><option value="signed">Signed</option></select></label>
              <label className="font-semibold">Signed on<input type="date" name="cocDate" defaultValue={iso(r.cocDate)} className={field} /></label>
              <label className="font-semibold">Training<select name="trainingStatus" defaultValue={r.trainingStatus ?? 'needed'} className={field}><option value="needed">Needed</option><option value="booked">Booked</option><option value="done">Done</option></select></label>
              <label className="font-semibold">Training date<input type="date" name="trainingDate" defaultValue={iso(r.trainingDate)} className={field} /></label>
              <label className="col-span-2 font-semibold">Training renewal due<input type="date" name="trainingRenewalDue" defaultValue={iso(r.trainingRenewalDue)} className={field} /></label>
              {t.profile.group === 'trustee' ? <>
                <label className="font-semibold">Conflict of interest<select name="coiStatus" defaultValue={r.coiStatus ?? 'due'} className={field}><option value="due">Due</option><option value="declared">Declared</option></select></label>
                <label className="font-semibold">Declared on<input type="date" name="coiDate" defaultValue={iso(r.coiDate)} className={field} /></label>
              </> : null}
              <button type="submit" className="col-span-2 h-10 rounded-md bg-saltire font-semibold text-white hover:bg-saltire-dark">Save checks</button>
            </form>
          </details>
          <form action={stepDown} className="mt-2"><input type="hidden" name="profileId" value={t.profile.id} /><button type="submit" className="h-9 w-full rounded-md text-xs font-semibold text-red-700 ring-1 ring-red-300 hover:bg-red-50">Step down from {t.profile.position}</button></form>
        </li>;
      })}
    </ul>
    {shown.length === 0 ? <p className="mt-4 text-sm text-slate-500">No staff match this filter.</p> : null}

    <section className="mt-6 rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
      <h2 className="font-display text-sm font-bold uppercase tracking-wide text-ink">Vacant positions</h2>
      {vacant.length === 0 ? <p className="mt-2 text-sm text-slate-500">No vacant positions.</p> : <ul className="mt-3 flex flex-wrap gap-2">{vacant.map((t) => <li key={t.profile.id} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm ring-1 ring-dashed ring-slate-300">{t.profile.position}<span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ring-1 ${LEVEL_PILL[t.profile.group]}`}>{LEVEL_LABEL[t.profile.group]}</span></li>)}</ul>}
      <p className="mt-2 text-xs text-slate-500">Use “Appoint to a position” above. Add new positions in Public profiles.</p>
    </section>

    <section className="mt-4 rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
      <h2 className="font-display text-sm font-bold uppercase tracking-wide text-ink">Recent history</h2>
      {history.length === 0 ? <p className="mt-2 text-sm text-slate-500">No appointments recorded yet.</p> : <ul className="mt-2 space-y-1 text-sm text-slate-600">{history.map((h) => <li key={String(h._id)}>{new Date(h.createdAt).toLocaleDateString('en-GB')} · {h.action === 'leadership.appointed' ? `${String(h.after)} appointed ${h.reason ?? ''}` : h.action === 'leadership.stepped_down' ? `${String(h.before)} stepped down as ${h.reason ?? ''}` : `Checks updated · ${h.reason ?? ''}`}</li>)}</ul>}
      <p className="mt-3 flex items-start gap-1.5 text-xs text-slate-500"><Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />Only status and dates are stored. Never upload PVG certificates or write certificate numbers here.</p>
    </section>
  </>;
}
