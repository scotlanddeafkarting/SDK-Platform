import 'server-only';
import { connectDb } from './db';
import { toUkLocal } from './event-create';
import { EVENT_TYPE_LABEL, KartEvent, type EventType, type KartEventDoc } from './karting';
import type { PublicEvent } from './public-events-shared';

/**
 * Events for the public website. An event is public only when BOTH are true:
 *  1. staff switched on "Show on public website" (showOnWebsite), and
 *  2. it is published (never Draft or Awaiting approval).
 * Only the fields below are read from the database: bookings, payments, staff notes and
 * cancellation reasons never reach a public page.
 */
const PUBLIC_STATUSES = ['upcoming', 'postponed', 'cancelled', 'finished'] as const;
const FIELDS = { name: 1, type: 1, circuit: 1, startsAt: 1, status: 1, 'external.country': 1 } as const;

type Source = Pick<KartEventDoc, '_id' | 'name' | 'type' | 'circuit' | 'startsAt' | 'status'> & { external?: { country?: string } | null };

/** Picture on the event tile. */
const ART: Partial<Record<EventType, PublicEvent['art']>> = { practice: 'practice', social: 'social', other: 'other' };

export function toPublicEvent(e: Source, now = new Date()): PublicEvent {
  const starts = new Date(e.startsAt);
  const [date, time] = toUkLocal(starts).split('T') as [string, string];
  const past = e.status === 'finished' || (e.status === 'upcoming' && date < toUkLocal(now).slice(0, 10));
  return {
    id: String(e._id),
    title: e.name,
    type: EVENT_TYPE_LABEL[e.type],
    art: ART[e.type] ?? 'championship',
    date,
    time,
    venue: e.external?.country ? `${e.circuit}, ${e.external.country}` : e.circuit,
    status: past ? 'past' : e.status === 'postponed' || e.status === 'cancelled' ? e.status : 'upcoming',
    ...(e.status === 'postponed' ? { note: 'New date to be confirmed.' } : {}),
  };
}

export async function publicEvents(): Promise<PublicEvent[]> {
  await connectDb();
  const rows = await KartEvent.find({ showOnWebsite: true, status: { $in: PUBLIC_STATUSES } }, FIELDS)
    .sort({ startsAt: -1 })
    .limit(200)
    .lean<Source[]>();
  const now = new Date();
  return rows.map((e) => toPublicEvent(e, now));
}

/** Home page: the next few events. */
export async function nextPublicEvents(limit = 4): Promise<PublicEvent[]> {
  return (await publicEvents())
    .filter((e) => e.status === 'upcoming')
    .sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`))
    .slice(0, limit);
}
