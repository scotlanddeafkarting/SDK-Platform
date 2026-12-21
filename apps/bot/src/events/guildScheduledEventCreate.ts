import { Events } from 'discord.js';
import { isFeatureEnabled } from '../config/features.js';
import { defineEvent } from '../core/types/Event.js';
import { importScheduled } from '../modules/events/eventService.js';

/** A Discord Event was created: copy it to the website (staff check it there). */
export default defineEvent({
  name: Events.GuildScheduledEventCreate,
  async execute(ctx, se) {
    if (!isFeatureEnabled('events')) return;
    await importScheduled(ctx, se).catch((e: unknown) => {
      ctx.logger.warn(
        { err: e instanceof Error ? e.message : e, id: se.id },
        'Discord Event not copied',
      );
    });
  },
});
