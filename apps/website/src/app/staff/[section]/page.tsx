import { notFound } from 'next/navigation';
import { Card, PageTitle } from '@/components/dashboard';
import { requirePermission } from '@/lib/auth/session';
import { STAFF_SECTIONS } from '@/lib/rbac';

/**
 * Fallback for staff sections without their own page. Every section now has a dedicated route
 * except Settings. Unknown sections → 404.
 */
export default async function StaffSection({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  const meta = STAFF_SECTIONS.find((s) => s.slug === section && s.slug !== '');
  if (!meta) notFound();
  // Server-side permission check for THIS section (not just hidden in the menu).
  await requirePermission(meta.permission);

  switch (section) {
    case 'settings':
      return (<><PageTitle title={meta.label} /><Card title="Environment"><dl className="space-y-2 text-sm"><div className="flex justify-between"><dt>Mode</dt><dd className="font-mono">{process.env.NODE_ENV}</dd></div><div className="flex justify-between"><dt>Database</dt><dd className="font-mono">{process.env.MONGODB_DB_NAME}</dd></div><div className="flex justify-between"><dt>Guild check required</dt><dd className="font-mono">{process.env.REQUIRE_GUILD_MEMBERSHIP}</dd></div></dl></Card></>);
    default:
      notFound();
  }
}
