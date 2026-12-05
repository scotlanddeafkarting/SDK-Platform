import { describe, expect, it } from 'vitest';
import { csvCell, financialYearOf, financialYearRange, formatGBP, parseIsoDate, parsePence, penceToDecimal, toCsv } from '@/lib/finance/money';

describe('parsePence', () => {
  it.each([['25', 2500], ['25.5', 2550], ['25.50', 2550], ['£1,234.56', 123456], ['0.01', 1]])('%s → %i', (input, out) => expect(parsePence(input)).toBe(out));
  it.each(['', '0', '0.00', '-5', '12.345', 'abc', '1e3', '12,34.5x', '10000000', ' 5 5 '])('rejects %j', (input) => expect(parsePence(input)).toBeNull());
});

describe('formatting', () => {
  it('formats GBP and decimals', () => {
    expect(formatGBP(123456)).toBe('£1,234.56');
    expect(penceToDecimal(5)).toBe('0.05');
    expect(penceToDecimal(-1250)).toBe('-12.50');
  });
});

describe('financial year (April start)', () => {
  it('splits on 1 April', () => {
    expect(financialYearOf(new Date('2026-03-31T12:00:00Z'), 4)).toBe('2025-26');
    expect(financialYearOf(new Date('2026-04-01T12:00:00Z'), 4)).toBe('2026-27');
    expect(financialYearOf(new Date('2099-12-31T12:00:00Z'), 4)).toBe('2099-00');
  });
  it('supports calendar years', () => expect(financialYearOf(new Date('2026-07-01T12:00:00Z'), 1)).toBe('2026'));
  it('gives the right range and rejects bad labels', () => {
    const r = financialYearRange('2026-27', 4)!;
    expect(r.from.toISOString()).toBe('2026-04-01T00:00:00.000Z');
    expect(r.to.toISOString()).toBe('2027-04-01T00:00:00.000Z');
    expect(financialYearRange('2026-28', 4)).toBeNull();
    expect(financialYearRange('abc', 4)).toBeNull();
  });
});

describe('parseIsoDate', () => {
  it('accepts real dates only', () => {
    expect(parseIsoDate('2026-11-21')?.toISOString()).toBe('2026-11-21T12:00:00.000Z');
    expect(parseIsoDate('2026-02-30')).toBeNull();
    expect(parseIsoDate('21/11/2026')).toBeNull();
    expect(parseIsoDate('1800-01-01')).toBeNull();
  });
});

describe('CSV safety', () => {
  it('blocks spreadsheet formula injection', () => {
    expect(csvCell('=HYPERLINK("http://x")')).toBe(`"'=HYPERLINK(""http://x"")"`);
    expect(csvCell('+44')).toBe("'+44");
    expect(csvCell('-2')).toBe("'-2");
    expect(csvCell('@SUM(A1)')).toBe("'@SUM(A1)");
    expect(csvCell(12)).toBe('12');
  });
  it('quotes commas, quotes and new lines', () => {
    expect(toCsv(['a', 'b'], [['x,y', 'he said "hi"\nok']])).toBe('a,b\r\n"x,y","he said ""hi""\nok"\r\n');
  });
});
