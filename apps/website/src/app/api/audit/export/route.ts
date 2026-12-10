import { NextResponse, type NextRequest } from 'next/server';
import { audit } from '@/lib/audit';
import { getCurrentUser } from '@/lib/auth/session';
import { connectDb } from '@/lib/db';
import { discordLog } from '@/lib/discord-audit';
import { financeAccess } from '@/lib/finance/access';
import { AuditLog } from '@/lib/models';

export const dynamic = 'force-dynamic';

/** Protect against formula injection when the CSV is opened in Excel. */
const cell = (v: unknown) => { let s = v == null ? '' : typeof v === 'string' ? v : JSON.stringify(v); if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; return `"${s.replace(/"/g, '""')}"`; };

/** CSV export of the audit log. Needs audit.read. Finance details hidden without finance access. Audited. */
export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user || !user.permissions.includes('audit.read')) return new NextResponse('Forbidden', { status: 403 });
  const source = req.nextUrl.searchParams.get('source') === 'discord' ? 'discord' : 'web';
  await connectDb();
  let lines: string[];
  if (source === 'web') {
    const fin = financeAccess(user).read;
    const logs = await AuditLog.find({}).sort({ createdAt: -1 }).limit(50_000).lean();
    lines = ['When,Action,Actor account,Actor Discord ID,Target,Reason,Before,After', ...logs.map((l) => {
      const hide = l.action.startsWith('finance.') && !fin;
      return [l.createdAt.toISOString(), l.action, l.actorAccountId, l.actorDiscordId, l.targetId, hide ? 'hidden' : l.reason, hide ? '' : l.before, hide ? '' : l.after].map(cell).join(',');
    })];
  } else {
    const { rows } = await discordLog(5000);
    lines = ['When,Area,What,By,Kept until', ...rows.map((r) => [new Date(r.at).toISOString(), r.area, r.what, r.who, r.keep].map(cell).join(','))];
  }
  await audit({ actorAccountId: user.accountId, actorDiscordId: user.discordId, action: 'audit.exported', targetId: source, reason: `${lines.length - 1} rows` });
  const date = new Date().toISOString().slice(0, 10);
  return new NextResponse('﻿' + lines.join('\r\n'), { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="sdk-audit-${source}-${date}.csv"`, 'Cache-Control': 'no-store' } });
}
