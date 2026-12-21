import { describe, expect, it } from 'vitest';
import { choiceFrom } from '@/lib/cookie-choice';

describe('cookie choice', () => {
  it('nothing chosen, or an unknown value, means no statistics', () => {
    expect(choiceFrom('')).toBeNull();
    expect(choiceFrom('other=1; sdk_cookie_choice=yes')).toBeNull();
    expect(choiceFrom('x_sdk_cookie_choice=analytics')).toBeNull();
  });
  it('reads the saved choice', () => {
    expect(choiceFrom('a=1; sdk_cookie_choice=analytics; b=2')).toBe('analytics');
    expect(choiceFrom('sdk_cookie_choice=essential')).toBe('essential');
  });
});
