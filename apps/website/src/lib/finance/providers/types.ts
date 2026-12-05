/**
 * Finance integration providers. Google Sheets is the first; Xero can be added later
 * behind the same interface without changing the finance pages.
 */
export type ProviderId = 'google_sheets' | 'xero';

export interface ProviderStatus {
  id: ProviderId;
  label: string;
  enabled: boolean;      // switched on in settings
  configured: boolean;   // all required settings present
  problem: string | null;
}

export interface SyncResult { pushed: number; pulled: number; created: number; conflicts: number; skipped: number; messages: string[] }

export interface FinanceProvider {
  status(): ProviderStatus;
  /** Makes a real request to the service. Throws with a readable message on failure. */
  verify(): Promise<{ title: string }>;
  sync(actor: { accountId: string; discordId: string }): Promise<SyncResult>;
}
