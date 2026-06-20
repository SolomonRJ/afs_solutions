import { createClerkClient } from "@clerk/backend";
import {
  CLERK_METADATA_PERMISSIONS,
  CLERK_METADATA_ROLE,
  DEFAULT_PERMISSIONS_BY_ROLE,
  type Permission,
  type Role,
  isPermission,
  isRole,
} from "../lib/constants.js";

const clerk = createClerkClient({
  secretKey: process.env.CLERK_SECRET_KEY!,
});

export type ClerkPublicMetadata = {
  [CLERK_METADATA_ROLE]?: Role;
  [CLERK_METADATA_PERMISSIONS]?: Permission[];
};

/** Assign role via Clerk user publicMetadata (session claims — configure JWT template in Clerk Dashboard). */
export async function assignClerkRole(userId: string, role: Role): Promise<void> {
  if (!isRole(role)) throw new Error(`Invalid role: ${role}`);

  const user = await clerk.users.getUser(userId);
  const existing = (user.publicMetadata ?? {}) as ClerkPublicMetadata;
  const permissions =
    existing[CLERK_METADATA_PERMISSIONS] ?? DEFAULT_PERMISSIONS_BY_ROLE[role];

  await clerk.users.updateUserMetadata(userId, {
    publicMetadata: {
      ...existing,
      [CLERK_METADATA_ROLE]: role,
      [CLERK_METADATA_PERMISSIONS]: permissions,
    },
  });
}

/** Assign permissions via Clerk user publicMetadata. */
export async function assignClerkPermissions(
  userId: string,
  permissions: Permission[],
): Promise<void> {
  for (const p of permissions) {
    if (!isPermission(p)) throw new Error(`Invalid permission: ${p}`);
  }

  const user = await clerk.users.getUser(userId);
  const existing = (user.publicMetadata ?? {}) as ClerkPublicMetadata;

  await clerk.users.updateUserMetadata(userId, {
    publicMetadata: {
      ...existing,
      [CLERK_METADATA_PERMISSIONS]: permissions,
    },
  });
}

export function readRoleFromMetadata(publicMetadata: unknown): Role {
  const meta = (publicMetadata ?? {}) as ClerkPublicMetadata;
  const role = meta[CLERK_METADATA_ROLE];
  return role && isRole(role) ? role : "USER";
}

export function readPermissionsFromMetadata(publicMetadata: unknown): Permission[] {
  const meta = (publicMetadata ?? {}) as ClerkPublicMetadata;
  const perms = meta[CLERK_METADATA_PERMISSIONS];
  if (!Array.isArray(perms)) return DEFAULT_PERMISSIONS_BY_ROLE.USER;
  return perms.filter((p): p is Permission => isPermission(p));
}

export { clerk };
