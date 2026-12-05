import { NextResponse, type NextRequest } from 'next/server';
import { audit } from '@/lib/audit';
import { getCurrentUser } from '@/lib/auth/session';
import { financeAccess } from '@/lib/finance/access';
import { METHOD_LABEL, STATUS_LABEL, TX_CATEGORIES, categoryLabel } from '@/lib/finance/constants';
import { isoDate, penceToDecimal, toCsv } from '@/lib/finance/money';
import { cleanFy, financialYears, listTransactions, summary } from '@/lib/finance/reports';

export const dynamic = 'force-dynamic';

/** CSV export. Requires finance.read (checked here on the server). Every export is audited. */
export async function GET(req: NextRequest) {
  try {
    return await exportCsv(req);
  } catch (err) {
    console.error('[finance] export failed:', err);
    return NextResponse.json({ error: 'Export is unavailable right now' }, { status: 503 });
  }
}

async function exportCsv(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  if (!financeAccess(user).read) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const p = req.nextUrl.searchParams;
  const years = await financialYears();
  const fy = cleanFy(p.get('fy') ?? undefined, years);
  let csv: string;
  let name: string;

  if (p.get('report') === 'categories') {
    const s = await summary(fy);
    csv = toCsv(['Financial Year', 'Type', 'Category', 'Budget (GBP)', 'Actual paid (GBP)'], TX_CATEGORIES.map((c) => {
      const b = s.budgets.find((x) => x.category === c.key)?.amountPence;
      return [fy, c.type, c.label, b === undefined ? '' : penceToDecimal(b), penceToDecimal(s.byCategory.get(c.key) ?? 0)];
    }));
    name = `sdk-income-expenditure-${fy}.csv`;
  } else {
    const txs = await listTransactions({ fy, type: p.get('type') ?? undefined, status: p.get('status') ?? undefined, category: p.get('category') ?? undefined, q: p.get('q') ?? undefined }, 100_000);
    csv = toCsv(
      ['ID', 'Date', 'Financial Year', 'Type', 'Category', 'Description', 'Amount (GBP)', 'Status', 'Method', 'Payer / Payee', 'Event', 'Receipt No', 'Invoice No'],
      txs.map((t) => [t.txId, isoDate(t.date), t.financialYear, t.type, categoryLabel(t.category), t.description, penceToDecimal(t.amountPence), STATUS_LABEL[t.status], METHOD_LABEL[t.method], t.counterparty, t.eventRef, t.receiptNo, t.invoiceNo]),
    );
    name = `sdk-transactions-${fy}${p.get('status') ? `-${p.get('status')}` : ''}.csv`.replace(/[^a-z0-9.\-]/gi, '_');
  }
  await audit({ actorAccountId: user.accountId, actorDiscordId: user.discordId, action: 'finance.export', targetId: fy, reason: name });
  return new NextResponse('﻿' + csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${name}"`,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
