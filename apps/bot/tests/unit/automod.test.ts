import { describe, expect, it } from 'vitest';
import {
  checkLinks,
  extractInviteCodes,
  isSuspiciousHost,
} from '../../src/modules/automod/links.js';
import { RaidTracker } from '../../src/modules/automod/raidTracker.js';
import { normaliseText, SpamTracker } from '../../src/modules/automod/spamTracker.js';

const limits = { repeatCount: 4, repeatWindowSeconds: 60, floodCount: 6, floodWindowSeconds: 5 };
const msg = (id: number, text: string, at: number) => ({
  messageId: String(id),
  channelId: 'c',
  text: normaliseText(text),
  at,
});

describe('spam tracker', () => {
  it('catches the same message 4 times within a minute', () => {
    const tracker = new SpamTracker(limits);
    expect(tracker.add('u', msg(1, 'Buy now', 0))).toBeNull();
    expect(tracker.add('u', msg(2, 'buy  NOW ', 10_000))).toBeNull();
    expect(tracker.add('u', msg(3, 'buy now', 20_000))).toBeNull();
    const result = tracker.add('u', msg(4, 'buy now', 30_000));
    expect(result?.reason).toBe('repeat');
    expect(result?.messages).toHaveLength(4);
  });

  it('does not count repeats older than the window', () => {
    const tracker = new SpamTracker(limits);
    tracker.add('u', msg(1, 'hi', 0));
    tracker.add('u', msg(2, 'hi', 30_000));
    tracker.add('u', msg(3, 'hi', 61_000));
    expect(tracker.add('u', msg(4, 'hi', 62_000))).toBeNull();
  });

  it('allows 6 quick messages but catches the 7th', () => {
    const tracker = new SpamTracker(limits);
    for (let i = 0; i < 6; i++) expect(tracker.add('u', msg(i, `m${i}`, i * 500))).toBeNull();
    expect(tracker.add('u', msg(7, 'm7', 3_500))?.reason).toBe('flood');
  });

  it('keeps people separate and forgets after clear()', () => {
    const tracker = new SpamTracker(limits);
    for (let i = 0; i < 3; i++) tracker.add('a', msg(i, 'x', i));
    expect(tracker.add('b', msg(9, 'x', 4))).toBeNull();
    tracker.clear('a');
    expect(tracker.add('a', msg(10, 'x', 5))).toBeNull();
  });

  it('ignores empty text (e.g. image-only) for repeats', () => {
    const tracker = new SpamTracker(limits);
    for (let i = 0; i < 4; i++) expect(tracker.add('u', msg(i, '', i * 10_000))).toBeNull();
  });
});

describe('links', () => {
  const base = {
    blockedDomains: [] as string[],
    blockOtherServerInvites: true,
    accountAgeDays: 400,
    newAccountDays: 7,
    ownInviteCodes: new Set(['sdkclub']),
  };

  it('spots fake Discord/Steam sites but not the real ones', () => {
    expect(isSuspiciousHost('dlscord-nitro.gift', [])).toBe(true);
    expect(isSuspiciousHost('free-nitro.ru', [])).toBe(true);
    expect(isSuspiciousHost('steamcommunlty-trade.com', [])).toBe(true);
    expect(isSuspiciousHost('discord.com', [])).toBe(false);
    expect(isSuspiciousHost('cdn.discordapp.com', [])).toBe(false);
    expect(isSuspiciousHost('store.steampowered.com', [])).toBe(false);
    expect(isSuspiciousHost('larkhallkarting.co.uk', [])).toBe(false);
  });

  it('uses the blocked list', () => {
    expect(isSuspiciousHost('www.bad.example', ['bad.example'])).toBe(true);
  });

  it('finds invite codes', () => {
    expect(extractInviteCodes('join discord.gg/abc123 or https://discord.com/invite/xyz')).toEqual([
      'abc123',
      'xyz',
    ]);
  });

  it('removes scam links first', () => {
    expect(checkLinks('free https://dlscord.gift/x', base)).toEqual({
      kind: 'scam',
      host: 'dlscord.gift',
    });
  });

  it('removes other servers’ invites but allows SDK invites', () => {
    expect(checkLinks('https://discord.gg/other', base)).toEqual({
      kind: 'invites',
      codes: ['other'],
    });
    expect(checkLinks('https://discord.gg/sdkclub', base)).toEqual({ kind: 'ok' });
    expect(
      checkLinks('https://discord.gg/other', { ...base, blockOtherServerInvites: false }),
    ).toEqual({ kind: 'ok' });
  });

  it('flags links from new accounts only', () => {
    expect(checkLinks('see https://example.org/page', { ...base, accountAgeDays: 2 })).toEqual({
      kind: 'newAccountLink',
      hosts: ['example.org'],
    });
    expect(checkLinks('see https://example.org/page', base)).toEqual({ kind: 'ok' });
    expect(checkLinks('no links here', { ...base, accountAgeDays: 0 })).toEqual({ kind: 'ok' });
  });
});

describe('raid tracker', () => {
  const tracker = () =>
    new RaidTracker({ joinCount: 10, windowSeconds: 60, alertCooldownMinutes: 10 });

  it('alerts on the 11th join within a minute, once', () => {
    const t = tracker();
    for (let i = 0; i < 10; i++) expect(t.addJoin(i * 1000)).toBeNull();
    expect(t.addJoin(10_000)).toBe(11);
    expect(t.addJoin(11_000)).toBeNull(); // cooldown
  });

  it('does not alert for slow joins', () => {
    const t = tracker();
    for (let i = 0; i < 30; i++) expect(t.addJoin(i * 10_000)).toBeNull();
  });
});
