/**
 * Audit log: who changed or viewed what, and when.
 *
 * Entries are never edited. They are deleted automatically on `deleteAt`
 * (retention set by the Board; the default is set where entries are created).
 */
import { model, models, Schema, type Model } from 'mongoose';

export const AUDIT_SOURCES = ['api', 'bot', 'hub', 'km'] as const;
export type AuditSource = (typeof AUDIT_SOURCES)[number];

export interface AuditEntryDoc {
  at: Date;
  /** Discord ID of the person, or "system". */
  actorId: string;
  source: AuditSource;
  /** Short machine-readable action, e.g. "auth.login", "member.viewPrivate". */
  action: string;
  targetType: string | null;
  targetId: string | null;
  /** Human-readable detail or reason. Never secrets or personal details. */
  details: string | null;
  deleteAt: Date;
}

const schema = new Schema<AuditEntryDoc>(
  {
    at: { type: Date, required: true, default: () => new Date() },
    actorId: { type: String, required: true, match: /^(\d{17,20}|system)$/ },
    source: { type: String, required: true, enum: AUDIT_SOURCES },
    action: { type: String, required: true, match: /^[a-z][a-zA-Z0-9.]{1,63}$/ },
    targetType: { type: String, default: null, maxlength: 40 },
    targetId: { type: String, default: null, maxlength: 64 },
    details: { type: String, default: null, maxlength: 500 },
    deleteAt: { type: Date, required: true },
  },
  { versionKey: false },
);

schema.index({ at: -1 });
schema.index({ actorId: 1, at: -1 });
schema.index({ deleteAt: 1 }, { expireAfterSeconds: 0 });

/** Reuse the model if it is already registered (bot and API in one process during tests). */
export const AuditEntry: Model<AuditEntryDoc> =
  (models.AuditEntry as Model<AuditEntryDoc> | undefined) ??
  model<AuditEntryDoc>('AuditEntry', schema);

const DAY_MS = 24 * 60 * 60 * 1000;

export interface NewAuditEntry {
  actorId: string;
  source: AuditSource;
  action: string;
  targetType?: string | null;
  targetId?: string | null;
  details?: string | null;
}

/** Record an audit entry. `retentionDays` comes from the app's settings. */
export async function writeAudit(
  entry: NewAuditEntry,
  retentionDays: number,
  now = new Date(),
): Promise<void> {
  await AuditEntry.create({
    at: now,
    actorId: entry.actorId,
    source: entry.source,
    action: entry.action,
    targetType: entry.targetType ?? null,
    targetId: entry.targetId ?? null,
    details: entry.details ?? null,
    deleteAt: new Date(now.getTime() + retentionDays * DAY_MS),
  });
}
