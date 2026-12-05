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

  // SDK Guardian heartbeat (same pattern as Cortana): bot_status/sdk-guardian in the Guardian database.
  let guardian: PlatformSystem = { name: 'SDK Guardian', stage: 'Existing System', status: 'not_checked', detail: 'No heartbeat yet — update and restart SDK Guardian' };
  if (dbOk) {
    try {
      const m = await connectDb();
      const dbName = process.env.GUARDIAN_DB_NAME?.trim() || 'sdk-guardian';
      const doc = await m.connection.useDb(dbName, { useCache: true }).collection('bot_status').findOne({ _id: 'sdk-guardian' as never });
      if (doc) {
        const last = doc.lastHeartbeat instanceof Date ? doc.lastHeartbeat : null;
        const ageSec = last ? Math.round((Date.now() - last.getTime()) / 1000) : Infinity;
        const fmt = (d: Date) => d.toLocaleString('en-GB', { timeZone: 'Europe/London', dateStyle: 'short', timeStyle: 'short' });
        if (doc.online === true && ageSec <= 90) {
          guardian = { ...guardian, status: 'connected', detail: `Online · last seen ${ageSec}s ago · ping ${Number(doc.pingMs) || 0} ms${doc.version ? ` · v${String(doc.version)}` : ''}` };
        } else {
          const when = doc.stoppedAt instanceof Date ? doc.stoppedAt : last;
          guardian = { ...guardian, status: 'not_connected', detail: `Offline${doc.online === false ? ' (stopped)' : ' (no heartbeat)'}${when ? ` · last seen ${fmt(when)}` : ''}` };
        }
      }
    } catch {
      guardian = { ...guardian, detail: 'Could not read Guardian status (check database access)' };
    }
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
    guardian,
    { name: 'SDK HUB', stage: 'Planned', status: 'planned', detail: 'Community & membership sync — future phase' },
    { name: 'SDK Karting Management', stage: 'Planned', status: 'planned', detail: 'Drivers, results & championships — future phase' },
  ];
}
