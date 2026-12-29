import { desc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import { InviteDialog } from "@/components/workspace/invite-dialog";
import { MembersTable } from "@/components/workspace/members-table";
import { can } from "@/lib/permissions";
import { requireWorkspaceBySlug } from "@/server/auth";
import { db } from "@/server/db";
import { invitations } from "@/server/db/schema";
import { loadWorkspaceMembers } from "@/server/queries";

export const metadata: Metadata = { title: "Members" };

/** Who is in the workspace, their roles, and pending invites. */
export default async function MembersPage({ params }: PageProps<"/w/[slug]/members">) {
  const { slug } = await params;
  const { workspace, role, user } = await requireWorkspaceBySlug(slug, "board:view");
  const [members, pending] = await Promise.all([
    loadWorkspaceMembers(workspace.id),
    can(role, "workspace:invite")
      ? db.select().from(invitations).where(eq(invitations.workspaceId, workspace.id)).orderBy(desc(invitations.createdAt))
      : Promise.resolve([]),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold">Members</h2>
          <p className="text-sm text-muted-foreground">
            Admins manage people and roles. Members edit boards. Guests can only look.
          </p>
        </div>
        {can(role, "workspace:invite") ? <InviteDialog workspaceId={workspace.id} /> : null}
      </div>
      <MembersTable
        workspaceId={workspace.id}
        meId={user.id}
        canManage={can(role, "workspace:manage")}
        members={members}
        invitations={pending.map((i) => ({ id: i.id, email: i.email, role: i.role, createdAt: i.createdAt.toISOString() }))}
      />
    </div>
  );
}
