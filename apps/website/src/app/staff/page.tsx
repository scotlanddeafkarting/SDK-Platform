import Link from 'next/link';
import { AlertCircle, CheckCircle2, Circle, XCircle, Users, ClipboardList, Mail, Shield, Server, Flag, Megaphone, Wallet, Landmark, KeyRound, Clock, ArrowUpRight, CalendarPlus, Vote, Trophy, LayoutDashboard } from 'lucide-react';
import { SaltireHero } from '@/components/SaltireHero';
import { requirePermission } from '@/lib/auth/session';
import { loadWidgets, type Tone } from '@/lib/dashboard-data';
import { cleanLayout, WIDGETS, type LayoutItem } from '@/lib/dashboard-widgets';
import { connectDb } from '@/lib/db';
import { Account } from '@/lib/models';
import { DashboardFrame } from './DashboardFrame';
import { resetDashboard, saveDashboard } from './dashboard-actions';

export const dynamic = 'force-dynamic';

const TONE: Record<Tone, string> = { green: 'text-emerald-700', amber: 'text-amber-700', red: 'text-red-700', blue: 'text-saltire', grey: 'text-slate-500' };
const ICON: Record<Tone, typeof CheckCircle2> = { green: CheckCircle2, amber: AlertCircle, red: XCircle, blue: Circle, grey: Circle };

const WIDGET_ICONS: Record<string, typeof Users> = { action: AlertCircle, members: Users, apps: ClipboardList, renew: Clock, enq: Mail, sg: Shield, reports: Flag, guardian: Server, events: Flag, ann: Megaphone, finance: Wallet, board: Landmark, access: KeyRound, championships: Trophy, calendar: Clock };
export default async function StaffDashboard() {
  const user = await requirePermission('staff.access');
  await connectDb();
  const acc = await Account.findOne({ sdkAccountId: user.accountId }, { dashboardWidgets: 1 }).lean();
  const layout: LayoutItem[] = cleanLayout(acc?.dashboardWidgets ?? null, user.permissions);
  const views = await loadWidgets(layout.map((l) => l.id), user);
  const options = WIDGETS.map((w) => ({ id: w.id, title: w.title, permission: w.permission === 'staff.access' ? 'All staff' : `Permission: ${w.permission}`, allowed: user.permissions.includes(w.permission) }));

  return <>
    <div className="relative isolate overflow-hidden rounded-2xl border border-sky-700/60 bg-[#0b192a] px-6 py-8 sm:px-8">
      <div className="pointer-events-none absolute inset-y-0 right-0 w-full opacity-40 sm:w-3/5" style={{maskImage:'linear-gradient(to right, transparent, black 42%)'}}><SaltireHero /></div>
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#081525] via-[#081525]/60 to-transparent"/>
      <div className="relative flex items-center gap-5"><LayoutDashboard className="hidden h-12 w-12 shrink-0 text-sky-200 sm:block" aria-hidden="true"/><div><p className="text-xs font-bold uppercase tracking-[0.2em] text-sky-300">SDK Staff Command Centre</p><h1 className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-4xl">Welcome back, {user.displayName}</h1><p className="mt-2 text-sm text-slate-300">Scotland Deaf Karting · {new Date().toLocaleDateString('en-GB',{timeZone:'Europe/London',weekday:'long',day:'numeric',month:'long',year:'numeric'})}</p></div></div>
    </div>
    <div className="my-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {[
        {label:'Manage events',hint:'Race bookings & fixtures',href:'/staff/events',icon:CalendarPlus,allowed:user.permissions.includes('events.update')},
        {label:'Announcements',hint:'Club communications',href:'/staff/announcements',icon:Megaphone,allowed:user.permissions.includes('announcements.manage')},
        {label:'Applications',hint:'Review membership',href:'/staff/members/applications',icon:ClipboardList,allowed:user.permissions.includes('members.approve')},
        {label:'Board voting',hint:'Meetings & decisions',href:'/staff/voting',icon:Vote,allowed:user.permissions.includes('governance.read')}
      ].filter(a=>a.allowed).map(({label,hint,href,icon:ActionIcon})=><Link key={href} href={href} className="flex items-center gap-3 rounded-xl border border-[#294661] bg-[#0c1b2e] p-4 transition-colors hover:border-sky-500"><div className="rounded-lg bg-sky-900/40 p-3 text-sky-300"><ActionIcon className="h-5 w-5" aria-hidden="true"/></div><div className="min-w-0 flex-1"><p className="font-bold text-white">{label}</p><p className="text-xs text-slate-500">{hint}</p></div><ArrowUpRight className="h-4 w-4 text-sky-300" aria-hidden="true"/></Link>)}
    </div>
    <DashboardFrame options={options} layout={layout} saveDashboard={saveDashboard} resetDashboard={resetDashboard}>
      {layout.length === 0 ? <p className="text-sm text-slate-500">No widgets turned on. Press Customise to add some.</p> : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {layout.map(({ id, size }) => {
            const def = WIDGETS.find((w) => w.id === id)!;
            const v = views.get(id);
            const WidgetIcon = WIDGET_ICONS[id] ?? Circle;
            return <section key={id} aria-labelledby={`w-${id}`} className={`relative min-h-40 overflow-hidden rounded-xl border border-[#305371] bg-gradient-to-br from-[#122b45] via-[#0d1d30] to-[#091523] p-5 shadow-[inset_0_-2px_0_#168ddd55] ${size === 'wide' ? 'sm:col-span-2' : ''}`}>
              <div className="flex items-center justify-between gap-2">
                <h2 id={`w-${id}`} className="flex items-center gap-3 text-sm font-bold tracking-wide text-white"><span className="rounded-lg bg-sky-900/40 p-2 text-sky-300"><WidgetIcon className="h-5 w-5" aria-hidden="true"/></span>{def.title}</h2>
                {v?.href ? <Link href={v.href} className="text-sm font-semibold text-saltire hover:underline">{v.linkLabel ?? 'Open'}</Link> : null}
              </div>
              {v?.membership ? <div className="mt-4 flex flex-wrap items-center gap-4"><div className="relative grid h-24 w-24 shrink-0 place-items-center rounded-full" style={{background: (()=>{const {members,guests,other}=v.membership;const total=members+guests+other;if(!total)return '#334155';const a=members/total*100;const b=(members+guests)/total*100;return `conic-gradient(#34d399 0% ${a}%, #168ddd ${a}% ${b}%, #64748b ${b}% 100%)`})()}}><div className="grid h-[76px] w-[76px] place-content-center rounded-full bg-[#0d1d30] text-center"><span className="text-2xl font-bold text-white">{v.membership.members+v.membership.guests+v.membership.other}</span><span className="text-[10px] text-slate-400">Discord users</span></div></div><div className="space-y-2 text-xs">{[['SDK members',v.membership.members,'bg-emerald-400'],['Guests',v.membership.guests,'bg-sky-500'],['Other',v.membership.other,'bg-slate-500']].map(([label,count,color])=><div key={label} className="flex items-center gap-2"><span className={`h-2 w-2 rounded-full ${color}`}/><span>{label}</span><strong className="ml-auto text-white">{count}</strong></div>)}</div></div> : v?.value ? <p className="mt-4 text-4xl font-bold tabular-nums tracking-tight text-white">{v.value}</p> : null}
              <ul className="mt-3 space-y-2 text-sm">
                {(v?.lines ?? []).map((l, i) => { const I = ICON[l.tone]; return <li key={i} className={`flex items-start gap-2 ${TONE[l.tone]}`}><I className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />{l.text}</li>; })}
              </ul>
            </section>;
          })}
        </div>
      )}
    </DashboardFrame>
  </>;
}