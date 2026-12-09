'use server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requirePermission } from '@/lib/auth/session';
import { cleanLayout } from '@/lib/dashboard-widgets';
import { connectDb } from '@/lib/db';
import { Account } from '@/lib/models';

const layoutInput = z.array(z.object({ id: z.string().max(32), size: z.enum(['small', 'wide']) })).max(30);

/** Save this person's own dashboard layout. Forbidden widgets are dropped on the server. */
export async function saveDashboard(json: string): Promise<void> {
  const user = await requirePermission('staff.access');
  const layout = cleanLayout(layoutInput.parse(JSON.parse(json)), user.permissions);
  await connectDb();
  await Account.updateOne({ sdkAccountId: user.accountId }, { $set: { dashboardWidgets: layout } });
  revalidatePath('/staff');
}

export async function resetDashboard(): Promise<void> {
  const user = await requirePermission('staff.access');
  await connectDb();
  await Account.updateOne({ sdkAccountId: user.accountId }, { $set: { dashboardWidgets: null } });
  revalidatePath('/staff');
}
