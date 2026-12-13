import { describe, expect, it } from 'vitest';
import { SHEET_COLS, SHEET_HEADERS, decide, parseRow, rowHash, txToRow, type SheetTx } from '@/lib/finance/sheet-mapping';

const tx: SheetTx = {
  txId: 'SDK-FIN-2026-00001', date: new Date('2026-11-21T12:00:00Z'), financialYear: '2026-27', type: 'income', category: 'event_fee',
  description: 'Round 1 entry', amountPence: 2500, status: 'paid', method: 'bank_transfer', counterparty: 'A Driver',
  memberAccountId: null, eventRef: '21 Nov 2026 Larkhall', receiptNo: 'R-2026-00001', invoiceNo: null, version: 3, updatedAt: new Date('2026-11-22T10:00:00Z'),
};

describe('row mapping', () => {
  it('has 16 columns and writes them in header order', () => {
    expect(SHEET_HEADERS.length).toBe(SHEET_COLS);
    const row = txToRow(tx);
    expect(row).toHaveLength(SHEET_COLS);
    expect(row.slice(0, 8)).toEqual(['SDK-FIN-2026-00001', '2026-11-21', '2026-27', 'income', 'event_fee', 'Round 1 entry', '25.00', 'paid']);
  });
  it('round-trips through parseRow', () => {
    const p = parseRow(txToRow(tx));
    expect(p.ok).toBe(true);
    if (p.ok) expect(p.value).toMatchObject({ txId: tx.txId, amountPence: 2500, category: 'event_fee', type: 'income', eventRef: tx.eventRef });
  });
  it('accepts a new row typed by hand (no ID, £ sign, missing optional columns)', () => {
    const p = parseRow(['', '2026-12-01', '', 'expense', 'venue_booking', 'Larkhall booking', '£450', 'outstanding']);
    expect(p.ok && p.value).toMatchObject({ txId: null, amountPence: 45000, status: 'outstanding', method: 'other' });
  });
  it.each([
    [['', '01/12/2026', '', 'income', 'event_fee', 'x', '10'], 'Date'],
    [['', '2026-12-01', '', 'income', 'venue_booking', 'x', '10'], 'does not match'],
    [['', '2026-12-01', '', 'income', 'nope', 'x', '10'], 'Unknown category'],
    [['', '2026-12-01', '', 'income', 'event_fee', '', '10'], 'Description'],
    [['', '2026-12-01', '', 'income', 'event_fee', 'x', '-10'], 'Amount'],
    [['BAD-1', '2026-12-01', '', 'income', 'event_fee', 'x', '10'], 'not a valid'],
    [['', '2026-12-01', '', 'income', 'event_fee', 'x', '10', 'paid', 'cash', '', 'not-a-uuid'], 'Member Account ID'],
  ])('rejects invalid row %#', (row, msg) => {
    const p = parseRow(row);
    expect(p.ok).toBe(false);
    if (!p.ok) expect(p.error).toContain(msg);
  });
  it('fingerprint ignores version and timestamp but sees business edits', () => {
    const a = txToRow(tx);
    const b = txToRow({ ...tx, version: 9, updatedAt: new Date() });
    expect(rowHash(a)).toBe(rowHash(b));
    expect(rowHash(a)).not.toBe(rowHash(txToRow({ ...tx, amountPence: 2600 })));
  });
});

describe('sync decisions (duplicates and conflicts)', () => {
  const h = 'abc';
  it('nothing changed → in sync', () => expect(decide({ lastHash: h, currentRowHash: h, siteChangedSinceSync: false })).toBe('in_sync'));
  it('website changed → push to Sheet', () => expect(decide({ lastHash: h, currentRowHash: h, siteChangedSinceSync: true })).toBe('push_site'));
  it('Sheet changed → pull into website', () => expect(decide({ lastHash: h, currentRowHash: 'xyz', siteChangedSinceSync: false })).toBe('pull_sheet'));
  it('both changed → conflict (never overwrite)', () => expect(decide({ lastHash: h, currentRowHash: 'xyz', siteChangedSinceSync: true })).toBe('conflict'));
  it('never synced before → website wins', () => expect(decide({ lastHash: null, currentRowHash: 'xyz', siteChangedSinceSync: true })).toBe('push_site'));
});
