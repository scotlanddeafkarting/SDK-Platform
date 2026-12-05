import { DashboardShell } from '@/components/DashboardShell';
import { requirePermission } from '@/lib/auth/session';
import { staffNav } from '@/lib/nav';

export const dynamic = 'force-dynamic';

/** Every staff page is gated on the server. Only sections the person may open are listed. */
export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePermission('staff.access');
  return <DashboardShell user={user} mode="staff" nav={staffNav(user.permissions)}>{children}</DashboardShell>;
}
