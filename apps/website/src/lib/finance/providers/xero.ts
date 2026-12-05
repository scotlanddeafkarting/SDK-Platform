import 'server-only';
import { financeConfig } from '../config';
import type { FinanceProvider, ProviderStatus } from './types';

/**
 * Xero Accounting — PLACEHOLDER, switched off.
 * Not implemented until SDK approves it. It never makes any network request.
 * When approved: OAuth 2.0 (Xero app), map transactions to Xero Bank Transactions/Invoices,
 * reuse the same txId for duplicate prevention. See docs/FINANCE.md.
 */
export const xeroProvider: FinanceProvider = {
  status(): ProviderStatus {
    const requested = financeConfig().FINANCE_XERO_ENABLED === 'true';
    return { id: 'xero', label: 'Xero Accounting', enabled: false, configured: false, problem: requested ? 'Xero is not built yet. It stays off until SDK approves it.' : 'Off — awaiting SDK approval' };
  },
  async verify() { throw new Error('Xero integration is not enabled.'); },
  async sync() { throw new Error('Xero integration is not enabled.'); },
};
