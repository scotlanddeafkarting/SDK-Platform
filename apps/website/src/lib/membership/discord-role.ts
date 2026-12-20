import 'server-only';
import { guardianDb } from '../announcement-media';

/**
 * Asks SDK Guardian to update someone's Discord membership role (job type "member.role").
 * Active → SDK Member (or SDK Junior Member). Not active → both removed.
 * Guardian runs it within a few seconds, or when the person joins the server.
 * A newer job for the same person replaces any older one still waiting.
 */
export async function queueMemberRole(input: { discordId: string; active: boolean; category: string | null | undefined; reason: string; actorName: string }) {
  if (!/^\d{15,25}$/.test(input.discordId)) return;
  const col = (await guardianDb()).collection('bot_jobs');
  await col.updateMany(
    { type: 'member.role', discordId: input.discordId, status: { $in: ['pending', 'waiting_member'] } },
    { $set: { status: 'cancelled', doneAt: new Date() } },
  );
  await col.insertOne({
    type: 'member.role',
    status: 'pending',
    discordId: input.discordId,
    active: input.active,
    category: input.category === 'junior' ? 'junior' : 'adult',
    reason: input.reason.slice(0, 200),
    actorName: input.actorName.slice(0, 80),
    runAt: new Date(),
    createdAt: new Date(),
  });
}
