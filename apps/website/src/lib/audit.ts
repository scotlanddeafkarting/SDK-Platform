import 'server-only';
import { AuditLog } from './models';

export interface AuditInput {
  actorAccountId?: string | null;
  actorDiscordId?: string | null;
  action: string;
  targetId?: string | null;
  before?: unknown;
  after?: unknown;
  reason?: string | null;
}

/** Writes an audit entry. Never throws — a failed audit write is logged, not shown to the user. */
export async function audit(entry: AuditInput): Promise<void> {
  try {
    await AuditLog.create({ ...entry, source: 'website' });
  } catch (err) {
    console.error('[audit] failed to write entry', entry.action, err);
  }
}
