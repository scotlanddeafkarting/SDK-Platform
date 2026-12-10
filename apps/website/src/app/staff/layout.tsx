import { DashboardShell } from '@/components/DashboardShell';
import { requirePermission } from '@/lib/auth/session';
import { staffNav } from '@/lib/nav';
import { connectDb } from '@/lib/db';
import { Enquiry } from '@/lib/enquiries';
import { SafeguardingReport } from '@/lib/safeguarding';
import { countUnclaimed } from '@/lib/discord-reports';
import { Account } from '@/lib/models';

export const dynamic = 'force-dynamic';

/** Every staff page is gated on the server. Only sections the person may open are listed. */
export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePermission('staff.access');
  const nav = staffNav(user.permissions);
  // Red badge: number of New contact messages this person is allowed to see.
  if (user.permissions.includes('members.read')) {
    try {
      await connectDb();
      const filter = user.permissions.includes('safeguarding.read') ? { status: 'new' as const } : { status: 'new' as const, topic: { $ne: 'safeguarding' as const } };
      const count = await Enquiry.countDocuments(filter);
      const item = nav.find((n) => n.href === '/staff/enquiries');
      if (item && count > 0) Object.assign(item, { badge: count });
    } catch { /* badge is optional — never block the staff portal */ }
  }
  if (user.permissions.includes('safeguarding.read')) {
    try {
      const count = await SafeguardingReport.countDocuments({ status: 'new' });
      const item = nav.find((n) => n.href === '/staff/safeguarding');
      if (item && count > 0) Object.assign(item, { badge: count });
      const unclaimed = await countUnclaimed();
      const reports = nav.find((n) => n.href === '/staff/reports');
      if (reports && unclaimed > 0) Object.assign(reports, { badge: unclaimed });
    } catch { /* optional */ }
  }
  if (user.permissions.includes('members.approve')) {
    try {
      await connectDb();
      const n = await Account.countDocuments({ membershipStatus: { $in: ['application_submitted', 'under_review', 'awaiting_payment'] } });
      const item = nav.find((x) => x.href === '/staff/members');
      if (item && n > 0) Object.assign(item, { badge: n });
    } catch { /* optional */ }
  }
  return <DashboardShell user={user} mode="staff" nav={nav}>{children}</DashboardShell>;
}
