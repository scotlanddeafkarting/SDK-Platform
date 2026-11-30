import { describe, expect, it } from 'vitest';
import {
  describeDeleter,
  excludedChannelIds,
  fieldText,
  NOT_AVAILABLE,
  pickDeleter,
  quoteText,
  shouldLogChannel,
} from '../../src/modules/logging/messageLog.js';
import { makeGuildConfig } from '../helpers/fixtures.js';
import { findChannel } from '../../src/config/guild.js';

const NOW = 1_000_000;
const entry = (
  o: Partial<{
    executorId: string | null;
    targetId: string;
    channelId: string;
    createdTimestamp: number;
  }>,
) => ({
  executorId: 'mod',
  targetId: 'author',
  channelId: 'chan',
  createdTimestamp: NOW - 1_000,
  ...o,
});

describe('pickDeleter', () => {
  it('finds the moderator from a recent matching audit entry', () => {
    expect(pickDeleter([entry({})], 'author', 'chan', NOW)).toEqual({
      kind: 'moderator',
      id: 'mod',
    });
  });

  it('says the author deleted it when there is no matching entry', () => {
    expect(pickDeleter([], 'author', 'chan', NOW)).toEqual({ kind: 'author', id: 'author' });
    expect(pickDeleter([entry({ channelId: 'other' })], 'author', 'chan', NOW)).toEqual({
      kind: 'author',
      id: 'author',
    });
    expect(pickDeleter([entry({ targetId: 'someone' })], 'author', 'chan', NOW)).toEqual({
      kind: 'author',
      id: 'author',
    });
  });

  it('ignores old audit entries', () => {
    expect(pickDeleter([entry({ createdTimestamp: NOW - 60_000 })], 'author', 'chan', NOW)).toEqual(
      { kind: 'author', id: 'author' },
    );
  });

  it('is unknown when the author is unknown', () => {
    expect(pickDeleter([entry({})], null, 'chan', NOW)).toEqual({ kind: 'unknown' });
  });

  it('describes each case', () => {
    expect(describeDeleter({ kind: 'moderator', id: '1' })).toBe('<@1>');
    expect(describeDeleter({ kind: 'author', id: '2' })).toBe('<@2>');
    expect(describeDeleter({ kind: 'unknown' })).toBe('Unknown');
  });
});

describe('channel exclusions', () => {
  const config = makeGuildConfig();
  const excluded = excludedChannelIds(config);

  it('does not log private categories or log channels', () => {
    expect(shouldLogChannel(excluded, findChannel(config, 'officerText'), null)).toBe(false);
    expect(shouldLogChannel(excluded, findChannel(config, 'botAuditLogs'), null)).toBe(false);
    expect(
      shouldLogChannel(excluded, findChannel(config, 'discordCommunityUpdatesLog'), null),
    ).toBe(false);
  });

  it('does not log threads inside excluded channels', () => {
    expect(shouldLogChannel(excluded, 'thread-id', findChannel(config, 'constitutions'))).toBe(
      false,
    );
  });

  it('logs public channels', () => {
    expect(shouldLogChannel(excluded, findChannel(config, 'textChat'), null)).toBe(true);
  });
});

describe('fieldText', () => {
  it('handles missing, empty and long text', () => {
    expect(fieldText(null)).toBe(NOT_AVAILABLE);
    expect(fieldText('  ')).toBe('*(no text)*');
    expect(fieldText('x'.repeat(2000)).length).toBeLessThanOrEqual(1024);
    expect(fieldText('hello')).toBe('hello');
  });
});

describe('quoteText', () => {
  it('quotes every line', () => {
    expect(quoteText('one\ntwo')).toBe('> one\n> two');
  });

  it('crosses out old text', () => {
    expect(quoteText('see you at 7', true)).toBe('> ~~see you at 7~~');
  });

  it('handles missing and empty text', () => {
    expect(quoteText(null)).toBe(NOT_AVAILABLE);
    expect(quoteText('')).toBe('*(no text)*');
  });

  it('shortens very long text', () => {
    expect(quoteText('x'.repeat(5000)).length).toBeLessThan(1600);
  });
});

describe('purge transcript', () => {
  it('names who ran /purge, once, within 30 seconds', async () => {
    const { notePurge, takePurge } = await import('../../src/modules/logging/messageLog.js');
    notePurge('chan', 'mod', 1_000);
    expect(takePurge('chan', 5_000)).toBe('mod');
    expect(takePurge('chan', 5_000)).toBeNull();
    notePurge('chan', 'mod', 1_000);
    expect(takePurge('chan', 60_000)).toBeNull();
  });

  it('records every message, oldest first, with author, time and text', async () => {
    const { buildTranscript } = await import('../../src/modules/logging/messageLog.js');
    const text = buildTranscript(
      [
        {
          createdAt: new Date('2026-11-29T01:20:00Z'),
          authorId: '2',
          authorName: 'Sam',
          content: 'second',
          attachments: ['photo.jpg'],
        },
        {
          createdAt: new Date('2026-11-29T01:10:00Z'),
          authorId: '1',
          authorName: 'Jamie',
          content: 'first\nline two',
          attachments: [],
        },
        {
          createdAt: new Date('2026-11-29T01:25:00Z'),
          authorId: null,
          authorName: null,
          content: null,
          attachments: [],
        },
      ],
      { channelName: 'text-chat', deletedBy: 'Corran (9)', at: new Date('2026-11-29T01:26:00Z') },
    );
    expect(text).toContain('Channel: #text-chat');
    expect(text).toContain('Messages: 3');
    expect(text.indexOf('Jamie (1)')).toBeLessThan(text.indexOf('Sam (2)'));
    expect(text).toContain('  line two');
    expect(text).toContain('Attachments: photo.jpg');
    expect(text).toContain('[text not available]');
  });
});
