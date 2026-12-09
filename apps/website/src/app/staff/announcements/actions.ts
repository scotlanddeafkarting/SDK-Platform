'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { audit } from '@/lib/audit';
import { requirePermission } from '@/lib/auth/session';
import { connectDb } from '@/lib/db';
import { ANN_AUDIENCES, ANN_CATEGORIES, Announcement, type AnnouncementDoc } from '@/lib/announcements';

const PERM = 'announcements.manage' as const;
const bool = z.preprocess((v) => v === 'on' || v === 'true', z.boolean());
const WEBHOOK = /^https:\/\/(?:canary\.|ptb\.)?discord(?:app)?\.com\/api\/webhooks\/\d+\/[\w-]+$/;
const hook = () => { const u = process.env.ANNOUNCE_WEBHOOK_URL?.trim(); return u && WEBHOOK.test(u) ? u : null; };

function refresh() { revalidatePath('/staff/announcements'); revalidatePath('/news'); revalidatePath('/portal'); revalidatePath('/portal/notifications'); }

/** Post to the Discord announcements channel. Members/staff-only text is never posted publicly — only a pointer. */
async function postToDiscord(a: Pick<AnnouncementDoc, 'title' | 'body' | 'audience' | 'bslVideoUrl'>): Promise<string | null> {
  const url = hook();
  if (!url) return null;
  const site = (process.env.APP_URL ?? 'http://localhost:3000').replace(/\/$/, '');
  const description = a.audience === 'everyone'
    ? `${a.body.slice(0, 1500)}${a.body.length > 1500 ? '…' : ''}\n\n[Read on the SDK website](${site}/news)`
    : `A new ${a.audience === 'members' ? 'members-only' : 'staff'} announcement is in the Member Portal.\n[Open the Member Portal](${site}/portal)`;
  try {
    const res = await fetch(`${url}?wait=true`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(5000),
      body: JSON.stringify({ username: 'SDK', allowed_mentions: { parse: [] }, embeds: [{ title: a.title.slice(0, 250), description, color: 0x0065bd, ...(a.bslVideoUrl ? { fields: [{ name: 'BSL video', value: a.bslVideoUrl }] } : {}) }] }),
    });
    if (!res.ok) { console.error(`[announce] Discord post failed: HTTP ${res.status}`); return null; }
    return ((await res.json()) as { id?: string }).id ?? null;
  } catch (e) { console.error('[announce] Discord post failed:', e instanceof Error ? e.message : 'error'); return null; }
}
async function deleteFromDiscord(id?: string | null) {
  const url = hook();
  if (!url || !id || !/^\d{5,25}$/.test(id)) return;
  await fetch(`${url}/messages/${id}`, { method: 'DELETE', signal: AbortSignal.timeout(5000) }).catch(() => undefined);
}

const input = z.object({
  title: z.string().trim().min(3).max(150),
  body: z.string().trim().min(5).max(8000),
  category: z.enum(ANN_CATEGORIES),
  audience: z.enum(ANN_AUDIENCES),
  toWebsite: bool, toPortal: bool, toDiscord: bool, featured: bool,
  bslVideoUrl: z.string().trim().max(300).optional().transform((v) => v || null).refine((v) => v === null || /^https:\/\//.test(v), 'Video link must start with https://'),
  publishAt: z.string().optional().transform((v) => (v ? new Date(v) : null)).refine((v) => v === null || !Number.isNaN(v.getTime()), 'Invalid date'),
  intent: z.enum(['draft', 'publish', 'schedule']),
});

export async function saveAnnouncement(formData: FormData): Promise<void> {
  const actor = await requirePermission(PERM);
  const raw = Object.fromEntries(formData);
  const id = typeof raw.id === 'string' && isValidObjectId(raw.id) ? raw.id : null;
  const d = input.parse(raw);
  if (d.intent === 'schedule' && (!d.publishAt || d.publishAt.getTime() < Date.now())) throw new Error('Choose a future date and time to schedule.');
  if (d.audience !== 'everyone' && d.toWebsite) d.toWebsite = false; // the public News page is for public announcements only
  if (!d.toWebsite && !d.toPortal && !d.toDiscord) throw new Error('Choose at least one place to send it.');
  if (d.toDiscord && d.intent === 'schedule') throw new Error('Scheduled announcements cannot post to Discord yet — publish now, or untick Discord.');
  await connectDb();
  const { intent, ...fields } = d;
  const set = { ...fields, status: intent === 'draft' ? 'draft' : 'published', publishAt: intent === 'schedule' ? d.publishAt : null } as const;
  const doc = id ? await Announcement.findByIdAndUpdate(id, { $set: set }, { new: true }) : await Announcement.create({ ...set, author: actor.displayName || actor.username });
  if (!doc) return;
  if (intent === 'publish' && d.toDiscord && !doc.discordMessageId) {
    doc.discordMessageId = await postToDiscord(doc);
    await doc.save();
  }
  await audit({ actorAccountId: actor.accountId, actorDiscordId: actor.discordId, action: `announcement.${intent === 'draft' ? 'draft_saved' : intent === 'schedule' ? 'scheduled' : 'published'}`, targetId: String(doc._id), after: { title: d.title, audience: d.audience, discord: d.toDiscord } });
  refresh();
  redirect(`/staff/announcements?id=${String(doc._id)}${intent === 'publish' && d.toDiscord && !doc.discordMessageId ? '&discord=failed' : ''}`);
}

export async function unpublishAnnouncement(formData: FormData): Promise<void> {
  const actor = await requirePermission(PERM);
  const { id } = z.object({ id: z.string().refine(isValidObjectId) }).parse(Object.fromEntries(formData));
  await connectDb();
  const doc = await Announcement.findById(id);
  if (!doc) return;
  await deleteFromDiscord(doc.discordMessageId);
  doc.status = 'draft'; doc.publishAt = null; doc.discordMessageId = null;
  await doc.save();
  await audit({ actorAccountId: actor.accountId, actorDiscordId: actor.discordId, action: 'announcement.unpublished', targetId: id, reason: doc.title });
  refresh();
}

export async function deleteAnnouncement(formData: FormData): Promise<void> {
  const actor = await requirePermission(PERM);
  const { id } = z.object({ id: z.string().refine(isValidObjectId) }).parse(Object.fromEntries(formData));
  await connectDb();
  const doc = await Announcement.findByIdAndDelete(id).lean();
  if (doc) {
    await deleteFromDiscord(doc.discordMessageId);
    await audit({ actorAccountId: actor.accountId, actorDiscordId: actor.discordId, action: 'announcement.deleted', targetId: id, before: doc.title });
  }
  refresh();
  redirect('/staff/announcements');
}
