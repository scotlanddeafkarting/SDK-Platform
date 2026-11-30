import type { BotContext } from '../../../core/types/BotContext.js';
import {
  ensurePermanentMessage,
  type PermanentResult,
} from '../../../core/utils/permanentMessage.js';
import { buildRolesPanel } from '../messages.js';
import { findChannel } from '../../../config/guild.js';

export const ROLES_MESSAGE_KEY = 'roles';

/** Post or update the permanent notification-roles card in #choose-your-roles. */
export async function ensureRolesMessage(ctx: BotContext): Promise<PermanentResult> {
  return ensurePermanentMessage(
    ctx.client,
    ctx.logger,
    ROLES_MESSAGE_KEY,
    findChannel(ctx.guild, 'chooseYourRoles'),
    buildRolesPanel(ctx.guild),
  );
}
