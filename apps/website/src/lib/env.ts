import 'server-only';
import { z } from 'zod';

const schema = z.object({
  APP_URL: z.string().url().default('http://localhost:3000'),
  DISCORD_CLIENT_ID: z.string().min(1),
  DISCORD_CLIENT_SECRET: z.string().min(1),
  DISCORD_REDIRECT_URI: z.string().url(),
  DISCORD_GUILD_ID: z.string().regex(/^\d{15,25}$/).optional().or(z.literal('')),
  REQUIRE_GUILD_MEMBERSHIP: z.enum(['true', 'false']).default('true'),
  MONGODB_URI: z.string().min(1),
  MONGODB_DB_NAME: z.string().min(1).default('sdk-website-dev'),
  SESSION_SECRET: z.string().min(32, 'SESSION_SECRET must be at least 32 characters'),
  PLATFORM_ADMIN_DISCORD_IDS: z.string().default(''),
  SDK_API_URL: z.string().url().optional().or(z.literal('')),
  NODE_ENV: z.string().default('development'),
});

export type Env = z.infer<typeof schema>;
let cached: Env | null = null;

/** Reads and checks settings. Throws a clear message if something is missing. */
export function env(): Env {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`);
    throw new Error(`SDK Website settings problem in .env.local:\n${problems.join('\n')}`);
  }
  cached = parsed.data;
  return cached;
}

export function isConfigured(): boolean {
  return schema.safeParse(process.env).success;
}

export function adminDiscordIds(): Set<string> {
  return new Set(
    env()
      .PLATFORM_ADMIN_DISCORD_IDS.split(',')
      .map((s) => s.trim())
      .filter((s) => /^\d{15,25}$/.test(s)),
  );
}
