/**
 * Remembers each person's recent messages (in memory only) to spot spam.
 * Pure logic with no Discord calls, so it is easy to test.
 */

export interface TrackedMessage {
  messageId: string;
  channelId: string;
  /** Normalised text, used to spot repeats. */
  text: string;
  at: number;
}

export type SpamReason = 'repeat' | 'flood';

export interface SpamLimits {
  repeatCount: number;
  repeatWindowSeconds: number;
  floodCount: number;
  floodWindowSeconds: number;
}

/** Lower-case, trim and squash spaces so "Hello  " and "hello" count as the same. */
export function normaliseText(text: string): string {
  return text.toLowerCase().replace(/\s+/g, ' ').trim();
}

export class SpamTracker {
  private readonly history = new Map<string, TrackedMessage[]>();

  constructor(private readonly limits: SpamLimits) {}

  /**
   * Add a message. Returns the reason and the messages involved if it is spam.
   */
  add(
    userId: string,
    message: TrackedMessage,
  ): { reason: SpamReason; messages: TrackedMessage[] } | null {
    const keepMs = Math.max(this.limits.repeatWindowSeconds, this.limits.floodWindowSeconds) * 1000;
    const recent = (this.history.get(userId) ?? []).filter((m) => message.at - m.at < keepMs);
    recent.push(message);
    this.history.set(userId, recent);

    const floodWindow = recent.filter(
      (m) => message.at - m.at < this.limits.floodWindowSeconds * 1000,
    );
    if (floodWindow.length > this.limits.floodCount) {
      return { reason: 'flood', messages: floodWindow };
    }

    if (message.text !== '') {
      const repeats = recent.filter(
        (m) =>
          m.text === message.text && message.at - m.at < this.limits.repeatWindowSeconds * 1000,
      );
      if (repeats.length >= this.limits.repeatCount) {
        return { reason: 'repeat', messages: repeats };
      }
    }
    return null;
  }

  /** Forget a person (after action is taken, so one burst = one timeout). */
  clear(userId: string): void {
    this.history.delete(userId);
  }

  /** Remove people with no recent messages (call now and then to save memory). */
  prune(now: number): void {
    const keepMs = Math.max(this.limits.repeatWindowSeconds, this.limits.floodWindowSeconds) * 1000;
    for (const [userId, list] of this.history) {
      if (list.every((m) => now - m.at >= keepMs)) this.history.delete(userId);
    }
  }
}
