import {
  ActionRowBuilder,
  type AttachmentBuilder,
  ButtonBuilder,
  ButtonStyle,
  type EmbedBuilder,
  type User,
} from 'discord.js';
import type { BotContext } from '../../core/types/BotContext.js';
import { getSendableChannel } from '../../core/utils/channels.js';
import { findChannel } from '../../config/guild.js';

/** Header (member name + picture) and footer (SDK logo) shared by every log entry. */
export function styleLogEmbed(
  ctx: BotContext,
  embed: EmbedBuilder,
  author: { user: User; displayName: string } | null,
): EmbedBuilder {
  if (author !== null) {
    embed.setAuthor({ name: author.displayName, iconURL: author.user.displayAvatarURL() });
  }
  const footer =
    author === null ? 'SDK Message Log' : `SDK Message Log · User ID ${author.user.id}`;
  return embed
    .setFooter({ text: footer, iconURL: ctx.client.user.displayAvatarURL() })
    .setTimestamp();
}

/**
 * Post to #bot-audit-logs, optionally with a "Jump to message" button and/or
 * attached files (e.g. a purge transcript). Never pings anyone.
 */
export async function postAuditLog(
  ctx: BotContext,
  embed: EmbedBuilder,
  options: { jumpUrl?: string; files?: AttachmentBuilder[] } = {},
): Promise<void> {
  const { jumpUrl, files = [] } = options;
  const channel = await getSendableChannel(
    ctx.client,
    findChannel(ctx.guild, 'botAuditLogs'),
    ctx.logger,
    'bot audit log',
  );
  const components =
    jumpUrl === undefined
      ? []
      : [
          new ActionRowBuilder<ButtonBuilder>().addComponents(
            new ButtonBuilder()
              .setStyle(ButtonStyle.Link)
              .setLabel('Jump to message')
              .setEmoji('↗️')
              .setURL(jumpUrl),
          ),
        ];
  await channel?.send({ embeds: [embed], components, files, allowedMentions: { parse: [] } });
}
