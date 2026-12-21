import { beforeEach, describe, expect, it, vi } from 'vitest';

const find = vi.hoisted(() => vi.fn());
vi.mock('@/lib/db', () => ({ connectDb: vi.fn() }));
vi.mock('@/lib/event-create', async () => ({
  toUkLocal: (d: Date) => d.toLocaleString('sv-SE', { timeZone: 'Europe/London' }).replace(' ', 'T').slice(0, 16),
}));
vi.mock('@/lib/karting', async (load) => ({ ...(await load<typeof import('@/lib/karting')>()), KartEvent: { find } }));

import { nextPublicEvents, publicEvents, toPublicEvent } from '@/lib/public-events';

const now = new Date('2027-01-10T12:00:00Z');
const base = { _id: 'e1', name: 'Practice', type: 'practice', circuit: 'Larkhall Circuit', startsAt: new Date('2027-07-03T18:30:00Z'), status: 'upcoming' };
const ev = (over: object = {}) => ({ ...base, ...over }) as unknown as Parameters<typeof toPublicEvent>[0];
const returns = (rows: unknown[]) => find.mockReturnValue({ sort: () => ({ limit: () => ({ lean: () => Promise.resolve(rows) }) }) });

beforeEach(() => find.mockReset());

describe('public events', () => {
  it('shows only the public fields, never bookings, payments or cancellation reasons', () => {
    const out = toPublicEvent(
      ev({ status: 'cancelled', registrations: [{ name: 'Private Person' }], waitingList: ['x'], details: 'staff note', feePence: 2500, cancelled: { reason: 'private reason' } }),
      now,
    );
    expect(Object.keys(out).sort()).toEqual(['art', 'date', 'id', 'status', 'time', 'title', 'type', 'venue']);
    expect(JSON.stringify(out)).not.toMatch(/private|staff note|2500/i);
  });
  it('uses UK time in summer', () => expect(toPublicEvent(ev(), now)).toMatchObject({ date: '2027-07-03', time: '19:30' }));
  it('stays upcoming all day, then becomes past', () => {
    const e = ev({ startsAt: new Date('2027-01-10T09:00:00Z') });
    expect(toPublicEvent(e, now).status).toBe('upcoming');
    expect(toPublicEvent(e, new Date('2027-01-11T09:00:00Z')).status).toBe('past');
  });
  it('keeps postponed and cancelled, and finished becomes past', () => {
    expect(toPublicEvent(ev({ status: 'postponed' }), now)).toMatchObject({ status: 'postponed', note: 'New date to be confirmed.' });
    expect(toPublicEvent(ev({ status: 'cancelled' }), now).status).toBe('cancelled');
    expect(toPublicEvent(ev({ status: 'finished' }), now).status).toBe('past');
  });
  it('asks the database only for events switched on and published, without private fields', async () => {
    returns([]);
    await publicEvents();
    const [filter, fields] = find.mock.calls[0] as [{ showOnWebsite: boolean; status: { $in: string[] } }, Record<string, number>];
    expect(filter.showOnWebsite).toBe(true);
    expect(filter.status.$in).not.toContain('draft');
    expect(filter.status.$in).not.toContain('awaiting_approval');
    for (const k of ['registrations', 'waitingList', 'details', 'cancelled', 'createdBy', 'feePence', 'payInfo']) expect(fields).not.toHaveProperty(k);
  });
  it('home page: next upcoming events first, limited', async () => {
    const day = (id: string, d: string, status = 'upcoming') => ev({ _id: id, startsAt: new Date(d), status });
    returns([day('c', '2099-03-01T10:00:00Z'), day('b', '2099-02-01T10:00:00Z'), day('x', '2099-01-15T10:00:00Z', 'cancelled'), day('a', '2099-01-01T10:00:00Z')]);
    expect((await nextPublicEvents(2)).map((e) => e.id)).toEqual(['a', 'b']);
  });
});
