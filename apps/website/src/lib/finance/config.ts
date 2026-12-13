import 'server-only';
import { z } from 'zod';

/**
 * Finance settings (server-side only — never sent to the browser).
 * Google Sheets uses a Google Cloud *service account*; see docs/FINANCE.md.
 */
const schema = z.object({
  FINANCE_FY_START_MONTH: z.coerce.number().int().min(1).max(12).default(9),
  GOOGLE_SHEETS_ENABLED: z.enum(['true', 'false']).default('false'),
  GOOGLE_SHEETS_SPREADSHEET_ID: z.string().regex(/^[A-Za-z0-9_-]{20,100}$/).optional().or(z.literal('')),
  GOOGLE_SHEETS_TAB: z.string().min(1).max(60).default('SDK Transactions'),
  /** 'treasurer' = the Treasurer's own Transactions tab (A–J their columns, K = SDK ID). 'sdk' = the website's own tab layout. */
  GOOGLE_SHEETS_LAYOUT: z.enum(['sdk', 'treasurer']).default('sdk'),
  GOOGLE_SERVICE_ACCOUNT_EMAIL: z.string().email().optional().or(z.literal('')),
  GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY: z.string().optional().or(z.literal('')),
  FINANCE_XERO_ENABLED: z.enum(['true', 'false']).default('false'),
});

export type FinanceConfig = z.infer<typeof schema> & { googleConfigured: boolean; configProblem: string | null };

export function financeConfig(): FinanceConfig {
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const base = schema.parse({});
    return { ...base, googleConfigured: false, configProblem: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') };
  }
  const c = parsed.data;
  const missing: string[] = [];
  if (c.GOOGLE_SHEETS_ENABLED === 'true') {
    if (!c.GOOGLE_SHEETS_SPREADSHEET_ID) missing.push('GOOGLE_SHEETS_SPREADSHEET_ID');
    if (!c.GOOGLE_SERVICE_ACCOUNT_EMAIL) missing.push('GOOGLE_SERVICE_ACCOUNT_EMAIL');
    if (!c.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY?.includes('PRIVATE KEY')) missing.push('GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY');
  }
  return {
    ...c,
    googleConfigured: c.GOOGLE_SHEETS_ENABLED === 'true' && missing.length === 0,
    configProblem: missing.length ? `Missing or invalid: ${missing.join(', ')}` : null,
  };
}
