'use server';
import { revalidatePath } from 'next/cache';
import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { audit } from '@/lib/audit';
import { requirePermission } from '@/lib/auth/session';
import { connectDb } from '@/lib/db';
import { PolicyAcceptance, SdkDocument, canSee, latest } from '@/lib/documents';

/** A member accepts the latest version of a document. */
export async function acceptDocument(formData: FormData): Promise<void> {
  const user = await requirePermission('portal.access');
  const { id } = z.object({ id: z.string().refine(isValidObjectId) }).parse(Object.fromEntries(formData));
  await connectDb();
  const doc = await SdkDocument.findById(id).lean();
  const v = doc ? latest(doc) : undefined;
  if (!doc || !v || !doc.requiresAcceptance || doc.status !== 'approved' || !canSee(doc, user)) return;
  await PolicyAcceptance.updateOne({ documentId: id, version: v.v, accountId: user.accountId }, { $setOnInsert: { at: new Date() } }, { upsert: true });
  await audit({ actorAccountId: user.accountId, actorDiscordId: user.discordId, action: 'document.accepted', targetId: id, after: { version: v.v } });
  revalidatePath('/portal/documents');
}
