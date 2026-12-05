/**
 * Shared pieces for member reports: the form, IDs and buttons.
 */
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  LabelBuilder,
  type MessageCreateOptions,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
} from 'discord.js';
import { BOT_NAME, COLOURS, SLOGAN } from '../../config/constants.js';
import { customId } from '../../core/types/Component.js';
import type { ReportCaseStatus } from './models/ReportCase.js';

export const REPORT_IDS = {
  form: 'report.form',
  details: 'details',
  /** Buttons on the report in #moderator-logs: take / close. */
  status: 'report.status',
  /** Buttons inside the report channel: claim / video / resolve / close. */
  ticket: 'report.ticket',
  /** The "Report an issue" button on the #report-an-issue panel. */
  panel: 'report.panel',
  subject: 'subject',
} as const;

/** What is being reported, carried in the form's custom ID. */
export type ReportTarget =
  | { kind: 'message'; channelId: string; messageId: string }
  | { kind: 'user'; userId: string }
  | { kind: 'general' };

export function reportFormId(target: ReportTarget): string {
  if (target.kind === 'message')
    return customId(REPORT_IDS.form, 'm', target.channelId, target.messageId);
  if (target.kind === 'user') return customId(REPORT_IDS.form, 'u', target.userId);
  return customId(REPORT_IDS.form, 'g');
}

export function parseReportFormArgs(args: string[]): ReportTarget | null {
  const [kind, a = '', b = ''] = args;
  if (kind === 'm' && a !== '' && b !== '') return { kind: 'message', channelId: a, messageId: b };
  if (kind === 'u' && a !== '') return { kind: 'user', userId: a };
  if (kind === 'g') return { kind: 'general' };
  return null;
}

export function buildReportModal(target: ReportTarget): ModalBuilder {
  const title =
    target.kind === 'message'
      ? 'Report message'
      : target.kind === 'user'
        ? 'Report user'
        : 'Report an issue';
  const modal = new ModalBuilder().setCustomId(reportFormId(target)).setTitle(title);
  if (target.kind === 'general') {
    modal.addLabelComponents(
      new LabelBuilder()
        .setLabel('What is it about? (optional)')
        .setDescription('A person, an event, a channel, or anything else.')
        .setTextInputComponent(
          new TextInputBuilder()
            .setCustomId(REPORT_IDS.subject)
            .setStyle(TextInputStyle.Short)
            .setMaxLength(200)
            .setPlaceholder('e.g. Larkhall race day, or a member’s name')
            .setRequired(false),
        ),
    );
  }
  return modal.addLabelComponents(
    new LabelBuilder()
      .setLabel('What is wrong?')
      .setDescription('Only SDK staff see this. The person will not be told who reported them.')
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
      return `🟡 Waiting to be claimed${info.ticketChannelId ? ` in <#${info.ticketChannelId}>` : ''}`;
    case 'taken':
      return `🔎 Being handled${by}${info.ticketChannelId ? ` in <#${info.ticketChannelId}>` : ''}`;
    case 'resolved':
      return `✅ Resolved${by}`;
    case 'closed':
      return `🔒 Closed without action${by}`;
  }
}

/** Buttons on the report in #moderator-logs. */
/** Website page for a case, e.g. https://sdk.example/staff/reports/3 (https only — Discord link buttons). */
export function reportWebUrl(websiteUrl: string | undefined, caseNumber: number): string | null {
  if (websiteUrl === undefined || !websiteUrl.startsWith('https://')) return null;
  return `${websiteUrl.replace(/\/$/, '')}/staff/reports/${caseNumber}`;
}

export function logButtons(
  status: ReportCaseStatus,
  caseNumber: number,
  messageUrl: string | null,
  webUrl: string | null = null,
): ActionRowBuilder<ButtonBuilder>[] {
  const row = new ActionRowBuilder<ButtonBuilder>();
  if (status === 'open') {
    row.addComponents(
      new ButtonBuilder()
        .setCustomId(customId(REPORT_IDS.status, 'take', String(caseNumber)))
        .setLabel('Claim')
        .setEmoji('✋')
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
  if (webUrl !== null) {
    row.addComponents(
      new ButtonBuilder()
        .setURL(webUrl)
        .setLabel(
          status === 'resolved' || status === 'closed' ? 'View transcript' : 'Open in staff portal',
        )
        .setEmoji('📄')
        .setStyle(ButtonStyle.Link),
    );
  }
  return row.components.length > 0 ? [row] : [];
}

/** Buttons inside the report channel. */
export function ticketButtons(
  caseNumber: number,
  hasVideo: boolean,
  claimed = true,
): ActionRowBuilder<ButtonBuilder>[] {
  const id = String(caseNumber);
  const row = new ActionRowBuilder<ButtonBuilder>();
  if (!claimed) {
    row.addComponents(
      new ButtonBuilder()
        .setCustomId(customId(REPORT_IDS.ticket, 'claim', id))
        .setLabel('Claim')
        .setEmoji('✋')
        .setStyle(ButtonStyle.Primary),
    );
  }
  row.addComponents(
    new ButtonBuilder()
      .setCustomId(customId(REPORT_IDS.ticket, 'video', id))
      .setLabel(hasVideo ? 'BSL video chat open' : 'BSL video chat')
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
  );
  return [row];
}

/** The permanent panel in #report-an-issue. */
export function buildReportPanel(): MessageCreateOptions {
  const embed = new EmbedBuilder()
    .setColor(COLOURS.brand)
    .setTitle('📣 Report an Issue')
    .setDescription(
      'Something wrong, or worried about someone? Tell the SDK team **privately**.\n\n' +
        '1. Press **Report an issue** and fill in the short form.\n' +
        '2. A **private channel** opens for you and SDK staff only.\n' +
        '3. Write in English, or press **BSL video chat** to sign face to face.\n\n' +
        'The person you report will **not** see the channel or be told who reported them.\n' +
        'You can also right-click a message or member → **Apps → Report**.\n\n' +
        '**In danger right now?** Call **999**, or text **999** if you have registered for emergencySMS.',
    )
    .setFooter({ text: `${BOT_NAME} • ${SLOGAN}` });
  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(customId(REPORT_IDS.panel, 'open'))
      .setLabel('Report an issue')
      .setEmoji('📣')
      .setStyle(ButtonStyle.Danger),
  );
  return { embeds: [embed], components: [row] };
}
