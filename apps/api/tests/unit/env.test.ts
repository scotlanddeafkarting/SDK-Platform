import { describe, expect, it } from 'vitest';
import { EnvValidationError, parseEnv } from '../../src/config/env.js';

const valid = {
  DISCORD_TOKEN: 'x'.repeat(72),
  DISCORD_CLIENT_ID: '1562880881377415309',
  DISCORD_CLIENT_SECRET: 's'.repeat(32),
  DISCORD_REDIRECT_URI: 'http://localhost:4000/auth/discord/callback',
  MONGODB_URI: 'mongodb+srv://u:p@cluster.example.net/sdk-guardian',
  SESSION_SECRET: 'k'.repeat(40),
};

describe('API settings', () => {
  it('applies safe defaults', () => {
    const env = parseEnv(valid);
    expect(env.PORT).toBe(4000);
    expect(env.HOST).toBe('127.0.0.1');
    expect(env.allowedOrigins).toEqual(['http://localhost:3000']);
    expect(env.GUILD_CONFIG_PATH).toBe('../bot/config/guild.json');
  });

  it('reads a list of allowed websites', () => {
    const env = parseEnv({
      ...valid,
      ALLOWED_ORIGINS: 'http://localhost:3000, https://hub.example.org/',
    });
    expect(env.allowedOrigins).toEqual(['http://localhost:3000', 'https://hub.example.org']);
  });

  it('rejects a short session secret without showing it', () => {
    try {
      parseEnv({ ...valid, SESSION_SECRET: 'tooshort-secret' });
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(EnvValidationError);
      expect(String(error)).toMatch(/SESSION_SECRET/);
      expect(String(error)).not.toContain('tooshort-secret');
    }
  });

  it('says clearly when a setting is missing', () => {
    const rest: Partial<typeof valid> = { ...valid };
    delete rest.DISCORD_CLIENT_SECRET;
    expect(() => parseEnv(rest)).toThrow(/DISCORD_CLIENT_SECRET is missing/);
  });
});
