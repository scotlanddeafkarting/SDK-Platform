/**
 * Login sessions.
 *
 * The browser only holds a long random token in a secure cookie. The database
 * stores a SHA-256 HASH of that token, so a database leak cannot be used to log in.
 * We never store the person's Discord access token.
 */
import { createHash, randomBytes } from 'node:crypto';
import { model, models, Schema, type Model } from 'mongoose';

export interface Session {
  id: string;
  userId: string;
  username: string;
  displayName: string;
  avatar: string | null;
  roleIds: string[];
  isServerOwner: boolean;
  rolesCheckedAt: Date;
  expiresAt: Date;
}

export type NewSession = Omit<Session, 'id'>;

export interface SessionStore {
  /** Save a new session. Returns the secret token for the cookie. */
  create(data: NewSession): Promise<{ token: string; session: Session }>;
  /** Find a session that has not expired. */
  findByToken(token: string, now?: Date): Promise<Session | null>;
  updateRoles(id: string, roleIds: string[], isServerOwner: boolean, at: Date): Promise<void>;
  delete(id: string): Promise<void>;
}

export function newToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

interface SessionDoc extends NewSession {
  tokenHash: string;
}

const discordId = { type: String, required: true, match: /^\d{17,20}$/ };

const schema = new Schema<SessionDoc>(
  {
    tokenHash: { type: String, required: true, unique: true },
    userId: discordId,
    username: { type: String, required: true, maxlength: 64 },
    displayName: { type: String, required: true, maxlength: 64 },
    avatar: { type: String, default: null },
    roleIds: { type: [String], default: [] },
    isServerOwner: { type: Boolean, default: false },
    rolesCheckedAt: { type: Date, required: true },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false }, versionKey: false },
);
schema.index({ userId: 1 });
// MongoDB deletes expired sessions automatically.
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const SessionModel: Model<SessionDoc> =
  (models.Session as Model<SessionDoc> | undefined) ?? model<SessionDoc>('Session', schema);

function toSession(doc: SessionDoc & { _id: unknown }): Session {
  return {
    id: String(doc._id),
    userId: doc.userId,
    username: doc.username,
    displayName: doc.displayName,
    avatar: doc.avatar,
    roleIds: [...doc.roleIds],
    isServerOwner: doc.isServerOwner,
    rolesCheckedAt: doc.rolesCheckedAt,
    expiresAt: doc.expiresAt,
  };
}

export function createMongoSessionStore(): SessionStore {
  return {
    async create(data) {
      const token = newToken();
      const doc = await SessionModel.create({ ...data, tokenHash: hashToken(token) });
      return { token, session: toSession(doc.toObject()) };
    },
    async findByToken(token, now = new Date()) {
      const doc = await SessionModel.findOne({
        tokenHash: hashToken(token),
        expiresAt: { $gt: now },
      }).lean();
      return doc === null ? null : toSession(doc);
    },
    async updateRoles(id, roleIds, isServerOwner, at) {
      await SessionModel.updateOne(
        { _id: id },
        { $set: { roleIds, isServerOwner, rolesCheckedAt: at } },
      );
    },
    async delete(id) {
      await SessionModel.deleteOne({ _id: id });
    },
  };
}
