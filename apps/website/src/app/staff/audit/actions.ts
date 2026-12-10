'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { audit } from '@/lib/audit';
import { requirePermission } from '@/lib/auth/session';
import { connectDb } from '@/lib/db';
import { runDiscordClear } from '@/lib/discord-audit';
import { AuditLog } from '@/lib/models';
import { DISCORD_AGES, WEBSITE_AGES, websiteClearFilter } from '@/lib/retention';

const input = z.object({ source: z.enum(['web', 'discord']), months: z.coerce.number().int(), confirm: z.string() });

/**
 * Clear OLD audit entries only (never single entries, never protected entries younger than 6 years).
 * Needs audit.manage. The clear itself is written to the audit log and can never be cleared early.
 */
export async function clearOldEntries(form: FormData): Promise<void> {
  const actor = await requirePermission('audit.manage');
  const d = input.parse(Object.fromEntries(form));
  const allowed: readonly number[] = d.source === 'web' ? WEBSITE_AGES : DISCORD_AGES;
  if (!allowed.includes(d.months)) throw new Error('Not an allowed age');
  if (d.confirm.trim() !== 'CLEAR') redirect(`/staff/audit?tab=${d.source}&msg=confirm`);
  await connectDb();
  let removed = 0;
  if (d.source === 'web') {
    // The model blocks deletes on purpose; retention uses the raw collection with the protected filter.
    const r = await AuditLog.collection.deleteMany(websiteClearFilter(d.months));
    removed = r.deletedCount;
  } else {
    removed = await runDiscordClear(d.months);
  }
  await audit({ actorAccountId: actor.accountId, actorDiscordId: actor.discordId, action: 'audit.cleared', targetId: d.source, reason: `Cleared ${removed} ${d.source === 'web' ? 'website' : 'Discord'} entries older than ${d.months} months`, after: removed });
  revalidatePath('/staff/audit');
  revalidatePath('/staff/platform');
  redirect(`/staff/audit?tab=${d.source}&msg=cleared&n=${removed}`);
}
