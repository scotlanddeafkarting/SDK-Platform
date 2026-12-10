'use server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireUser } from '@/lib/auth/session';
import { connectDb } from '@/lib/db';
import { hasMemberAccess } from '@/lib/member-access';
import { cleanMemberLayout } from '@/lib/member-widgets';
import { Account } from '@/lib/models';

const layoutInput = z.array(z.object({ id: z.string().max(32), size: z.enum(['small', 'wide']) })).max(30);

/** Save this member's own dashboard layout. Members-only widgets are dropped for non-members. */
export async function saveMemberDashboard(json: string): Promise<void> {
  const user = await requireUser();
  const layout = cleanMemberLayout(layoutInput.parse(JSON.parse(json)), hasMemberAccess(user));
  await connectDb();
  await Account.updateOne({ sdkAccountId: user.accountId }, { $set: { memberWidgets: layout } });
  revalidatePath('/portal');
}

export async function resetMemberDashboard(): Promise<void> {
  const user = await requireUser();
  await connectDb();
  await Account.updateOne({ sdkAccountId: user.accountId }, { $set: { memberWidgets: null } });
  revalidatePath('/portal');
}
