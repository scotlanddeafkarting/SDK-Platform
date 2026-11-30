import type { BotContext } from '../../../core/types/BotContext.js';
import {
  ensurePermanentMessage,
  type PermanentResult,
} from '../../../core/utils/permanentMessage.js';
import { buildRulesMessage } from '../messages.js';
import { getCurrentRulesVersion } from './onboardingService.js';
import { findChannel } from '../../../config/guild.js';

export const RULES_MESSAGE_KEY = 'rules';

/** Post or update the permanent rules message in #sdk-rules. */
export async function ensureRulesMessage(ctx: BotContext): Promise<PermanentResult> {
  const version = await getCurrentRulesVersion();
  return ensurePermanentMessage(
    ctx.client,
    ctx.logger,
    RULES_MESSAGE_KEY,
    findChannel(ctx.guild, 'sdkRules'),
    buildRulesMessage(ctx.guild, version),
  );
}
