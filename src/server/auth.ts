import "server-only";
import { auth, clerkClient } from "@clerk/nextjs/server";
import type { Organization, User } from "@clerk/nextjs/server";
import { and, eq, notInArray } from "drizzle-orm";
import { cache } from "react";
import { can, resolveRole, type Action, type Role } from "@/lib/permissions";
import { actingUserId } from "./acting-user";
import { db } from "./db";
import { boards, invitations, memberships, users, workspaces, type UserRow } from "./db/schema";
import { AppError, forbidden, notFound } from "./errors";

/** Matches one person's membership of one workspace. */
export const membershipOf = (workspaceId: string, userId: string) =>
  and(eq(memberships.workspaceId, workspaceId), eq(memberships.userId, userId));

/** Picks a readable display name from a Clerk user. */
function displayName(user: Pick<User, "fullName" | "username" | "primaryEmailAddress">): string {
  return (
    user.fullName?.trim() ||
    user.username ||
    user.primaryEmailAddress?.emailAddress.split("@")[0] ||
    "Unknown"
  );
}

/** Copies a Clerk user into our users table so we can join on names and avatars. */
async function upsertUserFromClerk(user: User): Promise<UserRow> {
  const values = {
    id: user.id,
    email: user.primaryEmailAddress?.emailAddress ?? user.emailAddresses[0]?.emailAddress ?? "",
    name: displayName(user),
    // Clerk makes up a picture for people without a photo. We show initials instead.
    imageUrl: user.hasImage ? user.imageUrl : null,
  };
  const [row] = await db
    .insert(users)
    .values(values)
    .onConflictDoUpdate({ target: users.id, set: values })
    .returning();
  return row;
}

/** Copies a Clerk organization into our workspaces table. */
export async function upsertWorkspaceFromClerk(org: Pick<Organization, "id" | "slug" | "name" | "imageUrl" | "hasImage">) {
  const values = { id: org.id, slug: org.slug || org.id, name: org.name, imageUrl: org.hasImage ? org.imageUrl : null };
  await db.insert(workspaces).values(values).onConflictDoUpdate({ target: workspaces.id, set: values });
}

// We only ask Clerk when someone has no access yet, and not on every such request.
// Keep the wait short: until it passes, someone who just joined sees "page not found".
const lastSync = new Map<string, number>();
const SYNC_INTERVAL_MS = 5_000;

/**
 * Pulls the user's workspace memberships from Clerk into our database.
 * Clerk stays the source of truth for who is in which organization.
 */
export async function syncMembershipsFromClerk(userId: string, { force = false } = {}) {
  const now = Date.now();
  if (!force && now - (lastSync.get(userId) ?? 0) < SYNC_INTERVAL_MS) return;
  lastSync.set(userId, now);

  const client = await clerkClient();
  const { data } = await client.users.getOrganizationMembershipList({ userId, limit: 100 });
  const [user] = await db.select().from(users).where(eq(users.id, userId));
  if (!user) return;

  for (const membership of data) {
    await upsertWorkspaceFromClerk(membership.organization);
    await syncOneMembership(membership.organization.id, user, membership.role);
  }

  // Drop memberships Clerk no longer knows about (removed from a workspace).
  const orgIds = data.map((m) => m.organization.id);
  await db
    .delete(memberships)
    .where(
      orgIds.length > 0
        ? and(eq(memberships.userId, userId), notInArray(memberships.workspaceId, orgIds))
        : eq(memberships.userId, userId),
    );
}

/** Creates or updates a single membership row, picking up any pending invite's role. */
export async function syncOneMembership(workspaceId: string, user: Pick<UserRow, "id" | "email">, clerkRole: string) {
  const [existing] = await db
    .select({ role: memberships.role })
    .from(memberships)
    .where(membershipOf(workspaceId, user.id));
  const [invite] = await db
    .select({ id: invitations.id, role: invitations.role })
    .from(invitations)
    .where(and(eq(invitations.workspaceId, workspaceId), eq(invitations.email, user.email.toLowerCase())));

  const role = resolveRole(clerkRole, existing?.role, invite?.role);
  await db
    .insert(memberships)
    .values({ workspaceId, userId: user.id, role })
    .onConflictDoUpdate({ target: [memberships.workspaceId, memberships.userId], set: { role } });
  if (invite) await db.delete(invitations).where(eq(invitations.id, invite.id));
  return role;
}

// Cached per request so many components can ask without repeating the work.
const loadUser = cache(async (userId: string): Promise<UserRow> => {
  const [row] = await db.select().from(users).where(eq(users.id, userId));
  if (row) return row;

  // First visit: copy the profile from Clerk and pull in their workspaces.
  const client = await clerkClient();
  const created = await upsertUserFromClerk(await client.users.getUser(userId));
  await syncMembershipsFromClerk(userId, { force: true });
  return created;
});

/** The person this request belongs to, or null: whoever an AI agent is acting for, else whoever is signed in. */
export async function getCurrentUser(): Promise<UserRow | null> {
  const userId = actingUserId() ?? (await auth()).userId;
  return userId ? loadUser(userId) : null;
}

/** Like getCurrentUser, but throws when nobody is signed in. Use in actions and route handlers. */
export async function requireUser(): Promise<UserRow> {
  const user = await getCurrentUser();
  if (!user) throw new AppError("UNAUTHENTICATED", "Please sign in again.");
  return user;
}

/** The user's role in a workspace, or null if they aren't a member. */
export const getRole = cache(async (userId: string, workspaceId: string): Promise<Role | null> => {
  const read = async () => {
    const [row] = await db.select({ role: memberships.role }).from(memberships).where(membershipOf(workspaceId, userId));
    return row?.role ?? null;
  };
  const role = await read();
  if (role) return role;
  // Maybe they joined moments ago and we haven't heard about it yet.
  await syncMembershipsFromClerk(userId);
  return read();
});

/** Loads a workspace the user belongs to and checks they may perform `action` in it. */
export async function requireWorkspace(workspaceId: string, action: Action) {
  const user = await requireUser();
  const role = await getRole(user.id, workspaceId);
  const [workspace] = await db.select().from(workspaces).where(eq(workspaces.id, workspaceId));
  if (!workspace || !role) throw notFound("That workspace");
  if (!can(role, action)) throw forbidden();
  return { user, workspace, role };
}

/** Same as requireWorkspace but looks the workspace up by its URL slug. */
export async function requireWorkspaceBySlug(slug: string, action: Action) {
  const user = await requireUser();
  let [workspace] = await db.select().from(workspaces).where(eq(workspaces.slug, slug));
  if (!workspace) {
    await syncMembershipsFromClerk(user.id, { force: true });
    [workspace] = await db.select().from(workspaces).where(eq(workspaces.slug, slug));
  }
  if (!workspace) throw notFound("That workspace");
  return requireWorkspace(workspace.id, action);
}

/**
 * Loads a board and checks the user may perform `action` on it.
 * Boards in workspaces you don't belong to look exactly like missing boards,
 * so ids can't be probed.
 */
export async function requireBoard(boardId: string, action: Action) {
  const user = await requireUser();
  const [board] = await db.select().from(boards).where(eq(boards.id, boardId));
  if (!board || board.archivedAt) throw notFound("That board");
  const role = await getRole(user.id, board.workspaceId);
  if (!role) throw notFound("That board");
  if (!can(role, action)) {
    throw forbidden(role === "guest" ? "Guests can view this board but can't change it." : undefined);
  }
  return { user, board, role };
}

/** All workspaces the user belongs to, for the workspace switcher. */
export async function listMyWorkspaces(userId: string) {
  return db
    .select({
      id: workspaces.id,
      slug: workspaces.slug,
      name: workspaces.name,
      imageUrl: workspaces.imageUrl,
      role: memberships.role,
    })
    .from(memberships)
    .innerJoin(workspaces, eq(workspaces.id, memberships.workspaceId))
    .where(eq(memberships.userId, userId))
    .orderBy(workspaces.name);
}

/** Workspace ids the user can read from, used to scope search. */
export async function myWorkspaceIds(userId: string): Promise<string[]> {
  const rows = await db
    .select({ id: memberships.workspaceId })
    .from(memberships)
    .where(eq(memberships.userId, userId));
  return rows.map((r) => r.id);
}
