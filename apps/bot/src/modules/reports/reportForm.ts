/**
 * Shared pieces for member reports: the form, IDs and buttons.
 */
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  LabelBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
} from 'discord.js';
import { customId } from '../../core/types/Component.js';
import type { ReportCaseStatus } from './models/ReportCase.js';

export const REPORT_IDS = {
  form: 'report.form',
  details: 'details',
  /** Buttons on the report in #moderator-logs: take / close. */
  status: 'report.status',
  /** Buttons inside the report channel: video / resolve / close. */
  ticket: 'report.ticket',
} as const;

/** What is being reported, carried in the form's custom ID. */
export type ReportTarget =
  { kind: 'message'; channelId: string; messageId: string } | { kind: 'user'; userId: string };

export function reportFormId(target: ReportTarget): string {
  return target.kind === 'message'
    ? customId(REPORT_IDS.form, 'm', target.channelId, target.messageId)
    : customId(REPORT_IDS.form, 'u', target.userId);
}

export function parseReportFormArgs(args: string[]): ReportTarget | null {
  const [kind, a = '', b = ''] = args;
  if (kind === 'm' && a !== '' && b !== '') return { kind: 'message', channelId: a, messageId: b };
  if (kind === 'u' && a !== '') return { kind: 'user', userId: a };
  return null;
}

export function buildReportModal(target: ReportTarget): ModalBuilder {
  return new ModalBuilder()
    .setCustomId(reportFormId(target))
    .setTitle(target.kind === 'message' ? 'Report message' : 'Report user')
    .addLabelComponents(
      new LabelBuilder()
        .setLabel('What is wrong?')
        .setDescription('Only Volunteers see this. The person will not be told who reported them.')
        .setTextInputComponent(
          new TextInputBuilder()
            .setCustomId(REPORT_IDS.details)
            .setStyle(TextInputStyle.Paragraph)
            .setMinLength(5)
            .setMaxLength(1000)
            .setPlaceholder('e.g. Rude messages to me in DMs since Saturday.')
            .setRequired(true),
        ),
    );
}

/** Report case name, e.g. "Report Case #1". */
export function caseName(caseNumber: number): string {
  return `Report Case #${caseNumber}`;
}

/** Text channel name, e.g. "report-case-1" (Discord text channel names are lower-case). */
export function ticketChannelName(caseNumber: number): string {
  return `report-case-${caseNumber}`;
}

/** The status line shown on the report in #moderator-logs. */
export function statusText(
  status: ReportCaseStatus,
  info: { handlerId?: string | null; ticketChannelId?: string | null } = {},
): string {
  const by = info.handlerId ? ` by <@${info.handlerId}>` : '';
  switch (status) {
    case 'open':
      return '🟡 Open';
    case 'taken':
      return `🔎 Being handled${by}${info.ticketChannelId ? ` in <#${info.ticketChannelId}>` : ''}`;
    case 'resolved':
      return `✅ Resolved${by}`;
    case 'closed':
      return `🔒 Closed without action${by}`;
  }
}

/** Buttons on the report in #moderator-logs. */
export function logButtons(
  status: ReportCaseStatus,
  caseNumber: number,
  messageUrl: string | null,
): ActionRowBuilder<ButtonBuilder>[] {
  const row = new ActionRowBuilder<ButtonBuilder>();
  if (status === 'open') {
    row.addComponents(
      new ButtonBuilder()
        .setCustomId(customId(REPORT_IDS.status, 'take', String(caseNumber)))
        .setLabel('Take case')
        .setEmoji('🔎')
        .setStyle(ButtonStyle.Primary),
      new ButtonBuilder()
        .setCustomId(customId(REPORT_IDS.status, 'close', String(caseNumber)))
        .setLabel('Close (no action)')
        .setStyle(ButtonStyle.Secondary),
    );
  }
  if (messageUrl !== null) {
    row.addComponents(
      new ButtonBuilder().setURL(messageUrl).setLabel('Go to message').setStyle(ButtonStyle.Link),
    );
  }
  return row.components.length > 0 ? [row] : [];
}

/** Buttons inside the report channel. */
export function ticketButtons(
  caseNumber: number,
  hasVideo: boolean,
): ActionRowBuilder<ButtonBuilder>[] {
  const id = String(caseNumber);
  return [
    new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder()
        .setCustomId(customId(REPORT_IDS.ticket, 'video', id))
        .setLabel(hasVideo ? 'Video chat open' : 'Video chat')
        .setEmoji('🎥')
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(hasVideo),
      new ButtonBuilder()
        .setCustomId(customId(REPORT_IDS.ticket, 'resolve', id))
        .setLabel('Resolved')
        .setEmoji('✅')
        .setStyle(ButtonStyle.Success),
      new ButtonBuilder()
        .setCustomId(customId(REPORT_IDS.ticket, 'close', id))
        .setLabel('Close without action')
        .setEmoji('🔒')
        .setStyle(ButtonStyle.Danger),
    ),
  ];
}
