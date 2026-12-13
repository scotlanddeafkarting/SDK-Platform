import 'server-only';
import { createSign } from 'node:crypto';

/**
 * Minimal Google Sheets API v4 client using a service account (no extra npm packages).
 * Docs: https://developers.google.com/sheets/api/reference/rest
 *       https://developers.google.com/identity/protocols/oauth2/service-account
 */
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SCOPE = 'https://www.googleapis.com/auth/spreadsheets';
const API = 'https://sheets.googleapis.com/v4/spreadsheets';

const b64url = (input: Buffer | string) => Buffer.from(input).toString('base64url');

let cached: { token: string; exp: number; email: string } | null = null;

async function accessToken(email: string, privateKey: string): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (cached && cached.email === email && cached.exp - 60 > now) return cached.token;
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = b64url(JSON.stringify({ iss: email, scope: SCOPE, aud: TOKEN_URL, iat: now, exp: now + 3600 }));
  const signer = createSign('RSA-SHA256');
  signer.update(`${header}.${claims}`);
  let signature: string;
  try {
    signature = b64url(signer.sign(privateKey.replace(/\\n/g, '\n')));
  } catch {
    throw new Error('The Google service account private key could not be read. Check GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY.');
  }
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${header}.${claims}.${signature}` }),
    cache: 'no-store',
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`Google sign-in failed (${res.status}). Check the service account email and key.`);
  const data = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!data.access_token) throw new Error('Google sign-in returned no access token.');
  cached = { token: data.access_token, exp: now + (data.expires_in ?? 3600), email };
  return data.access_token;
}

export class SheetsClient {
  constructor(private email: string, private key: string, private spreadsheetId: string) {}

  private async call<T>(path: string, init: RequestInit = {}): Promise<T> {
    const token = await accessToken(this.email, this.key);
    const res = await fetch(`${API}/${encodeURIComponent(this.spreadsheetId)}${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) },
      cache: 'no-store',
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) {
      let detail = '';
      try { detail = ((await res.json()) as { error?: { message?: string } }).error?.message ?? ''; } catch { /* ignore */ }
      if (res.status === 403) throw new Error('Google Sheets refused access (403). Share the spreadsheet with the service account email as an Editor.');
      if (res.status === 404) throw new Error('Spreadsheet not found (404). Check GOOGLE_SHEETS_SPREADSHEET_ID.');
      throw new Error(`Google Sheets error ${res.status}${detail ? `: ${detail.slice(0, 200)}` : ''}`);
    }
    return (await res.json()) as T;
  }

  async metadata(): Promise<{ title: string; tabs: string[] }> {
    const d = await this.call<{ properties: { title: string }; sheets: { properties: { title: string } }[] }>('?fields=properties.title,sheets.properties.title');
    return { title: d.properties.title, tabs: d.sheets.map((s) => s.properties.title) };
  }

  async addTab(title: string): Promise<void> {
    await this.call(':batchUpdate', { method: 'POST', body: JSON.stringify({ requests: [{ addSheet: { properties: { title, gridProperties: { frozenRowCount: 1 } } } }] }) });
  }

  async read(range: string): Promise<string[][]> {
    const d = await this.call<{ values?: string[][] }>(`/values/${encodeURIComponent(range)}?valueRenderOption=FORMATTED_VALUE&majorDimension=ROWS`);
    return d.values ?? [];
  }

  /** Writes several ranges in one request. RAW = values are stored exactly as text (no formulas run). */
  async writeMany(data: { range: string; values: string[][] }[], input: 'RAW' | 'USER_ENTERED' = 'RAW'): Promise<void> {
    if (data.length === 0) return;
    await this.call('/values:batchUpdate', { method: 'POST', body: JSON.stringify({ valueInputOption: input, data }) });
  }

  /** OVERWRITE fills the next empty rows (keeps pre-formatted rows and dropdowns); INSERT_ROWS adds new rows. */
  async append(range: string, values: string[][], input: 'RAW' | 'USER_ENTERED' = 'RAW', mode: 'INSERT_ROWS' | 'OVERWRITE' = 'INSERT_ROWS'): Promise<void> {
    if (values.length === 0) return;
    await this.call(`/values/${encodeURIComponent(range)}:append?valueInputOption=${input}&insertDataOption=${mode}`, { method: 'POST', body: JSON.stringify({ values }) });
  }
}
