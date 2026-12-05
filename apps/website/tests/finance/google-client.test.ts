import { createVerify, generateKeyPairSync } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SheetsClient } from '@/lib/finance/providers/google-client';

/**
 * Integration test for the Google Sheets API client against a simulated Google API
 * (no real network). Checks the service-account sign-in, request format and error messages.
 */
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString().replace(/\n/g, '\\n'); // as stored in .env

afterEach(() => vi.unstubAllGlobals());

function fakeGoogle(handler: (url: string, init: RequestInit) => { status: number; body: unknown }) {
  const calls: { url: string; init: RequestInit }[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const r = handler(url, init);
    return new Response(JSON.stringify(r.body), { status: r.status, headers: { 'Content-Type': 'application/json' } });
  }));
  return calls;
}

describe('SheetsClient', () => {
  it('signs in with a valid RS256 service-account JWT, then reads values', async () => {
    const calls = fakeGoogle((url) => url.includes('oauth2') ? { status: 200, body: { access_token: 'tok-1', expires_in: 3600 } } : { status: 200, body: { values: [['ID', 'Date']] } });
    const c = new SheetsClient('sdk-ledger@sdk.iam.gserviceaccount.com', pem, 'sheet_id_abcdefghijklmnopqrstu');
    expect(await c.read("'SDK Transactions'!A1:P1")).toEqual([['ID', 'Date']]);

    const assertion = new URLSearchParams(String(calls[0]!.init.body)).get('assertion')!;
    const [h, p, sig] = assertion.split('.');
    const claims = JSON.parse(Buffer.from(p!, 'base64url').toString());
    expect(JSON.parse(Buffer.from(h!, 'base64url').toString())).toEqual({ alg: 'RS256', typ: 'JWT' });
    expect(claims).toMatchObject({ iss: 'sdk-ledger@sdk.iam.gserviceaccount.com', scope: 'https://www.googleapis.com/auth/spreadsheets', aud: 'https://oauth2.googleapis.com/token' });
    expect(createVerify('RSA-SHA256').update(`${h}.${p}`).verify(publicKey, Buffer.from(sig!, 'base64url'))).toBe(true);
    expect((calls[1]!.init.headers as Record<string, string>).Authorization).toBe('Bearer tok-1');
  });

  it('writes RAW values (no formulas are executed)', async () => {
    const calls = fakeGoogle((url) => url.includes('oauth2') ? { status: 200, body: { access_token: 't', expires_in: 3600 } } : { status: 200, body: {} });
    const c = new SheetsClient('a@b.iam.gserviceaccount.com', pem, 'sheet_id_abcdefghijklmnopqrstu');
    await c.writeMany([{ range: 'A2:B2', values: [['=1+1', 'x']] }]);
    await c.append('A:P', [['y']]);
    const writes = calls.filter((x) => x.url.includes('sheets.googleapis.com'));
    expect(JSON.parse(String(writes[0]!.init.body)).valueInputOption).toBe('RAW');
    expect(writes[1]!.url).toContain('valueInputOption=RAW');
  });

  it('explains 403 (not shared) and 404 (wrong ID) clearly', async () => {
    fakeGoogle((url) => url.includes('oauth2') ? { status: 200, body: { access_token: 't', expires_in: 3600 } } : { status: 403, body: { error: { message: 'denied' } } });
    await expect(new SheetsClient('c@b.iam.gserviceaccount.com', pem, 'sheet_id_abcdefghijklmnopqrstu').metadata()).rejects.toThrow(/Share the spreadsheet/);
    fakeGoogle((url) => url.includes('oauth2') ? { status: 200, body: { access_token: 't', expires_in: 3600 } } : { status: 404, body: {} });
    await expect(new SheetsClient('d@b.iam.gserviceaccount.com', pem, 'sheet_id_abcdefghijklmnopqrstu').metadata()).rejects.toThrow(/not found/);
  });

  it('reports a bad private key without leaking it', async () => {
    fakeGoogle(() => ({ status: 200, body: {} }));
    await expect(new SheetsClient('e@b.iam.gserviceaccount.com', 'not-a-key', 'sheet_id_abcdefghijklmnopqrstu').metadata()).rejects.toThrow(/private key could not be read/);
  });

  it('reports failed Google sign-in', async () => {
    fakeGoogle(() => ({ status: 400, body: { error: 'invalid_grant' } }));
    await expect(new SheetsClient('f@b.iam.gserviceaccount.com', pem, 'sheet_id_abcdefghijklmnopqrstu').read('A1')).rejects.toThrow(/sign-in failed/);
  });
});
