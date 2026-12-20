import 'server-only';
import mongoose, { Schema, type Model } from 'mongoose';
import { sendNotification, setVapidDetails } from 'web-push';
import { connectDb } from './db';
import { Account } from './models';
import type { Permission } from './rbac';
import { permissionsForRoles } from './roles';

/**
 * Phone / browser push notifications (Web Push, free, no outside provider).
 * One PushDevice per phone or browser, linked to the SDK account. Each device chooses its own types.
 *
 * PRIVACY: push text shows on the lock screen. Keep titles and bodies general:
 * never names, medical details, payment amounts or safeguarding notes. Details stay in the portal.
 */
export const PUSH_TYPES = ['membership', 'events', 'announcements', 'staff'] as const;
export type PushType = (typeof PUSH_TYPES)[number];
export const PUSH_TYPE_LABEL: Record<PushType, string> = {
  membership: 'My membership (application and payment updates)',
  events: 'My events (booking approved, event changed or cancelled)',
  announcements: 'SDK announcements',
  staff: 'Staff tasks (new applications, payments to check)',
};

interface PushDeviceDoc {
  accountId: string;
  endpoint: string;
  keys: { p256dh: string; auth: string };
  types: PushType[];
  device: string;
  lastSentAt?: Date | null;
}

const schema = new Schema<PushDeviceDoc>(
  {
    accountId: { type: String, required: true, index: true },
    endpoint: { type: String, required: true, unique: true, maxlength: 1000 },
    keys: { p256dh: { type: String, required: true, maxlength: 200 }, auth: { type: String, required: true, maxlength: 100 } },
    types: { type: [String], enum: PUSH_TYPES, default: ['membership', 'events', 'announcements'] },
    device: { type: String, default: '', maxlength: 80 },
    lastSentAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'push_devices' },
);
export const PushDevice: Model<PushDeviceDoc> =
  (mongoose.models.PushDevice as Model<PushDeviceDoc> | undefined) ?? mongoose.model<PushDeviceDoc>('PushDevice', schema);

/** Public key for the browser. Empty = push not set up (VAPID keys missing). */
export function vapidPublicKey(): string {
  return process.env.VAPID_PUBLIC_KEY?.trim() ?? '';
}

let ready: boolean | null = null;
function configured(): boolean {
  if (ready !== null) return ready;
  const pub = vapidPublicKey();
  const priv = process.env.VAPID_PRIVATE_KEY?.trim();
  const subject = process.env.VAPID_SUBJECT?.trim() || 'mailto:admin@example.invalid';
  ready = !!(pub && priv);
  if (ready) setVapidDetails(subject, pub, priv!);
  return ready;
}

export interface PushMessage {
  title: string;
  body: string;
  url: string; // where tapping the notification opens (same site only)
  tag?: string; // same tag replaces an older notification instead of stacking
}

/** Sends to every device of these accounts that has this type switched on (null = every device, for tests). Never throws. */
export async function pushTo(accountIds: string[], type: PushType | null, msg: PushMessage): Promise<number> {
  if (!configured() || accountIds.length === 0) return 0;
  try {
    await connectDb();
    const devices = await PushDevice.find({ accountId: { $in: [...new Set(accountIds)] }, ...(type ? { types: type } : {}) }).lean();
    const payload = JSON.stringify({
      title: msg.title.slice(0, 80),
      body: msg.body.slice(0, 200),
      url: msg.url.startsWith('/') ? msg.url : '/portal',
      tag: msg.tag,
    });
    let sent = 0;
    await Promise.all(
      devices.map(async (d) => {
        try {
          await sendNotification({ endpoint: d.endpoint, keys: d.keys }, payload, { TTL: 60 * 60 * 24, urgency: 'normal' });
          sent++;
          await PushDevice.updateOne({ _id: d._id }, { $set: { lastSentAt: new Date() } });
        } catch (e) {
          const status = (e as { statusCode?: number }).statusCode;
          if (status === 404 || status === 410)
            await PushDevice.deleteOne({ _id: d._id }); // phone unsubscribed or app removed
          else console.warn('[push] send failed', status ?? (e instanceof Error ? e.message : e));
        }
      }),
    );
    return sent;
  } catch (e) {
    console.warn('[push] failed', e instanceof Error ? e.message : e);
    return 0;
  }
}

/** Only accounts with a phone set up can receive push, so start from those (keeps this cheap). */
async function pushAccounts() {
  await connectDb();
  const ids = (await PushDevice.distinct('accountId')) as string[];
  if (ids.length === 0) return [];
  const accounts = await Account.find({ sdkAccountId: { $in: ids }, accountStatus: 'active' }, { sdkAccountId: 1, roles: 1, membershipStatus: 1 }).lean();
  const cache = new Map<string, Set<Permission>>();
  return Promise.all(
    accounts.map(async (a) => {
      const key = [...a.roles].sort().join(',');
      if (!cache.has(key)) cache.set(key, await permissionsForRoles(a.roles));
      return { id: a.sdkAccountId, perms: cache.get(key)!, member: a.membershipStatus === 'active' };
    }),
  );
}

/** Account ids that have any of these permissions (for staff alerts). */
export async function accountsWithPermission(perms: Permission[]): Promise<string[]> {
  return (await pushAccounts()).filter((a) => perms.some((p) => a.perms.has(p))).map((a) => a.id);
}

/** Account ids that may read an announcement of this audience (same rule as the portal). */
export async function accountsForAudience(audience: 'everyone' | 'members' | 'staff'): Promise<string[]> {
  return (await pushAccounts()).filter((a) => audience === 'everyone' || a.perms.has('staff.access') || (audience === 'members' && a.member)).map((a) => a.id);
}
