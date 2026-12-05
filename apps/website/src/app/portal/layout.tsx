import { DashboardShell } from '@/components/DashboardShell';
import { requireUser } from '@/lib/auth/session';
import { hasMemberAccess, isDeveloperPreview } from '@/lib/member-access';
import { MEMBER_NAV } from '@/lib/nav';

export const dynamic = 'force-dynamic';



export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const active = hasMemberAccess(user);
  return <DashboardShell user={user} mode="member" nav={active ? MEMBER_NAV : MEMBER_NAV.filter(n => ["/portal","/portal/profile","/portal/membership","/portal/settings"].includes(n.href))}>{children}</DashboardShell>;
}
