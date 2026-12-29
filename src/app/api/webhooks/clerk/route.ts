import { verifyWebhook } from "@clerk/nextjs/webhooks";
import { and, eq } from "drizzle-orm";
import type { NextRequest } from "next/server";
import { syncOneMembership, upsertWorkspaceFromClerk } from "@/server/auth";
import { db } from "@/server/db";
import { invitations, memberships, users, workspaces } from "@/server/db/schema";

const fullName = (first: string | null, last: string | null) => [first, last].filter(Boolean).join(" ").trim();

/**
 * Keeps our copies of users, workspaces and memberships in step with Clerk.
 * Signed by Clerk (via Svix), so a forged request is rejected before we read it.
 */
export async function POST(request: NextRequest) {
  let event;
  try {
    event = await verifyWebhook(request);
  } catch {
    return new Response("Invalid signature", { status: 400 });
  }

  switch (event.type) {
    case "user.created":
    case "user.updated": {
      const u = event.data;
      const email =
        u.email_addresses.find((e) => e.id === u.primary_email_address_id)?.email_address ??
        u.email_addresses[0]?.email_address ??
        "";
      const values = {
        id: u.id,
        email: email.toLowerCase(),
        name: fullName(u.first_name, u.last_name) || u.username || email.split("@")[0] || "Unknown",
        imageUrl: u.image_url || null,
      };
      await db.insert(users).values(values).onConflictDoUpdate({ target: users.id, set: values });
      break;
    }
    case "user.deleted": {
      if (event.data.id) await db.delete(users).where(eq(users.id, event.data.id));
      break;
    }
    case "organization.created":
    case "organization.updated": {
      const o = event.data;
      await upsertWorkspaceFromClerk({ id: o.id, slug: o.slug, name: o.name, imageUrl: o.image_url ?? "" });
      break;
    }
    case "organization.deleted": {
      if (event.data.id) await db.delete(workspaces).where(eq(workspaces.id, event.data.id));
      break;
    }
    case "organizationMembership.created":
    case "organizationMembership.updated": {
      const m = event.data;
      const o = m.organization;
      await upsertWorkspaceFromClerk({ id: o.id, slug: o.slug, name: o.name, imageUrl: o.image_url ?? "" });
      const p = m.public_user_data;
      const user = {
        id: p.user_id,
        email: p.identifier.toLowerCase(),
        name: fullName(p.first_name, p.last_name) || p.identifier.split("@")[0],
        imageUrl: p.image_url || null,
      };
      // The user.created event may not have arrived yet.
      await db.insert(users).values(user).onConflictDoNothing();
      await syncOneMembership(o.id, user, m.role);
      break;
    }
    case "organizationMembership.deleted": {
      const m = event.data;
      await db
        .delete(memberships)
        .where(and(eq(memberships.workspaceId, m.organization.id), eq(memberships.userId, m.public_user_data.user_id)));
      break;
    }
    case "organizationInvitation.revoked":
    case "organizationInvitation.accepted": {
      // Accepted invites are cleaned up when the membership is created; this catches the rest.
      if (event.type === "organizationInvitation.revoked") {
        await db.delete(invitations).where(eq(invitations.id, event.data.id));
      }
      break;
    }
  }

  return new Response("ok");
}
