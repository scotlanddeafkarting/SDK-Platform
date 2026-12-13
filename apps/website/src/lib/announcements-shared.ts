/** Announcement constants and types, safe to use in browser components. */
export const ANN_AUDIENCES = ["everyone", "members", "staff"] as const;
export type AnnAudience = (typeof ANN_AUDIENCES)[number];
export const AUDIENCE_LABEL: Record<AnnAudience, string> = {
  everyone: "Everyone (public)",
  members: "Members only",
  staff: "Staff only",
};
export const ANN_CATEGORIES = [
  "Announcements",
  "Event Updates",
  "Results",
  "Media / Videos",
] as const;
export type AnnCategory = (typeof ANN_CATEGORIES)[number];

export const DISCORD_STYLES = ["embed", "plain"] as const;
export const DISCORD_PINGS = ["none", "members", "everyone"] as const;
export type DiscordStyle = (typeof DISCORD_STYLES)[number];
export type DiscordPing = (typeof DISCORD_PINGS)[number];
/** Discord post state, set by the website (pending) and SDK Guardian (posted / failed). */
export type DiscordState = "none" | "pending" | "posted" | "failed";
