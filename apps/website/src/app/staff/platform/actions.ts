'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { audit } from '@/lib/audit';
import { requirePermission } from '@/lib/auth/session';
import { clearFinishedJobs } from '@/lib/discord-audit';

/** Remove finished/failed bot jobs older than 7 days. Needs audit.manage. Audited. */
export async function clearJobs(): Promise<void> {
  const actor = await requirePermission('audit.manage');
  const n = await clearFinishedJobs();
  await audit({ actorAccountId: actor.accountId, actorDiscordId: actor.discordId, action: 'audit.cleared', targetId: 'bot_jobs', reason: `Cleared ${n} finished bot jobs older than 7 days`, after: n });
  revalidatePath('/staff/platform');
  redirect(`/staff/platform?msg=jobs&n=${n}`);
}
