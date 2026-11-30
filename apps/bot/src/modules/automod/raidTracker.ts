/**
 * Counts recent joins to spot a raid (many accounts joining at once).
 * Pure logic, in memory only (tested).
 */
export class RaidTracker {
  private joins: number[] = [];
  private lastAlertAt = -Infinity;

  constructor(
    private readonly limits: {
      joinCount: number;
      windowSeconds: number;
      alertCooldownMinutes: number;
    },
  ) {}

  /** Record a join. Returns the number of recent joins if an alert should be sent. */
  addJoin(now: number): number | null {
    this.joins = this.joins.filter((at) => now - at < this.limits.windowSeconds * 1000);
    this.joins.push(now);
    if (this.joins.length <= this.limits.joinCount) return null;
    if (now - this.lastAlertAt < this.limits.alertCooldownMinutes * 60_000) return null;
    this.lastAlertAt = now;
    return this.joins.length;
  }
}
