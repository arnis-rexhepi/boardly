import type { Metadata } from "next";
import { CreateBoardDialog } from "@/components/workspace/create-board-dialog";
import { BoardGrid } from "@/components/workspace/board-grid";
import { can } from "@/lib/permissions";
import { requireWorkspaceBySlug } from "@/server/auth";
import { loadWorkspaceBoards } from "@/server/queries";

export async function generateMetadata({ params }: PageProps<"/w/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const { workspace } = await requireWorkspaceBySlug(slug, "board:view");
  return { title: workspace.name };
}

/** All boards in the workspace. */
export default async function WorkspaceBoardsPage({ params }: PageProps<"/w/[slug]">) {
  const { slug } = await params;
  const { workspace, role } = await requireWorkspaceBySlug(slug, "board:view");
  const boards = await loadWorkspaceBoards(workspace.id);
  const canCreate = can(role, "board:create");

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold">Boards</h2>
          <p className="text-sm text-muted-foreground">
            {boards.length === 0 ? "No boards yet." : `${boards.length} ${boards.length === 1 ? "board" : "boards"}`}
          </p>
        </div>
        {canCreate && boards.length > 0 ? <CreateBoardDialog workspaceId={workspace.id} /> : null}
      </div>
      <BoardGrid boards={boards} canCreate={canCreate} workspaceId={workspace.id} />
    </div>
  );
}
