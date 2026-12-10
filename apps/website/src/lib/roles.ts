import 'server-only';
import mongoose from 'mongoose';
import { audit } from './audit';
import { connectDb } from './db';
import { Role } from './models';
import { DEFAULT_ROLES, type Permission } from './rbac';

const g = globalThis as unknown as { sdkRolesSeeded?: Promise<void> };

/** Inserts default roles that do not exist yet. Never overwrites roles staff have edited. */
export function ensureDefaultRoles(): Promise<void> {
  if (!g.sdkRolesSeeded) {
    g.sdkRolesSeeded = (async () => {
      await connectDb();
      await Role.bulkWrite(
        DEFAULT_ROLES.map((r) => ({
          updateOne: { filter: { key: r.key }, update: { $setOnInsert: r }, upsert: true },
        })),
      );
      await applyRoleMigrations();
      await applySafeguardingMigration();
      await applyAuditManageMigration();
    })().catch((err: unknown) => {
      g.sdkRolesSeeded = undefined;
      throw err;
    });
  }
  return g.sdkRolesSeeded;
}

const SeedMarker =
  (mongoose.models.SeedMarker as mongoose.Model<{ _id: string; at: Date }> | undefined) ??
  mongoose.model<{ _id: string; at: Date }>('SeedMarker', new mongoose.Schema({ _id: String, at: Date }, { collection: 'seed_markers' }));

/**
 * One-off, audited changes to roles that already exist in the database
 * (default roles are only inserted once, so new permissions need a migration).
 */
async function applyRoleMigrations(): Promise<void> {
  const id = 'rbac-finance-v1';
  if (await SeedMarker.exists({ _id: id })) return;
  // Fixture & Event Officer: may see event payment status only.
  await Role.updateOne({ key: 'fixture_event_officer' }, { $addToSet: { permissions: 'finance.events.read' } });
  // Platform Administrator is a technical role: finance access must be given explicitly (e.g. Treasurer role).
  await Role.updateOne({ key: 'platform_admin' }, { $pull: { permissions: { $in: ['finance.read', 'finance.manage', 'finance.events.read'] } } });
  await SeedMarker.create({ _id: id, at: new Date() });
  await audit({ actorAccountId: 'system', action: 'role.migration', targetId: id, reason: 'Finance permissions: Fixture & Event Officer +finance.events.read; Platform Administrator finance access removed' });
}

/** Chairperson is the Deputy Safeguarding Lead (agreed 5 Dec 2026). */
async function applySafeguardingMigration(): Promise<void> {
  const id = 'rbac-safeguarding-v1';
  if (await SeedMarker.exists({ _id: id })) return;
  await Role.updateOne({ key: 'chairperson' }, { $addToSet: { permissions: { $each: ['safeguarding.read', 'safeguarding.manage'] } } });
  await SeedMarker.create({ _id: id, at: new Date() });
  await audit({ actorAccountId: 'system', action: 'role.migration', targetId: id, reason: 'Chairperson = Deputy Safeguarding Lead: +safeguarding.read, +safeguarding.manage' });
}

export async function permissionsForRoles(roleKeys: string[]): Promise<Set<Permission>> {
  await ensureDefaultRoles();
  const roles = await Role.find({ key: { $in: roleKeys } }, { permissions: 1 }).lean();
  return new Set(roles.flatMap((r) => r.permissions as Permission[]));
}

export async function listRoles() {
  await ensureDefaultRoles();
  return Role.find({}).sort({ category: 1, name: 1 }).lean();
}

/** Clearing old audit entries is a Platform Administrator task (approved 10 Dec 2026). */
async function applyAuditManageMigration(): Promise<void> {
  const id = 'rbac-audit-manage-v1';
  if (await SeedMarker.exists({ _id: id })) return;
  await Role.updateOne({ key: 'platform_admin' }, { $addToSet: { permissions: 'audit.manage' } });
  await SeedMarker.create({ _id: id, at: new Date() });
  await audit({ actorAccountId: 'system', action: 'role.migration', targetId: id, reason: 'Platform Administrator +audit.manage (clear old audit entries)' });
}
