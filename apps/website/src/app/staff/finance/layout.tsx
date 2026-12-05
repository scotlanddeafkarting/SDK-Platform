import { requireFinance } from '@/lib/finance/access';

export const dynamic = 'force-dynamic';

/** All /staff/finance pages require finance.read (checked again in each page and action). */
export default async function FinanceLayout({ children }: { children: React.ReactNode }) {
  const { access } = await requireFinance('read');
  return (
    <>
      {access.devPreview && (
        <p className="mb-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          Localhost developer preview: you have full finance access for testing only. This never applies in production.
        </p>
      )}
      {children}
    </>
  );
}
