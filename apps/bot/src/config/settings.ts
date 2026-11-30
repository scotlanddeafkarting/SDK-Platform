/**
 * Club settings that the Board may want to change.
 *
 * Changing a value here only needs a bot restart — no code changes.
 * (A later phase can move these into the database so the dashboard can edit them.)
 */
export interface Settings {
  readonly moderation: {
    readonly volunteerMaxTimeoutMinutes: number;
    readonly maxTimeoutMinutes: number;
    readonly warningActiveDays: number;
    readonly caseRetentionDays: number;
    readonly purgeConfirmThreshold: number;
  };
  readonly welcome: {
    readonly postWelcomeMessage: boolean;
    readonly nameChangeCooldownMinutes: number;
  };
  readonly reports: {
    readonly ticketCategoryFromChannel: string;
    readonly transcriptRetentionDays: number;
  };
  readonly automod: {
    readonly spam: {
      readonly enabled: boolean;
      readonly repeatCount: number;
      readonly repeatWindowSeconds: number;
      readonly floodCount: number;
      readonly floodWindowSeconds: number;
      readonly maxMentions: number;
      readonly timeoutMinutes: number;
    };
    readonly links: {
      readonly enabled: boolean;
      readonly blockOtherServerInvites: boolean;
      readonly newAccountDays: number;
      readonly blockedDomains: readonly string[];
    };
    readonly raid: {
      readonly enabled: boolean;
      readonly joinCount: number;
      readonly windowSeconds: number;
      readonly alertCooldownMinutes: number;
    };
  };
}

export const settings: Settings = {
  moderation: {
    /** Longest timeout a Volunteer can give (minutes). Default: 7 days. */
    volunteerMaxTimeoutMinutes: 7 * 24 * 60,
    /** Longest timeout Trustees and Admins can give. Discord's limit is 28 days. */
    maxTimeoutMinutes: 28 * 24 * 60,
    /** Warnings stop counting as "active" after this many days (the record is kept). */
    warningActiveDays: 90,
    /** Case records are deleted automatically after this many days. To be confirmed by the Board. */
    caseRetentionDays: 365,
    /** Purges larger than this need a confirm button. */
    purgeConfirmThreshold: 20,
  },
  welcome: {
    /** Post a welcome message in #welcome when someone joins. */
    postWelcomeMessage: true,
    /** Minutes a person must wait between name changes (after a successful change). */
    nameChangeCooldownMinutes: 10,
  },
  reports: {
    /**
     * Report channels are created in the same category as this channel
     * (a channel name from guild.json). Default: the SDK Social Chat category.
     */
    ticketCategoryFromChannel: 'textChat',
    /** Report records and transcripts are deleted after this many days. */
    transcriptRetentionDays: 365,
  },
  automod: {
    // Volunteers, Officers, Trustees and Admins are never checked.
    spam: {
      enabled: true,
      /** The same message this many times … */
      repeatCount: 4,
      /** … within this many seconds → spam. */
      repeatWindowSeconds: 60,
      /** MORE than this many messages … */
      floodCount: 6,
      /** … within this many seconds → spam. */
      floodWindowSeconds: 5,
      /** MORE than this many people/roles mentioned in one message → spam. */
      maxMentions: 5,
      /** Automatic timeout length. */
      timeoutMinutes: 10,
    },
    links: {
      enabled: true,
      /** Delete invite links to other Discord servers. */
      blockOtherServerInvites: true,
      /** Links from accounts younger than this are flagged (not deleted) for a Volunteer to check. */
      newAccountDays: 7,
      /** Extra website addresses to always delete, e.g. 'scam-site.example'. */
      blockedDomains: [],
    },
    raid: {
      enabled: true,
      /** MORE than this many joins … */
      joinCount: 10,
      /** … within this many seconds → alert in #moderator-logs. */
      windowSeconds: 60,
      /** Do not repeat the alert more often than this. */
      alertCooldownMinutes: 10,
    },
  },
};
