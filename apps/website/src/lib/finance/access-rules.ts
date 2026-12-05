/** Pure finance permission rules (unit-tested). */
export interface FinanceAccess {
  /** Full ledger, reports, exports (Treasurer, Chairperson, authorised trustees). */
  read: boolean;
  /** Create/edit records, invoices, budgets, run sync (Treasurer). */
  manage: boolean;
  /** Event payment status only (Fixture & Event Officer). Implied by read. */
  events: boolean;
  /** True when access comes only from the localhost developer preview. */
  devPreview: boolean;
}
export type FinanceLevel = 'read' | 'manage' | 'events';

export function resolveFinanceAccess(permissions: readonly string[], devPreview: boolean): FinanceAccess {
  const p = new Set(permissions);
  const manage = p.has('finance.manage');
  const read = manage || p.has('finance.read');
  const events = read || p.has('finance.events.read');
  if (devPreview && !manage) return { read: true, manage: true, events: true, devPreview: true };
  return { read, manage, events, devPreview: false };
}
