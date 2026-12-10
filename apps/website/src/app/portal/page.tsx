import Link from 'next/link';
import { AlertTriangle, ArrowRight, LockKeyhole } from 'lucide-react';
import { StatusBadge } from '@/components/dashboard';
import { SaltireHero } from '@/components/SaltireHero';
import { WidgetGrid } from '@/components/WidgetGrid';
import { requireUser } from '@/lib/auth/session';
import { connectDb } from '@/lib/db';
import { loadMemberWidgets } from '@/lib/member-dashboard-data';
import { hasMemberAccess, isDeveloperPreview } from '@/lib/member-access';
import { MEMBER_WIDGETS, cleanMemberLayout } from '@/lib/member-widgets';
import { Account } from '@/lib/models';
import { MEMBERSHIP_STATUS_LABELS } from '@/lib/rbac';
import { DashboardFrame } from '../staff/DashboardFrame';
import { resetMemberDashboard, saveMemberDashboard } from './dashboard-actions';

export const dynamic = 'force-dynamic';

export default async function PortalHome({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const user = await requireUser();
  const { denied } = await searchParams;
  const active = hasMemberAccess(user);
  await connectDb();
  const acc = await Account.findOne({ sdkAccountId: user.accountId }, { memberWidgets: 1 }).lean();
  const layout = cleanMemberLayout(acc?.memberWidgets ?? null, active);
  const views = await loadMemberWidgets(layout.map((l) => l.id), user);
  const options = MEMBER_WIDGETS.map((w) => ({ id: w.id, title: w.title, permission: w.members ? 'Active Members' : 'Everyone', allowed: active || !w.members }));
  const titles = Object.fromEntries(MEMBER_WIDGETS.map((w) => [w.id, w.title]));

  return <div className="sdk-member-overview">
    <section className="sdk-member-welcome relative isolate overflow-hidden"><SaltireHero /><span className="sdk-stats-shade absolute inset-0" aria-hidden="true" /><span className="sdk-tartan-corner" aria-hidden="true" /><div className="relative z-[2]"><p className="sdk-member-eyebrow">Scotland Deaf Karting / Member Portal</p><h1>Welcome back, <span>{user.displayName}</span></h1><p>Your SDK membership, racing and news in one place. Choose what you see with Customise.</p></div></section>
    {isDeveloperPreview(user) && <p className="sdk-member-alert" role="status">Developer preview — member pages unlocked for local testing. Actual membership status is unchanged.</p>}
    {denied && <p role="alert" className="sdk-member-alert"><AlertTriangle size={18} />You do not have permission to open that page.</p>}
    {!active && <section className="mt-4 rounded-xl bg-white p-5 shadow-sm ring-1 ring-amber-200"><h2 className="flex items-center gap-2 font-display text-sm font-bold uppercase tracking-wide text-ink"><LockKeyhole className="h-4 w-4" aria-hidden="true" />Membership access restricted</h2><p className="mt-2 text-sm text-slate-600">Your Discord account is linked. Full member access needs active SDK membership.</p><p className="mt-3"><StatusBadge status={MEMBERSHIP_STATUS_LABELS[user.membershipStatus]} /></p><Link className="sdk-member-button mt-4" href="/portal/membership">Membership <ArrowRight size={16} /></Link></section>}
    <div className="mt-6">
      <DashboardFrame options={options} layout={layout} saveDashboard={saveMemberDashboard} resetDashboard={resetMemberDashboard} lockedHint="Greyed widgets are for Active Members only.">
        <WidgetGrid layout={layout} titles={titles} views={views} />
      </DashboardFrame>
    </div>
  </div>;
}
