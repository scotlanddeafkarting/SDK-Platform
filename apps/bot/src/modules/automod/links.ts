/**
 * Link checks. Pure functions (tested).
 *
 * We do not use a downloaded scam list. Instead we catch the common trick:
 * a website pretending to be Discord or Steam (e.g. "dlscord-nitro.gift").
 */

const URL_PATTERN = /\bhttps?:\/\/[^\s<>]+/gi;

const INVITE_PATTERN = /(?:discord\.gg|discord(?:app)?\.com\/invite)\/([A-Za-z0-9-]{2,32})/gi;

/** Real Discord and Steam addresses (and their sub-domains). */
const OFFICIAL_DOMAINS = [
  'discord.com',
  'discord.gg',
  'discordapp.com',
  'discordapp.net',
  'discord.media',
  'discord.gift',
  'discordstatus.com',
  'steamcommunity.com',
  'steampowered.com',
  'steamstatic.com',
];

/** Words scam sites put in their address to look real. */
const LOOKALIKE_WORDS = ['discord', 'dlscord', 'disc0rd', 'nitro', 'steam', 'stearn'];

export function extractLinks(text: string): URL[] {
  const links: URL[] = [];
  for (const match of text.matchAll(URL_PATTERN)) {
    try {
      links.push(new URL(match[0]));
    } catch {
      // Not a real address — ignore.
    }
  }
  return links;
}

/** Invite codes found in the text (discord.gg/abc, discord.com/invite/abc). */
export function extractInviteCodes(text: string): string[] {
  return [...text.matchAll(INVITE_PATTERN)].map((match) => match[1] ?? '').filter(Boolean);
}

function hostMatches(host: string, domain: string): boolean {
  return host === domain || host.endsWith(`.${domain}`);
}

export function isOfficialDomain(host: string): boolean {
  return OFFICIAL_DOMAINS.some((domain) => hostMatches(host, domain));
}

/** True for addresses that pretend to be Discord/Steam, or are on the blocked list. */
export function isSuspiciousHost(host: string, blockedDomains: readonly string[]): boolean {
  const lower = host.toLowerCase();
  if (blockedDomains.some((domain) => hostMatches(lower, domain.toLowerCase()))) return true;
  if (isOfficialDomain(lower)) return false;
  return LOOKALIKE_WORDS.some((word) => lower.includes(word));
}

export type LinkVerdict =
  | { kind: 'ok' }
  | { kind: 'scam'; host: string }
  | { kind: 'invites'; codes: string[] }
  | { kind: 'newAccountLink'; hosts: string[] };

/**
 * Decide what to do with a message's links.
 * `ownInviteCodes` = invite codes that lead to the SDK server (always allowed).
 */
export function checkLinks(
  text: string,
  options: {
    blockedDomains: readonly string[];
    blockOtherServerInvites: boolean;
    accountAgeDays: number;
    newAccountDays: number;
    ownInviteCodes: ReadonlySet<string>;
  },
): LinkVerdict {
  const links = extractLinks(text);
  const scam = links.find((url) => isSuspiciousHost(url.hostname, options.blockedDomains));
  if (scam !== undefined) return { kind: 'scam', host: scam.hostname };

  if (options.blockOtherServerInvites) {
    const codes = extractInviteCodes(text).filter((code) => !options.ownInviteCodes.has(code));
    if (codes.length > 0) return { kind: 'invites', codes };
  }

  if (links.length > 0 && options.accountAgeDays < options.newAccountDays) {
    return { kind: 'newAccountLink', hosts: [...new Set(links.map((url) => url.hostname))] };
  }
  return { kind: 'ok' };
}
