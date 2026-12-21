import { Events } from 'discord.js';
import { isFeatureEnabled } from '../config/features.js';
import { defineEvent } from '../core/types/Event.js';
import { updateScheduled } from '../modules/events/eventService.js';

/** A Discord Event was edited: update the website copy while it is not yet published. */
export default defineEvent({
  name: Events.GuildScheduledEventUpdate,
  async execute(ctx, _old, se) {
    if (!isFeatureEnabled('events')) return;
    await updateScheduled(ctx, se).catch((e: unknown) => {
      ctx.logger.warn(
        { err: e instanceof Error ? e.message : e, id: se.id },
        'Discord Event not copied',
      );
    });
  },
});
