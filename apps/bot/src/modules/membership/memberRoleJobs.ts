/**
 * Website → Guardian jobs: Discord member roles follow SDK membership.
 * When the Treasurer confirms payment (membership becomes Active) the website writes a
 * `member.role` job to `bot_jobs`. Guardian gives the SDK Member role (Junior Member for juniors)
 * and removes the other one and Guest. When membership stops being active, both are removed and Guest is given back.
 *
 * The website's membership record is the source of truth; Discord roles only reflect it.
 * If the person is not in the server yet, the job waits and runs when they join.
 */
import type { GuildMember } from 'discord.js';
import mongoose from 'mongoose';
import { findChannel } from '../../config/guild.js';
import { getSendableChannel } from '../../core/utils/channels.js';
import type { BotContext } from '../../core/types/BotContext.js';

const POLL_MS = 5000;
const TYPE = 'member.role';

interface MemberRoleJob {
  _id: mongoose.Types.ObjectId;
  type: typeof TYPE;
  status: 'pending' | 'running' | 'waiting_member' | 'done' | 'failed' | 'cancelled';
  discordId: string;
  active: boolean;
  category: 'adult' | 'junior';
  reason: string;
  actorName: string;
  runAt: Date;
}

const jobs = () => mongoose.connection.db?.collection<MemberRoleJob>('bot_jobs');

/**
 * Gives or removes the membership roles. Returns a short summary for the log.
 * Active: SDK Member (or Junior), Guest removed. Not active: membership roles removed, Guest given back
 * so they keep the same server access as before they joined.
 */
async function applyRoles(
  ctx: BotContext,
  member: GuildMember,
  job: MemberRoleJob,
): Promise<string> {
  const { sdkMember: adult, sdkJuniorMember: junior, guest } = ctx.guild.roles;
  const want = job.active ? (job.category === 'junior' ? junior : adult) : guest;
  const remove = [adult, junior, guest].filter((r) => r && r !== want && member.roles.cache.has(r));
  const reason = `SDK membership: ${job.reason}`.slice(0, 400);
  if (remove.length) await member.roles.remove(remove, reason);
  if (want && !member.roles.cache.has(want)) await member.roles.add(want, reason);
  if (!job.active) return 'membership roles removed, Guest given back';
  return `given ${job.category === 'junior' ? 'SDK Junior Member' : 'SDK Member'}, Guest removed`;
}

async function logToStaff(
  ctx: BotContext,
  member: GuildMember,
  summary: string,
  job: MemberRoleJob,
) {
  const channel = await getSendableChannel(
    ctx.client,
    findChannel(ctx.guild, 'membershipLogs'),
    ctx.logger,
    'membership role log',
  );
  await channel?.send({
    content: `${job.active ? '✅' : '➖'} <@${member.id}> ${summary} · ${job.reason}${job.actorName ? ` · by ${job.actorName}` : ''}`,
    allowedMentions: { parse: [] }, // show the name, never ping
  });
}

async function runJob(ctx: BotContext, job: MemberRoleJob): Promise<'done' | 'waiting_member'> {
  const guild = ctx.client.guilds.cache.get(ctx.guild.guildId);
  if (!guild) throw new Error('SDK server not available');
  const member = await guild.members.fetch(job.discordId).catch(() => null);
  if (!member) return 'waiting_member';
  const summary = await applyRoles(ctx, member, job);
  await logToStaff(ctx, member, summary, job).catch(() => undefined);
  return 'done';
}

async function poll(ctx: BotContext): Promise<void> {
  const col = jobs();
  if (!col) return;
  for (let i = 0; i < 10; i++) {
    const job = await col.findOneAndUpdate(
      { status: 'pending', type: TYPE, runAt: { $lte: new Date() } },
      { $set: { status: 'running', startedAt: new Date() } },
      { sort: { runAt: 1 }, returnDocument: 'after' },
    );
    if (job === null) return;
    try {
      const status = await runJob(ctx, job);
      await col.updateOne(
        { _id: job._id },
        { $set: { status, doneAt: status === 'done' ? new Date() : null } },
      );
      ctx.logger.info({ discordId: job.discordId, status }, 'Member role job');
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await col.updateOne(
        { _id: job._id },
        { $set: { status: 'failed', error: message.slice(0, 300), doneAt: new Date() } },
      );
      ctx.logger.warn({ discordId: job.discordId, err: message }, 'Member role job failed');
    }
  }
}

/** Someone joined the server: run any role job that was waiting for them. */
export async function runWaitingRoleJobs(discordId: string): Promise<void> {
  await jobs()?.updateMany(
    { type: TYPE, status: 'waiting_member', discordId },
    { $set: { status: 'pending', runAt: new Date() } },
  );
}

export function startMemberRoleJobs(ctx: BotContext): void {
  let busy = false;
  const tick = (): void => {
    if (busy) return;
    busy = true;
    poll(ctx)
      .catch((error: unknown) => {
        ctx.logger.warn({ err: error }, 'Member role job poll failed');
      })
      .finally(() => {
        busy = false;
      });
  };
  void jobs()
    ?.updateMany({ status: 'running', type: TYPE }, { $set: { status: 'pending' } })
    .catch(() => undefined);
  setInterval(tick, POLL_MS).unref();
}
