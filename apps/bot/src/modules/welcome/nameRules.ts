/**
 * Rules for "Set your name" (First name + Surname).
 * Pure functions — no Discord or database — so they are easy to test.
 */

/** Discord's nickname limit. */
export const MAX_NICKNAME_LENGTH = 32;
/** Each box allows more than 32 characters, because long names are shortened automatically. */
export const MAX_PART_LENGTH = 50;

/** Words that could make someone look like staff or the bot. */
const RESERVED_WORDS = new Set([
  'admin',
  'admins',
  'administrator',
  'mod',
  'mods',
  'moderator',
  'staff',
  'trustee',
  'trustees',
  'volunteer',
  'chair',
  'chairperson',
  'secretary',
  'treasurer',
  'founder',
  'sdk',
  'guardian',
  'bot',
  'discord',
  'official',
]);

/** Letters (any language), spaces, hyphens and apostrophes. Must start with a letter. */
const VALID_PART = /^\p{L}[\p{L}\p{M}' -]*$/u;

export type NameResult =
  | {
      ok: true;
      nickname: string;
      /** True if the name was shortened to fit Discord's 32-character limit. */
      shortened: boolean;
    }
  | { ok: false; error: string };

function clean(part: string): string {
  return part
    .normalize('NFC')
    .replace(/[\u200B-\u200F\u2060\uFEFF]/g, '') // invisible characters some phone keyboards add
    .replace(/[‘’ʼ`´]/g, "'") // curly apostrophes (iPhone "smart punctuation") → straight
    .replace(/[‐‑‒–—]/g, '-') // phone dashes → hyphen
    .replace(/\s+/g, ' ')
    .trim();
}

/** Fix ALL CAPS or all lower case. Mixed case (e.g. McDonald) is left alone. */
function fixCapitals(part: string): string {
  const isAllLower = part === part.toLowerCase();
  const isAllUpper = part === part.toUpperCase();
  if (!isAllLower && !isAllUpper) return part;
  return part
    .toLowerCase()
    .replace(
      /(^|[ '-])(\p{L})/gu,
      (_match, sep: string, letter: string) => sep + letter.toUpperCase(),
    );
}

function checkPart(part: string, label: string): string | null {
  if (part.length === 0) return `Please enter your ${label}.`;
  if (part.length > MAX_PART_LENGTH)
    return `Your ${label} must be ${MAX_PART_LENGTH} characters or fewer.`;
  if (!VALID_PART.test(part)) {
    return `Your ${label} can only contain letters, spaces, hyphens (-) and apostrophes (').`;
  }
  if (/['-]{2,}|[ ]['-]|['-][ ]/.test(part) || /['-]$/.test(part)) {
    return `Please check the punctuation in your ${label}.`;
  }
  return null;
}

export function buildNickname(firstName: string, surname: string): NameResult {
  const first = fixCapitals(clean(firstName));
  const last = fixCapitals(clean(surname));

  const problem = checkPart(first, 'first name') ?? checkPart(last, 'surname');
  if (problem !== null) return { ok: false, error: problem };

  // Check the FULL name for staff words, before any shortening.
  const words = `${first} ${last}`.toLowerCase().split(/[ '-]+/);
  if (words.some((word) => RESERVED_WORDS.has(word))) {
    return {
      ok: false,
      error: 'Names cannot include staff or bot words such as "Admin", "Trustee" or "SDK".',
    };
  }

  const nickname = fitToLimit(first, last);
  if (nickname === null) {
    return {
      ok: false,
      error: `Your first name is too long to fit Discord's ${MAX_NICKNAME_LENGTH}-character limit. Please use a shorter first name.`,
    };
  }
  return { ok: true, nickname, shortened: nickname !== `${first} ${last}` };
}

/**
 * Make the name fit Discord's limit, in this order:
 *   1. Full name:                     "Mary Anne Featherstonehaugh"
 *   2. First first name only:         "Mary Featherstonehaugh"
 *   3. First name + surname initial:  "Mary F."
 * Returns null if even step 3 is too long.
 */
export function fitToLimit(first: string, last: string): string | null {
  const firstOnly = first.split(' ')[0] ?? first;
  // First visible letter, even if it has an accent made of two characters.
  const firstLetter = new Intl.Segmenter('en').segment(last)[Symbol.iterator]().next()
    .value?.segment;
  const initial = `${firstLetter ?? ''}.`;
  const candidates = [`${first} ${last}`, `${firstOnly} ${last}`, `${firstOnly} ${initial}`];
  return candidates.find((name) => name.length <= MAX_NICKNAME_LENGTH) ?? null;
}
