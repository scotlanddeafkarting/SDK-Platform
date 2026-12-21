import 'server-only';
import { cookies } from 'next/headers';
import type { EventValues } from '@/components/EventFields';

/**
 * Keeps what was typed in an event form when saving fails, so nobody has to fill it in again.
 * Short-lived cookie (10 minutes), text fields only (no files). Cleared after a successful save.
 */
const NAME = 'sdk_event_draft';
const FIELDS = [
  'name',
  'circuit',
  'startsAt',
  'capacity',
  'fee',
  'payMethod',
  'payInfo',
  'accessNotes',
  'details',
  'championshipId',
  'round',
  'hostClub',
  'country',
  'endsAt',
  'entryDeadline',
  'feeText',
  'docLinks',
  'showOnWebsite',
] as const;

export type EventDraft = Partial<EventValues> & { id?: string; showOnWebsite?: string };

export async function saveEventDraft(fd: FormData): Promise<void> {
  const draft: Record<string, string> = {};
  for (const k of [...FIELDS, 'id']) {
    const v = fd.get(k);
    if (typeof v === 'string' && v) draft[k] = v;
  }
  // Cookies hold about 4 KB: keep long details short rather than lose the whole draft.
  if (draft.details && draft.details.length > 1500) draft.details = draft.details.slice(0, 1500);
  (await cookies()).set(NAME, JSON.stringify(draft), { httpOnly: true, sameSite: 'lax', secure: true, maxAge: 600, path: '/' });
}

export async function clearEventDraft(): Promise<void> {
  (await cookies()).delete(NAME);
}

export async function readEventDraft(): Promise<EventDraft | null> {
  const raw = (await cookies()).get(NAME)?.value;
  if (!raw) return null;
  try {
    const d = JSON.parse(raw) as Record<string, string>;
    return { ...d, capacity: d.capacity ? Number(d.capacity) : '' } as EventDraft;
  } catch {
    return null;
  }
}
