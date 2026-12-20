import 'server-only';
import { sweepVideos } from '../announcement-media';
import { Announcement } from '../announcements';
import { unpaidEventAlerts } from '../event-booking';
import { audit } from '../audit';
import { connectDb } from '../db';
import { Account } from '../models';
import { pushTo } from '../push';
import { queueMemberRole } from './discord-role';

/**
 * Daily membership check (Vercel cron, once a day).
 *  - Reminders 30 and 7 days before expiry (once each per expiry date).
 *  - On or after the expiry date the Treasurer entered: status Expired, Discord member role removed
 *    (Guest given back by SDK Guardian), and the member is told.
 *  - Clean-up of stored BSL videos that no announcement needs any more.
 */
const DAY = 86400000;
const REMINDER_DAYS = [30, 7];

export async function runDailyMembership(now = new Date()) {
  await connectDb();
  let expired = 0;
  let reminded = 0;

  // 1. Expire.
  const due = await Account.find(
    { membershipStatus: 'active', membershipExpiresAt: { $ne: null, $lte: now } },
    { sdkAccountId: 1, discordId: 1, sdkMemberId: 1, membershipCategory: 1, membershipExpiresAt: 1 },
  ).lean();
  for (const a of due) {
    const r = await Account.updateOne({ _id: a._id, membershipStatus: 'active' }, { $set: { membershipStatus: 'expired' } });
    if (!r.modifiedCount) continue;
    expired++;
    await queueMemberRole({
      discordId: a.discordId,
      active: false,
      category: a.membershipCategory,
      reason: 'membership expired',
      actorName: 'SDK Platform',
    }).catch(() => undefined);
    await audit({
      actorAccountId: null,
      action: 'membership.expired',
      targetId: a.sdkMemberId,
      after: { expiresAt: a.membershipExpiresAt?.toISOString().slice(0, 10) },
    });
    await pushTo([a.sdkAccountId], 'membership', {
      title: 'SDK membership',
      body: 'Your SDK membership has expired. Open the Member Portal to renew.',
      url: '/portal/membership',
      tag: 'sdk-renewal',
    });
  }

  // 2. Remind (30 and 7 days before).
  const soon = await Account.find(
    { membershipStatus: 'active', membershipExpiresAt: { $gt: now, $lte: new Date(now.getTime() + Math.max(...REMINDER_DAYS) * DAY) } },
    { sdkAccountId: 1, membershipExpiresAt: 1, renewalReminders: 1 },
  ).lean();
  for (const a of soon) {
    const expires = new Date(a.membershipExpiresAt!);
    const daysLeft = Math.ceil((expires.getTime() - now.getTime()) / DAY);
    const sameExpiry = a.renewalReminders && new Date(a.renewalReminders.expiresAt).getTime() === expires.getTime();
    const sent = sameExpiry ? a.renewalReminders!.sent : [];
    const step = REMINDER_DAYS.filter((d) => daysLeft <= d && !sent.includes(d)).sort((x, y) => x - y)[0];
    if (step === undefined) continue;
    // Mark every step already passed as sent, so a late first run sends one reminder, not two.
    const nowSent = [...new Set([...sent, ...REMINDER_DAYS.filter((d) => d >= step)])];
    await Account.updateOne({ _id: a._id }, { $set: { renewalReminders: { expiresAt: expires, sent: nowSent } } });
    reminded++;
    await pushTo([a.sdkAccountId], 'membership', {
      title: 'SDK membership',
      body: `Your membership expires in ${daysLeft} day${daysLeft === 1 ? '' : 's'}. Renew in the Member Portal.`,
      url: '/portal/membership',
      tag: 'sdk-renewal',
    });
  }
  // 3. Stored BSL videos no announcement needs any more (keeps the free database small).
  const videos = await sweepVideos(async (fileId) => !!(await Announcement.exists({ bslVideoFileId: fileId, bslVideoState: { $ne: 'posted' } }))).catch(
    (e: unknown) => {
      console.error('[cron] video sweep failed:', e instanceof Error ? e.message : e);
      return { deleted: 0, freedMb: 0 };
    },
  );

  // 4. Events in 2 days with unpaid places: tell the Fixture & Event Officer and the Treasurer.
  const events = await unpaidEventAlerts(now).catch((e: unknown) => {
    console.error('[cron] unpaid event alerts failed:', e instanceof Error ? e.message : e);
    return { alerted: 0 };
  });

  return { expired, reminded, videos, events };
}
