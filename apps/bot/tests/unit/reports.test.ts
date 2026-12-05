import { describe, expect, it } from 'vitest';
import {
  parseReportFormArgs,
  reportFormId,
  caseName,
  logButtons,
  statusText,
  ticketButtons,
  ticketChannelName,
} from '../../src/modules/reports/reportForm.js';
import { parseCustomId } from '../../src/core/types/Component.js';

describe('report form IDs', () => {
  it('round-trips a message report', () => {
    const target = {
      kind: 'message',
      channelId: '1'.repeat(19),
      messageId: '2'.repeat(19),
    } as const;
    const { prefix, args } = parseCustomId(reportFormId(target));
    expect(prefix).toBe('report.form');
    expect(parseReportFormArgs(args)).toEqual(target);
  });

  it('round-trips a user report', () => {
    const target = { kind: 'user', userId: '3'.repeat(19) } as const;
    expect(parseReportFormArgs(parseCustomId(reportFormId(target)).args)).toEqual(target);
  });

  it('round-trips a general report (Report an issue panel)', () => {
    const target = { kind: 'general' } as const;
    expect(parseReportFormArgs(parseCustomId(reportFormId(target)).args)).toEqual(target);
  });

  it('rejects damaged IDs', () => {
    expect(parseReportFormArgs(['x'])).toBeNull();
    expect(parseReportFormArgs(['m', '1'])).toBeNull();
    expect(parseReportFormArgs(['u'])).toBeNull();
  });
});

describe('report buttons', () => {
  const ids = (rows: ReturnType<typeof logButtons>) =>
    rows
      .flatMap((row) => row.components)
      .map((b) => (b.toJSON() as { custom_id?: string }).custom_id);

  it('shows Claim + Close when open, nothing when closed', () => {
    expect(ids(logButtons('open', 7, null))).toEqual([
      'report.status:take:7',
      'report.status:close:7',
    ]);
    expect(ids(logButtons('resolved', 7, null))).toEqual([]);
  });

  it('keeps the Go to message link', () => {
    expect(logButtons('taken', 7, 'https://discord.com/channels/1/2/3')).toHaveLength(1);
  });

  it('ticket buttons: video, resolved, close', () => {
    expect(ids(ticketButtons(7, false))).toEqual([
      'report.ticket:video:7',
      'report.ticket:resolve:7',
      'report.ticket:close:7',
    ]);
  });

  it('unclaimed ticket shows Claim first', () => {
    expect(ids(ticketButtons(7, false, false))).toEqual([
      'report.ticket:claim:7',
      'report.ticket:video:7',
      'report.ticket:resolve:7',
      'report.ticket:close:7',
    ]);
  });

  it('names cases and channels', () => {
    expect(caseName(1)).toBe('Report Case #1');
    expect(ticketChannelName(1)).toBe('report-case-1');
    expect(statusText('taken', { handlerId: '5', ticketChannelId: '6' })).toBe(
      '🔎 Being handled by <@5> in <#6>',
    );
  });
});
