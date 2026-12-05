import 'server-only';
import { redirect } from 'next/navigation';
import { requireUser, type CurrentUser } from '../auth/session';
import { isDeveloperPreview } from '../member-access';
import { resolveFinanceAccess, type FinanceAccess, type FinanceLevel } from './access-rules';

export type { FinanceAccess, FinanceLevel };

/**
 * Finance access for a signed-in person. All finance pages, actions and API routes call this
 * on the server — hiding a menu item is never the only protection.
 *
 * Localhost developer preview (NODE_ENV=development + APP_URL on localhost + your ID in
 * PLATFORM_ADMIN_DISCORD_IDS) gets full access for testing. It can never apply in production.
 */
export function financeAccess(user: CurrentUser): FinanceAccess {
  return resolveFinanceAccess(user.permissions, isDeveloperPreview(user));
}

export async function requireFinance(level: FinanceLevel): Promise<{ user: CurrentUser; access: FinanceAccess }> {
  const user = await requireUser();
  const access = financeAccess(user);
  if (!access[level]) redirect('/portal?denied=1');
  return { user, access };
}
