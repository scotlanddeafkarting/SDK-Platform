import 'server-only';
import { isConfigured } from '../env';
import { getCurrentUser, type CurrentUser } from './session';

/** For public pages: never crashes the page if settings or the database are missing. */
export async function getCurrentUserSafe(): Promise<CurrentUser | null> {
  if (!isConfigured()) return null;
  try {
    return await getCurrentUser();
  } catch (err) {
    console.error('[auth] could not read session:', err);
    return null;
  }
}
