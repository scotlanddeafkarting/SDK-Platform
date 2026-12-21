import { Events } from 'discord.js';
import { isFeatureEnabled } from '../config/features.js';
import { commandLabel, COMMANDS_HASH_KEY, syncCommands } from '../core/commands/commandSync.js';
import { getBotSetting, setBotSetting } from '../core/database/models/BotSetting.js';
import { startHeartbeat } from '../core/health/heartbeat.js';
import { startRosterSnapshot } from '../core/health/roster.js';
import { startupReport } from '../core/logging/startupReport.js';
import { defineEvent } from '../core/types/Event.js';
import {
  deleteExpiredReports,
  ensureReportPanel,
  loadOpenTicketChannels,
} from '../modules/reports/reportService.js';
import { startAnnounceJobs } from '../modules/announcements/announceJobs.js';
import { startMemberRoleJobs } from '../modules/membership/memberRoleJobs.js';
import { startEventJobs } from '../modules/events/eventService.js';
import { startReportJobs } from '../modules/reports/reportJobs.js';
import { ensureRolesMessage } from '../modules/welcome/services/rolesMessage.js';
import { ensureRulesMessage } from '../modules/welcome/services/rulesMessage.js';

export default defineEvent({
  name: Events.ClientReady,
  once: true,
  async execute(ctx, client) {
    ctx.logger.info(
      { tag: client.user.tag, commands: ctx.commands.size },
      'SDK Guardian is online',
    );

    // Live status for the SDK website (Platform page).
    startHeartbeat(client, {
      guildId: ctx.guild.guildId,
      startedAt: ctx.startedAt,
      version: ctx.version,
      logger: ctx.logger,
    });
    // Member/role snapshot for the website staff overview.
    startRosterSnapshot(client, { guildId: ctx.guild.guildId, logger: ctx.logger });
    startAnnounceJobs(ctx);
    startMemberRoleJobs(ctx);
    if (isFeatureEnabled('events')) startEventJobs(ctx);

    // SDK Guardian is for SDK's server only. Leave any other server.
    for (const guild of client.guilds.cache.values()) {
      if (guild.id !== ctx.guild.guildId) {
        ctx.logger.warn(
          { guildId: guild.id, guildName: guild.name },
          'Leaving unauthorised server',
        );
        await guild.leave();
      }
    }

    if (!client.guilds.cache.has(ctx.guild.guildId)) {
      ctx.logger.warn(
        { guildId: ctx.guild.guildId },
        'The bot is not in the configured SDK server. Check guildId and the invite.',
      );
    }

    // Send slash and Apps commands to Discord automatically (only when they changed).
    try {
      const result = await syncCommands({
        token: ctx.env.DISCORD_TOKEN,
        clientId: ctx.env.DISCORD_CLIENT_ID,
        guildId: ctx.guild.guildId,
        commands: ctx.commands,
        storedHash: await getBotSetting(COMMANDS_HASH_KEY),
        saveHash: (hash) => setBotSetting(COMMANDS_HASH_KEY, hash),
      });
      startupReport.registered([...ctx.commands.values()].map(commandLabel), result);
      ctx.logger.info({ result, commands: ctx.commands.size }, 'Discord commands synced');
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      startupReport.registerFailed(message);
      ctx.logger.error({ err: error }, 'Could not register commands with Discord');
    }

    // Permanent rules message and roles card: posted once, edited only when the text changes.
    if (isFeatureEnabled('welcome')) {
      try {
        await ensureRulesMessage(ctx);
      } catch (error) {
        ctx.logger.error({ err: error }, 'Could not post or update the rules message');
      }
      try {
        await ensureRolesMessage(ctx);
      } catch (error) {
        ctx.logger.error({ err: error }, 'Could not post or update the roles card');
      }
    }

    // Delete report cases (and their transcripts) older than the retention period.
    if (isFeatureEnabled('reports')) {
      try {
        await loadOpenTicketChannels();
        startReportJobs(ctx);
        const result = await ensureReportPanel(ctx);
        ctx.logger.info({ result }, 'Report panel checked');
      } catch (error) {
        ctx.logger.error({ err: error }, 'Could not set up the report panel');
      }
      const cleanUp = (): void => {
        deleteExpiredReports(ctx).catch((error: unknown) => {
          ctx.logger.error({ err: error }, 'Could not delete expired reports');
        });
      };
      cleanUp();
      setInterval(cleanUp, 6 * 60 * 60 * 1000).unref();
    }
  },
});
