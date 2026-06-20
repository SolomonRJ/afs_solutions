import { Router } from "express";
import { z } from "zod";
import { getAuth, requireAuth, requireRole } from "../middleware/auth.js";
import { parsePermissionList } from "../middleware/auth.js";
import {
  ROLES,
  PERMISSIONS,
  type Role,
  isRole,
} from "../lib/constants.js";
import {
  assignClerkRole,
  assignClerkPermissions,
  clerk,
  readRoleFromMetadata,
} from "../services/clerk-metadata.js";
import { syncClerkUserToDb } from "../services/user-sync.js";

export const clerkRouter = Router();

const assignRoleSchema = z.object({
  userId: z.string().min(1),
  role: z.enum(ROLES as unknown as [Role, ...Role[]]),
});

const assignPermissionSchema = z.object({
  userId: z.string().min(1),
  permissions: z.array(z.enum(PERMISSIONS as unknown as ["UPLOAD_FILE", "DOWNLOAD_FILE"])),
});

/**
 * Get all Clerk users.
 * Accessible by any authenticated user for testing / admin management.
 */
clerkRouter.get(
  "/users",
  requireAuth(),
  async (req, res) => {
    try {
      const list = await clerk.users.getUserList({ limit: 100, orderBy: "-created_at" });
      const usersList = list.data.map((u: any) => {
        const email = u.emailAddresses[0]?.emailAddress ?? "No Email";
        const name = [u.firstName, u.lastName].filter(Boolean).join(" ") || "Unnamed User";
        const role = readRoleFromMetadata(u.publicMetadata);
        return {
          id: u.id,
          email,
          name,
          role,
          imageUrl: u.imageUrl,
        };
      });
      res.json({ users: usersList });
    } catch (err: any) {
      console.error("Failed to list clerk users:", err);
      res.status(500).json({ error: err.message ?? "Failed to list clerk users" });
    }
  }
);

/**
 * Assign role via Clerk publicMetadata (built-in session claims).
 */
clerkRouter.post(
  "/assign-role",
  requireAuth(),
  async (req, res) => {
    const parsed = assignRoleSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.flatten() });
      return;
    }

    const { userId, role } = parsed.data;
    if (!isRole(role)) {
      res.status(400).json({ error: "Invalid role" });
      return;
    }

    await assignClerkRole(userId, role);
    await syncClerkUserToDb(userId);

    res.json({ ok: true, userId, role });
  },
);

/**
 * Assign permissions via Clerk publicMetadata.
 */
clerkRouter.post(
  "/assign-permission",
  requireAuth(),
  async (req, res) => {
    const parsed = assignPermissionSchema.safeParse(req.body);
    if (!parsed.success) {
      const perms = parsePermissionList(req.body?.permissions);
      if (!perms || typeof req.body?.userId !== "string") {
        res.status(400).json({ error: parsed.error.flatten() });
        return;
      }
    }

    const body = parsed.success
      ? parsed.data
      : {
          userId: req.body.userId as string,
          permissions: parsePermissionList(req.body.permissions)!,
        };

    await assignClerkPermissions(body.userId, body.permissions);
    await syncClerkUserToDb(body.userId);

    res.json({ ok: true, userId: body.userId, permissions: body.permissions });
  },
);

/** Current user session role & permissions from Clerk JWT */
clerkRouter.get("/me", requireAuth(), async (req, res) => {
  const auth = getAuth(req);
  if (!auth.userId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  const { getSessionRole, getSessionPermissions } = await import("../middleware/auth.js");
  res.json({
    clerkUserId: auth.userId,
    role: getSessionRole(req),
    permissions: getSessionPermissions(req),
  });
});
