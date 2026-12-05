import 'server-only';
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
    })().catch((err: unknown) => {
      g.sdkRolesSeeded = undefined;
      throw err;
    });
  }
  return g.sdkRolesSeeded;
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
