import 'server-only';
import { guardianDb } from './announcement-media';

/**
 * Tell SDK Guardian an event changed (published, edited, booked, cancelled …).
 * Guardian then updates the Discord Event, the sign-up post in #event-calendar and the announcement.
 * A newer request replaces an older one still waiting. Never throws: Discord must not block the website.
 */
export async function queueEventSync(eventId: string): Promise<void> {
  try {
    const col = (await guardianDb()).collection('bot_jobs');
    await col.updateMany({ type: 'event.sync', eventId, status: 'pending' }, { $set: { status: 'cancelled', doneAt: new Date() } });
    await col.insertOne({
      type: 'event.sync',
      status: 'pending',
      eventId,
      siteUrl: (process.env.APP_URL ?? '').replace(/\/$/, ''),
      runAt: new Date(),
      createdAt: new Date(),
    });
  } catch (e) {
    console.error('[events] could not queue Discord sync:', e instanceof Error ? e.message : e);
  }
}

/** Event deleted on the website: Guardian removes its Discord Event, sign-up post and announcement. */
export async function queueEventDelete(eventId: string, discord: Record<string, unknown> | null): Promise<void> {
  if (!discord) return;
  try {
    const col = (await guardianDb()).collection('bot_jobs');
    await col.updateMany({ type: 'event.sync', eventId, status: 'pending' }, { $set: { status: 'cancelled', doneAt: new Date() } });
    await col.insertOne({ type: 'event.delete', status: 'pending', eventId, discord, runAt: new Date(), createdAt: new Date() });
  } catch (e) {
    console.error('[events] could not queue Discord delete:', e instanceof Error ? e.message : e);
  }
}
