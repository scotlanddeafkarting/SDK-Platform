import 'server-only';
import { googleSheetsProvider } from './google-sheets';
import { xeroProvider } from './xero';
import type { FinanceProvider, ProviderId } from './types';

export const PROVIDERS: Record<ProviderId, FinanceProvider> = { google_sheets: googleSheetsProvider, xero: xeroProvider };
export type { ProviderId, ProviderStatus, SyncResult } from './types';
