import { describe, expect, it } from 'vitest';
import { countedUrl } from '@/lib/analytics-filter';

const site = 'https://sdk.example';

describe('analytics: which addresses may be sent', () => {
  it.each(['/', '/events', '/news', '/legal/privacy'])('counts %s', (p) => expect(countedUrl(site + p)).toBe(site + p));
  it('removes search text and anchors', () => {
    expect(countedUrl(`${site}/events?q=Some%20Name#x`)).toBe(`${site}/events`);
    expect(countedUrl(`${site}/news/`)).toBe(`${site}/news`);
  });
  it.each(['/staff', '/staff/members?q=Name', '/staff/reports/12', '/portal', '/portal/payments/receipt/R1', '/signin?error=x', '/safeguarding', '/eventsx', '/legal/a/b', '/new-page'])(
    'never sends %s',
    (p) => expect(countedUrl(site + p)).toBeNull(),
  );
  it('sends nothing for a broken address', () => expect(countedUrl('not a url')).toBeNull());
});
