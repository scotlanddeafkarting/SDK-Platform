import { Card, DataTable, PageTitle, StatusBadge } from '@/components/dashboard';
import { requireFinance } from '@/lib/finance/access';
import { STATUS_LABEL } from '@/lib/finance/constants';
import { isoDate } from '@/lib/finance/money';
import { cleanFy, eventPaymentStatus, financialYears } from '@/lib/finance/reports';
import { FyPicker } from '../finance/ui';

export const dynamic = 'force-dynamic';

/** Fixture & Event Officer: event payment STATUS only — no amounts and no other financial data. */
export default async function EventPayments({ searchParams }: { searchParams: Promise<{ fy?: string }> }) {
  await requireFinance('events');
  const years = await financialYears();
  const fy = cleanFy((await searchParams).fy, years);
  const rows = await eventPaymentStatus(fy);
  const events = [...new Set(rows.map((r) => r.eventRef ?? 'No event named'))];

  return (
    <>
      <PageTitle title="Event Payments" intro="Who has paid for each event. Amounts and other finance records are only visible to the Treasurer and Board.">
        <FyPicker years={years} fy={fy} path="/staff/event-payments" />
      </PageTitle>
      {rows.length === 0 ? <Card><p className="text-sm text-slate-600">No event fee records for {fy} yet.</p></Card> : (
        <div className="space-y-6">
          {events.map((ev) => {
            const list = rows.filter((r) => (r.eventRef ?? 'No event named') === ev);
            const paid = list.filter((r) => r.status === 'paid').length;
            return (
              <Card key={ev} title={ev} action={<span className="text-sm text-slate-600">{paid} of {list.length} paid</span>}>
                <DataTable caption={`Payment status for ${ev}`} headers={['Name', 'Status', 'Date']} rows={list.map((r) => [r.counterparty || '—', <StatusBadge key="s" status={STATUS_LABEL[r.status]} />, isoDate(r.date)])} />
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}
