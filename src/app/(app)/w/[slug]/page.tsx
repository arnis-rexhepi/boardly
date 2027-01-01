import type { Metadata } from "next";
import { Page } from "@/components/app/page";
import { WorkspaceNav } from "@/components/app/workspace-nav";
import { CreateBoardDialog } from "@/components/workspace/create-board-dialog";
import { BoardGrid } from "@/components/workspace/board-grid";
import { can } from "@/lib/permissions";
import { getMyWorkspace } from "@/server/page-data";
import { loadWorkspaceBoards } from "@/server/queries";

export async function generateMetadata({ params }: PageProps<"/w/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const { workspace } = await getMyWorkspace(slug);
  return { title: workspace.name };
}

/** All boards in the workspace. */
export default async function WorkspaceBoardsPage({ params }: PageProps<"/w/[slug]">) {
  const { slug } = await params;
  const { workspace, role } = await getMyWorkspace(slug);
  const boards = await loadWorkspaceBoards(workspace.id);
  const canCreate = can(role, "board:create");

  return (
    <Page
      title="Boards"
      text={role === "guest" ? "You can look at everything here, but not change it." : undefined}
      action={canCreate && boards.length > 0 ? <CreateBoardDialog workspaceId={workspace.id} /> : null}
      tabs={<WorkspaceNav slug={workspace.slug} />}
    >
      <BoardGrid boards={boards} canCreate={canCreate} workspaceId={workspace.id} />
    </Page>
  );
}
