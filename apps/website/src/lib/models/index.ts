import 'server-only';
import mongoose, { Schema, type Model, type Types } from 'mongoose';
import { MEMBERSHIP_STATUSES, PERMISSIONS, type MembershipStatus } from '../rbac';

/* Explicit interfaces (Mongoose's automatic type inference is too heavy for the compiler). */
export interface AccountDoc {
  _id: Types.ObjectId;
  sdkAccountId: string;
  sdkMemberId: string;
  discordId: string;
  discordUsername: string;
  discordDisplayName?: string | null;
  discordAvatar?: string | null;
  profilePhoto?: string | null;
  inGuild: boolean;
  guildCheckedAt?: Date | null;
  membershipStatus: MembershipStatus;
  membershipCategory?: string | null;
  /** Set when staff mark the member Active. Expiry = paid + 1 year. */
  membershipPaidAt?: Date | null;
  membershipExpiresAt?: Date | null;
  /** Renewal reminders already sent for the current expiry date (so each is sent once). */
  renewalReminders?: { expiresAt: Date; sent: number[] } | null;
  /** Staff dashboard layout (ordered). Null = default layout. */
  dashboardWidgets?: { id: string; size: 'small' | 'wide' }[] | null;
  /** Member portal dashboard layout (ordered). Null = default layout. */
  memberWidgets?: { id: string; size: 'small' | 'wide' }[] | null;
  roles: string[];
  accountStatus: 'active' | 'locked';
  lastSignInAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}
export interface SessionDoc { tokenHash: string; accountId: Types.ObjectId; expiresAt: Date; userAgent?: string }
export interface RoleDoc { key: string; name: string; category: string; description: string; permissions: string[] }
export interface AuditDoc {
  actorAccountId?: string | null; actorDiscordId?: string | null; action: string; targetId?: string | null;
  before?: unknown; after?: unknown; reason?: string | null; source: string; createdAt: Date;
}

/* ── Account: one per person. Discord ID is a STRING (snowflakes are too big for numbers). ── */
const accountSchema = new Schema<AccountDoc>(
  {
    sdkAccountId: { type: String, required: true, unique: true },
    /** Permanent internal SDK Member ID. Independent of Discord. */
    sdkMemberId: { type: String, required: true, unique: true },
    discordId: { type: String, required: true, unique: true, match: /^\d{15,25}$/ },
    discordUsername: { type: String, required: true, maxlength: 64 },
    discordDisplayName: { type: String, maxlength: 64 },
    discordAvatar: { type: String, default: null },
    profilePhoto: { type: String, default: null, maxlength: 1000000 },
    inGuild: { type: Boolean, default: false },
    guildCheckedAt: { type: Date, default: null },
    membershipStatus: { type: String, enum: MEMBERSHIP_STATUSES, default: 'guest' },
    membershipCategory: { type: String, default: null },
    membershipPaidAt: { type: Date, default: null },
    membershipExpiresAt: { type: Date, default: null },
    renewalReminders: { type: Schema.Types.Mixed, default: null },
    dashboardWidgets: { type: [{ _id: false, id: { type: String, maxlength: 32 }, size: { type: String, enum: ['small', 'wide'] } }], default: undefined },
    memberWidgets: { type: [{ _id: false, id: { type: String, maxlength: 32 }, size: { type: String, enum: ['small', 'wide'] } }], default: undefined },
    roles: { type: [String], default: ['guest'] },
    accountStatus: { type: String, enum: ['active', 'locked'], default: 'active' },
    lastSignInAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'accounts' },
);

/* ── Session: only a SHA-256 hash of the cookie token is stored. Expired sessions auto-delete. ── */
const sessionSchema = new Schema<SessionDoc>(
  {
    tokenHash: { type: String, required: true, unique: true },
    accountId: { type: Schema.Types.ObjectId, ref: 'Account', required: true, index: true },
    expiresAt: { type: Date, required: true, index: { expires: 0 } },
    userAgent: { type: String, maxlength: 200 },
  },
  { timestamps: true, collection: 'sessions' },
);

/* ── Role: configurable in the database. ── */
const roleSchema = new Schema<RoleDoc>(
  {
    key: { type: String, required: true, unique: true, match: /^[a-z0-9_]{2,40}$/ },
    name: { type: String, required: true, maxlength: 60 },
    category: { type: String, required: true },
    description: { type: String, default: '' },
    permissions: { type: [{ type: String, enum: PERMISSIONS }], default: [] },
  },
  { timestamps: true, collection: 'roles' },
);

/* ── Audit log: append-only record of sensitive actions. ── */
const auditSchema = new Schema<AuditDoc>(
  {
    actorAccountId: { type: String, default: null },
    actorDiscordId: { type: String, default: null },
    action: { type: String, required: true },
    targetId: { type: String, default: null },
    before: { type: Schema.Types.Mixed, default: null },
    after: { type: Schema.Types.Mixed, default: null },
    reason: { type: String, default: null },
    source: { type: String, default: 'website' },
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: 'audit_logs' },
);
auditSchema.index({ createdAt: -1 });
for (const op of ['updateOne', 'updateMany', 'deleteOne', 'deleteMany', 'findOneAndUpdate', 'findOneAndDelete'] as const) {
  auditSchema.pre(op, () => {
    throw new Error('Audit log entries cannot be changed or deleted.');
  });
}

/* ── Counter: gives each new account the next SDK Member number. ── */
const counterSchema = new Schema<{ _id: string; seq: number }>({ _id: String, seq: { type: Number, default: 0 } }, { collection: 'counters' });

function model<T>(name: string, schema: Schema<T>): Model<T> {
  return (mongoose.models[name] as Model<T> | undefined) ?? mongoose.model<T>(name, schema);
}

export const Account = model<AccountDoc>('Account', accountSchema);
export const Session = model<SessionDoc>('Session', sessionSchema);
export const Role = model<RoleDoc>('Role', roleSchema);
export const AuditLog = model<AuditDoc>('AuditLog', auditSchema);
export const Counter = model<{ _id: string; seq: number }>('Counter', counterSchema);
