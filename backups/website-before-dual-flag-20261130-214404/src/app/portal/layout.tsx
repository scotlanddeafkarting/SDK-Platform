import { DashboardShell } from '@/components/DashboardShell';
import { requireUser } from '@/lib/auth/session';
import { MEMBER_NAV } from '@/lib/nav';

export const dynamic = 'force-dynamic';



export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return <DashboardShell user={user} mode="member" nav={MEMBER_NAV}>{children}</DashboardShell>;
}
