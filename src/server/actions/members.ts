"use server";

import { isClerkAPIResponseError } from "@clerk/nextjs/errors";
import { clerkClient } from "@clerk/nextjs/server";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { env } from "@/env";
import type { Role } from "@/lib/permissions";
import type { ActionResult } from "@/lib/types";
import { changeRoleInput, inviteMembersInput, removeMemberInput, revokeInvitationInput } from "@/lib/validation";
import { requireWorkspace } from "../auth";
import { db } from "../db";
import { boards, invitations, memberships, users } from "../db/schema";
import { AppError, forbidden, parse, runAction } from "../errors";
import { announceAccessChange } from "../liveblocks";

const clerkRoleFor = (role: Role) => (role === "admin" ? "org:admin" : "org:member");

/** Reads the first readable message out of a Clerk API error. */
function clerkMessage(error: unknown): string {
  const errors = (error as { errors?: { longMessage?: string; message?: string }[] })?.errors;
  return errors?.[0]?.longMessage ?? errors?.[0]?.message ?? "Clerk couldn't send the invite.";
}

/**
 * Invites people by email. Clerk sends the email and handles joining;
 * we remember which role (member or view-only guest) they should get.
 */
export async function inviteMembers(
  input: unknown,
): Promise<ActionResult<{ invited: string[]; skipped: { email: string; reason: string }[] }>> {
  return runAction(async () => {
    const data = parse(inviteMembersInput, input);
    const { user, workspace } = await requireWorkspace(data.workspaceId, "workspace:invite");
    const emails = [...new Set(data.emails)];

    const existing = await db
      .select({ email: users.email })
      .from(memberships)
      .innerJoin(users, eq(users.id, memberships.userId))
      .where(and(eq(memberships.workspaceId, workspace.id), inArray(users.email, emails)));
    const existingEmails = new Set(existing.map((e) => e.email.toLowerCase()));

    const client = await clerkClient();
    const invited: string[] = [];
    const skipped: { email: string; reason: string }[] = [];

    for (const email of emails) {
      if (existingEmails.has(email)) {
        skipped.push({ email, reason: "Already a member" });
        continue;
      }
      try {
        const invitation = await client.organizations.createOrganizationInvitation({
          organizationId: workspace.id,
          emailAddress: email,
          role: clerkRoleFor(data.role),
          inviterUserId: user.id,
          redirectUrl: `${env.NEXT_PUBLIC_APP_URL}/invite`,
        });
        await db
          .insert(invitations)
          .values({ id: invitation.id, workspaceId: workspace.id, email, role: data.role, invitedById: user.id })
          .onConflictDoUpdate({
            target: [invitations.workspaceId, invitations.email],
            set: { id: invitation.id, role: data.role, invitedById: user.id, createdAt: new Date() },
          });
        invited.push(email);
      } catch (error) {
        skipped.push({ email, reason: clerkMessage(error) });
      }
    }

    revalidatePath(`/w/${workspace.slug}/members`);
    return { invited, skipped };
  });
}

/** Cancels a pending invite. */
export async function revokeInvitation(input: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const data = parse(revokeInvitationInput, input);
    const { user, workspace } = await requireWorkspace(data.workspaceId, "workspace:invite");
    const [invitation] = await db
      .select()
      .from(invitations)
      .where(and(eq(invitations.id, data.invitationId), eq(invitations.workspaceId, workspace.id)));
    if (!invitation) throw new AppError("NOT_FOUND", "That invite was already used or cancelled.");

    const client = await clerkClient();
    try {
      await client.organizations.revokeOrganizationInvitation({
        organizationId: workspace.id,
        invitationId: invitation.id,
        requestingUserId: user.id,
      });
    } catch (error) {
      // Already used or expired on Clerk's side: still remove our copy. With any
      // other problem the emailed link may still work, so don't claim it's cancelled.
      const alreadyClosed = isClerkAPIResponseError(error) && [400, 404, 422].includes(error.status);
      if (!alreadyClosed) throw new AppError("INVALID", "Couldn't cancel the invite. Please try again.");
    }
    await db.delete(invitations).where(eq(invitations.id, invitation.id));
    revalidatePath(`/w/${workspace.slug}/members`);
    return { id: invitation.id };
  });
}

async function adminCount(workspaceId: string) {
  const rows = await db
    .select({ userId: memberships.userId })
    .from(memberships)
    .where(and(eq(memberships.workspaceId, workspaceId), eq(memberships.role, "admin")));
  return rows.length;
}

/** Every board in a workspace that people may have open. */
async function boardIdsOf(workspaceId: string): Promise<string[]> {
  const rows = await db
    .select({ id: boards.id })
    .from(boards)
    .where(and(eq(boards.workspaceId, workspaceId), isNull(boards.archivedAt)));
  return rows.map((row) => row.id);
}

/** Changes a member's role. A workspace always keeps at least one admin. */
export async function changeMemberRole(input: unknown): Promise<ActionResult<{ role: Role }>> {
  return runAction(async () => {
    const data = parse(changeRoleInput, input);
    const { workspace } = await requireWorkspace(data.workspaceId, "workspace:manage");
    const [member] = await db
      .select()
      .from(memberships)
      .where(and(eq(memberships.workspaceId, workspace.id), eq(memberships.userId, data.userId)));
    if (!member) throw new AppError("NOT_FOUND", "That person isn't in this workspace.");
    if (member.role === data.role) return { role: data.role };
    if (member.role === "admin" && (await adminCount(workspace.id)) <= 1) {
      throw new AppError("INVALID", "A workspace needs at least one admin. Promote someone else first.");
    }

    // Clerk only knows admin vs member, so only call it when that changes.
    if ((member.role === "admin") !== (data.role === "admin")) {
      const client = await clerkClient();
      await client.organizations.updateOrganizationMembership({
        organizationId: workspace.id,
        userId: data.userId,
        role: clerkRoleFor(data.role),
      });
    }
    await db
      .update(memberships)
      .set({ role: data.role })
      .where(and(eq(memberships.workspaceId, workspace.id), eq(memberships.userId, data.userId)));
    announceAccessChange(await boardIdsOf(workspace.id), data.userId);
    revalidatePath(`/w/${workspace.slug}/members`);
    return { role: data.role };
  });
}

/** Removes someone from the workspace. Admins can remove anyone; anyone can leave. */
export async function removeMember(input: unknown): Promise<ActionResult<{ userId: string; left: boolean }>> {
  return runAction(async () => {
    const data = parse(removeMemberInput, input);
    const { user, workspace, role } = await requireWorkspace(data.workspaceId, "board:view");
    const leaving = data.userId === user.id;
    if (!leaving && role !== "admin") throw forbidden("Only admins can remove people.");

    const [member] = await db
      .select()
      .from(memberships)
      .where(and(eq(memberships.workspaceId, workspace.id), eq(memberships.userId, data.userId)));
    if (!member) throw new AppError("NOT_FOUND", "That person isn't in this workspace.");
    if (member.role === "admin" && (await adminCount(workspace.id)) <= 1) {
      throw new AppError("INVALID", "A workspace needs at least one admin. Promote someone else first.");
    }

    const client = await clerkClient();
    await client.organizations.deleteOrganizationMembership({ organizationId: workspace.id, userId: data.userId });
    await db
      .delete(memberships)
      .where(and(eq(memberships.workspaceId, workspace.id), eq(memberships.userId, data.userId)));
    announceAccessChange(await boardIdsOf(workspace.id), data.userId);
    revalidatePath(`/w/${workspace.slug}/members`);
    return { userId: data.userId, left: leaving };
  });
}
