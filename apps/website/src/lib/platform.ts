import 'server-only';
import { connectDb } from './db';
import { env } from './env';

export type SystemStatus = 'connected' | 'not_connected' | 'not_checked' | 'in_development' | 'planned';

export interface PlatformSystem {
  name: string;
  stage: string;
  status: SystemStatus;
  detail: string;
}

/** Checks each system for real. "Connected" is only shown after a successful check. */
export async function checkPlatform(): Promise<PlatformSystem[]> {
  let dbOk = false;
  try {
    const m = await connectDb();
    await m.connection.db?.admin().ping();
    dbOk = true;
  } catch {
    dbOk = false;
  }

  let api: PlatformSystem = { name: 'SDK API', stage: 'Existing System', status: 'not_checked', detail: 'SDK_API_URL is not set' };
  const apiUrl = env().SDK_API_URL;
  if (apiUrl) {
    try {
      const res = await fetch(`${apiUrl}/health`, { cache: 'no-store', signal: AbortSignal.timeout(3000) });
      api = res.ok
        ? { ...api, status: 'connected', detail: `Health check passed (${apiUrl})` }
        : { ...api, status: 'not_connected', detail: `Health check returned ${res.status}` };
    } catch {
      api = { ...api, status: 'not_connected', detail: `No answer from ${apiUrl} — is "npm run dev:api" running?` };
    }
  }

  return [
    {
      name: 'SDK Website & Member Portal',
      stage: 'In Development',
      status: dbOk ? 'connected' : 'not_connected',
      detail: dbOk ? 'Running · MongoDB connection verified' : 'Running · MongoDB not reachable',
    },
    api,
    { name: 'SDK Guardian', stage: 'Existing System', status: 'not_checked', detail: 'Live status link not built yet (needs SDK API endpoint)' },
    { name: 'SDK HUB', stage: 'Planned', status: 'planned', detail: 'Community & membership sync — future phase' },
    { name: 'SDK Karting Management', stage: 'Planned', status: 'planned', detail: 'Drivers, results & championships — future phase' },
  ];
}
