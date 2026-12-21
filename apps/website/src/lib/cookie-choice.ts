/** The visitor's cookie choice. "essential" = no statistics. Nothing chosen yet = no statistics. */
export const COOKIE_CHOICE = 'sdk_cookie_choice';
export type CookieChoice = 'analytics' | 'essential';
/** Ask again after 6 months. */
export const COOKIE_CHOICE_SECONDS = 182 * 86400;
/** The "Cookie settings" buttons send this event; the banner listens for it. */
export const COOKIE_SETTINGS_EVENT = 'sdk:cookie-settings';

export function parseChoice(value: string | null | undefined): CookieChoice | null {
  return value === 'analytics' || value === 'essential' ? value : null;
}

/** Reads the choice from a document.cookie text. */
export function choiceFrom(cookieText: string): CookieChoice | null {
  const part = cookieText.split('; ').find((c) => c.startsWith(`${COOKIE_CHOICE}=`));
  return parseChoice(part?.slice(COOKIE_CHOICE.length + 1));
}
