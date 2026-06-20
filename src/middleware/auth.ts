import { clerkMiddleware, getAuth, requireAuth } from "@clerk/express";

export { getAuth, requireAuth };
import type { Request, Response, NextFunction } from "express";
import {
  type Permission,
  type Role,
  isPermission,
} from "../lib/constants.js";
import {
  readPermissionsFromMetadata,
  readRoleFromMetadata,
} from "../services/clerk-metadata.js";

export const clerkAuth = clerkMiddleware();

export function getSessionRole(req: Request): Role {
  const auth = getAuth(req);
  const claims = auth.sessionClaims as Record<string, unknown> | undefined;
  const publicMetadata =
    (claims?.public_metadata as unknown) ??
    (claims?.metadata as Record<string, unknown> | undefined)?.public;
  return readRoleFromMetadata(publicMetadata);
}

export function getSessionPermissions(req: Request): Permission[] {
  const auth = getAuth(req);
  const claims = auth.sessionClaims as Record<string, unknown> | undefined;
  const publicMetadata =
    (claims?.public_metadata as unknown) ??
    (claims?.metadata as Record<string, unknown> | undefined)?.public;
  return readPermissionsFromMetadata(publicMetadata);
}

export function requirePermission(...allowed: Permission[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    const perms = getSessionPermissions(req);
    const has = allowed.some((p) => perms.includes(p));
    if (!has) {
      res.status(403).json({
        error: "Forbidden",
        message: `Requires one of: ${allowed.join(", ")}`,
      });
      return;
    }
    next();
  };
}

export function requireRole(...allowed: Role[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    const role = getSessionRole(req);
    if (!allowed.includes(role)) {
      res.status(403).json({
        error: "Forbidden",
        message: `Requires one of roles: ${allowed.join(", ")}`,
      });
      return;
    }
    next();
  };
}

/** Body/query validation helper */
export function parsePermissionList(value: unknown): Permission[] | null {
  if (!Array.isArray(value)) return null;
  const out: Permission[] = [];
  for (const v of value) {
    if (typeof v !== "string" || !isPermission(v)) return null;
    out.push(v);
  }
  return out;
}
