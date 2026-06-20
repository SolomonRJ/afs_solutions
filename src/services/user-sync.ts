import { eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { users } from "../db/schema.js";
import {
  readPermissionsFromMetadata,
  readRoleFromMetadata,
  clerk,
} from "./clerk-metadata.js";

export async function syncClerkUserToDb(clerkUserId: string) {
  try {
    const clerkUser = await clerk.users.getUser(clerkUserId);
    const email = clerkUser.emailAddresses[0]?.emailAddress ?? null;
    const role = readRoleFromMetadata(clerkUser.publicMetadata);
    const permissions = readPermissionsFromMetadata(clerkUser.publicMetadata);

    const [row] = await db
      .insert(users)
      .values({
        clerkUserId,
        email,
        firstName: clerkUser.firstName,
        lastName: clerkUser.lastName,
        imageUrl: clerkUser.imageUrl,
        role,
        permissions,
        syncedAt: new Date(),
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: users.clerkUserId,
        set: {
          email,
          firstName: clerkUser.firstName,
          lastName: clerkUser.lastName,
          imageUrl: clerkUser.imageUrl,
          role,
          permissions,
          syncedAt: new Date(),
          updatedAt: new Date(),
        },
      })
      .returning();

    return row;
  } catch (err) {
    console.warn("DB user sync failed (database might be offline):", err);
    return null;
  }
}

export async function syncAllRecentClerkUsers(limit = 100) {
  const list = await clerk.users.getUserList({ limit, orderBy: "-created_at" });
  const results = [];
  for (const u of list.data) {
    results.push(await syncClerkUserToDb(u.id));
  }
  return results;
}

export async function getDbUserByClerkId(clerkUserId: string) {
  const [row] = await db
    .select()
    .from(users)
    .where(eq(users.clerkUserId, clerkUserId))
    .limit(1);
  return row ?? null;
}
