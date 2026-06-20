/** Clerk publicMetadata keys — map these in Clerk Dashboard → Sessions → Customize session token */
export const CLERK_METADATA_ROLE = "role";
export const CLERK_METADATA_PERMISSIONS = "permissions";

export const ROLES = ["SUPER_ADMIN", "ADMIN", "STUDENT", "USER"] as const;
export type Role = (typeof ROLES)[number];

export const PERMISSIONS = ["UPLOAD_FILE", "DOWNLOAD_FILE"] as const;
export type Permission = (typeof PERMISSIONS)[number];

export function isRole(value: string): value is Role {
  return (ROLES as readonly string[]).includes(value);
}

export function isPermission(value: string): value is Permission {
  return (PERMISSIONS as readonly string[]).includes(value);
}

export const DEFAULT_PERMISSIONS_BY_ROLE: Record<Role, Permission[]> = {
  SUPER_ADMIN: ["UPLOAD_FILE", "DOWNLOAD_FILE"],
  ADMIN: ["UPLOAD_FILE", "DOWNLOAD_FILE"],
  STUDENT: ["UPLOAD_FILE", "DOWNLOAD_FILE"],
  USER: ["UPLOAD_FILE", "DOWNLOAD_FILE"],
};
