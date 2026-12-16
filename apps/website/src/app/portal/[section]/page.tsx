import { DigitalMembershipCard } from '@/components/DigitalMembershipCard';
import { ProfilePhotoEditor } from '@/components/ProfilePhotoEditor';
import Image from 'next/image';
import { notFound, redirect } from 'next/navigation';
import { PersonalPractice } from '@/components/PersonalPractice';
import { CheckCircle2, Gauge, Medal, Timer, Trophy } from 'lucide-react';
import { Card, ComingSoon, PageTitle, Stat, StatusBadge } from '@/components/dashboard';


import { requireUser } from '@/lib/auth/session';
import { hasMemberAccess } from '@/lib/member-access';

import { MEMBERSHIP_STATUS_LABELS } from '@/lib/rbac';
import { SectionTabs } from '@/components/SectionTabs';

const TAB_SETS: Record<string, { href: string; label: string }[]> = {
  membership: [{ href: '/portal/membership', label: 'Membership' }, { href: '/portal/card', label: 'Digital Card' }, { href: '/portal/discipline', label: 'Status' }],
  events: [{ href: '/portal/events', label: 'Upcoming Events' }, { href: '/portal/registration', label: 'Race Registration' }],
  results: [{ href: '/portal/results', label: 'Race Results' }, { href: '/portal/statistics', label: 'Statistics' }],
};
const TAB_OF: Record<string, string> = { membership: 'membership', card: 'membership', discipline: 'membership', events: 'events', registration: 'events', results: 'results', statistics: 'results' };

export default async function PortalSection({ params, searchParams }: { params: Promise<{ section: string }>; searchParams: Promise<{practice?:string;photo?:string}> }) {
  const { section } = await params;
  const user = await requireUser();
  const status = MEMBERSHIP_STATUS_LABELS[user.membershipStatus];
  const active = hasMemberAccess(user);
  if (!active && !['profile','membership','settings'].includes(section)) redirect('/portal?denied=1');

  const tabSet = TAB_OF[section];
  const tabs = tabSet ? <SectionTabs current={`/portal/${section}`} tabs={active ? TAB_SETS[tabSet]! : TAB_SETS[tabSet]!.filter((t) => t.href === '/portal/membership')} /> : null;

  switch (section) {
    case 'profile':
      return (
        <>
          <PageTitle title="My Profile" />
          <Card title="Profile photograph" className="mb-6"><ProfilePhotoEditor photo={user.profilePhoto} avatar={user.avatar} message={(await searchParams).photo}/></Card>
          <div className="grid gap-6 lg:grid-cols-3">
            <Card title="Linked Discord account">
              <div className="flex items-center gap-4">
                <Image src={user.avatar} alt="Your Discord profile picture" width={72} height={72} className="rounded-full ring-2 ring-saltire" />
                <div><p className="text-lg font-semibold">{user.displayName}</p><p className="text-sm text-slate-500">@{user.username}</p></div>
              </div>
              <dl className="mt-4 space-y-2 text-sm">
                <div className="flex justify-between"><dt className="text-slate-500">Discord User ID</dt><dd className="font-mono">{user.discordId}</dd></div>
                <div className="flex justify-between"><dt className="text-slate-500">SDK Member ID</dt><dd className="font-mono">{user.sdkMemberId}</dd></div>
                <div className="flex justify-between"><dt className="text-slate-500">SDK Discord server</dt><dd>{user.inGuild ? 'Member ✓' : 'Not a member'}</dd></div>
              </dl>
            </Card>
            <Card title="Personal & contact details" className="lg:col-span-2">
              <ComingSoon text="Personal details, contact details, emergency contact and communication preferences will be collected through the membership application (next development phase). Nothing is stored yet." />
            </Card>
          </div>
        </>
      );
    case 'membership':
      return (
        <>
          <PageTitle title="My Membership" />
          {tabs}
          <div className="grid gap-6 lg:grid-cols-2">
            <Card title="Status">
              <p className="mb-4"><StatusBadge status={status} /></p>
              <ol className="space-y-3">
                {(() => {
                  // How far along this person is, from their membership status.
                  const reached = ({ application_submitted: 2, under_review: 2, awaiting_payment: 3, active: 5 } as Record<string, number>)[user.membershipStatus] ?? 1;
                  return ['SDK account created (Discord sign-in)', 'Membership application sent', 'SDK review', 'Payment', 'Membership active'].map((s, i) => {
                    const done = i < reached;
                    return (
                      <li key={s} className="flex items-center gap-3">
                        {done ? <CheckCircle2 className="h-5 w-5 text-emerald-600" aria-hidden="true" /> : <span className="flex h-5 w-5 items-center justify-center rounded-full border-2 border-slate-300 text-[10px] font-bold text-slate-400">{i + 1}</span>}
                        <span className={done ? 'font-semibold' : 'text-slate-600'}>{s}{done && ' — done'}</span>
                      </li>
                    );
                  });
                })()}
              </ol>
            </Card>
            <Card title="Membership application">
              {['guest', 'application_incomplete', 'rejected', 'cancelled', 'expired'].includes(user.membershipStatus) ? (
                <>
                  <p className="text-sm text-slate-600">Apply online as an Adult (18+) or Junior (14–17) member. It takes about 10 minutes and saves as you go.</p>
                  <a href="/portal/membership/apply" className="mt-4 inline-flex h-11 items-center rounded-md bg-saltire px-5 text-sm font-semibold text-white hover:bg-saltire-dark">{user.membershipStatus === 'application_incomplete' ? 'Continue my application' : 'Apply for membership'}</a>
                </>
              ) : <p className="text-sm text-slate-600">Your application has been sent. You will see updates here.</p>}
            </Card>
          </div>
        </>
      );
    case 'card':
      return (
        <>
          <PageTitle title="My Membership" />
          {tabs}
          <DigitalMembershipCard user={user}/>
        </>
      );
    case 'events':
    case 'registration':
      return (
        <>
          <PageTitle title="Events & Bookings"></PageTitle>
          {tabs}
          <Card>
            <p className="text-slate-500">No confirmed events available yet.</p>
          </Card>
          <p className="mt-3 text-sm text-slate-600">Registration opens when your membership is active and the event registration system is connected.</p>
        </>
      );
    case 'results':
      return (
        <>
          <PageTitle title="Results & Statistics"></PageTitle>
          {tabs}
          <Card><p className="text-slate-500">No verified race results available yet.</p></Card>
        </>
      );
    case 'discipline':
      return <><PageTitle title="My Membership"/>{tabs}<Card title="Personal disciplinary records"><ComingSoon text="Disciplinary records are not connected. Your status cannot yet be confirmed."/></Card></>;
    case 'statistics':
      return (
        <>
          <PageTitle title="Results & Statistics"></PageTitle>
          {tabs}
          <PersonalPractice user={user} message={(await searchParams).practice}/>
          <h2 className="mb-3 text-lg font-bold">Official race statistics</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Stat icon={Gauge} label="Races" value="—" />
            <Stat icon={Trophy} label="Wins" value="—" tone="green" />
            <Stat icon={Medal} label="Podiums" value="—" />
            <Stat icon={Timer} label="Personal best lap" value="—" />
            <Stat icon={CheckCircle2} label="Attendance" value="—" tone="green" />
            <Stat icon={Trophy} label="Championship" value="—" />
          </div>
        </>
      );
    case 'championship':
      return (
        <>
          <PageTitle title="Championship Standings"></PageTitle>
          <Card title="Individual championship">No confirmed standings available yet.</Card>
          <div className="mt-6"><Card title="Team, Duo &amp; Quad championships">No confirmed team standings available yet.</Card></div>
        </>
      );
    case 'team':
      return (
        <>
          <PageTitle title="My Team"></PageTitle>
          <Card>No confirmed team assignment available yet.</Card>
        </>
      );
    case 'documents':
      return (
        <>
          <PageTitle title="Documents & Policies" />
          <Card>No approved member documents available yet.</Card>
          <p className="mt-3 text-sm text-slate-600">Approved documents will be published here by the Secretary.</p>
        </>
      );
    case 'notifications':
      return (
        <>
          <PageTitle title="Notifications"></PageTitle>
          <Card>No notifications available yet.</Card>
        </>
      );
    case 'settings':
      return (
        <>
          <PageTitle title="Settings" />
          <Card title="Accessibility">
            <ul className="space-y-2 text-sm text-slate-700">
              <li>• All notifications are visual and written — never sound only.</li>
              <li>• Reduced motion follows your device setting (the waving flag stops).</li>
              <li>• Full keyboard navigation with a visible focus outline.</li>
            </ul>
          </Card>
          <Card title="Communication preferences" className="mt-6"><ComingSoon text="Discord DM and email preferences — next development phase." /></Card>
        </>
      );
    default:
      notFound();
  }
}
