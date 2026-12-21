import { Events } from 'discord.js';
import { isFeatureEnabled } from '../config/features.js';
import { defineEvent } from '../core/types/Event.js';
import { deleteScheduled } from '../modules/events/eventService.js';

/** A Discord Event was deleted: remove the website copy if it was never published. */
export default defineEvent({
  name: Events.GuildScheduledEventDelete,
  async execute(ctx, se) {
    if (!isFeatureEnabled('events')) return;
    await deleteScheduled(ctx, se).catch((e: unknown) => {
      ctx.logger.warn(
        { err: e instanceof Error ? e.message : e, id: se.id },
        'Discord Event not copied',
      );
    });
  },
});
