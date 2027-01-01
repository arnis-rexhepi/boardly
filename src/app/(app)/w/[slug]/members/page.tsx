import { desc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import { Page } from "@/components/app/page";
import { WorkspaceNav } from "@/components/app/workspace-nav";
import { InviteDialog } from "@/components/workspace/invite-dialog";
import { MembersTable } from "@/components/workspace/members-table";
import { can } from "@/lib/permissions";
import { db } from "@/server/db";
import { invitations } from "@/server/db/schema";
import { getMyWorkspace } from "@/server/page-data";
import { loadWorkspaceMembers } from "@/server/queries";

export const metadata: Metadata = { title: "People" };

/** Who is in the workspace, their roles, and pending invites. */
export default async function MembersPage({ params }: PageProps<"/w/[slug]/members">) {
  const { slug } = await params;
  const { workspace, role, user } = await getMyWorkspace(slug);
  const [members, pending] = await Promise.all([
    loadWorkspaceMembers(workspace.id),
    can(role, "workspace:invite")
      ? db.select().from(invitations).where(eq(invitations.workspaceId, workspace.id)).orderBy(desc(invitations.createdAt))
      : Promise.resolve([]),
  ]);

  return (
    <Page
      title="People"
      text="Admins manage people and roles. Members edit boards. Guests can only look."
      action={can(role, "workspace:invite") ? <InviteDialog workspaceId={workspace.id} /> : null}
      tabs={<WorkspaceNav slug={workspace.slug} />}
    >
      <MembersTable
        workspaceId={workspace.id}
        meId={user.id}
        canManage={can(role, "workspace:manage")}
        members={members}
        invitations={pending.map((i) => ({ id: i.id, email: i.email, role: i.role, createdAt: i.createdAt.toISOString() }))}
      />
    </Page>
  );
}
