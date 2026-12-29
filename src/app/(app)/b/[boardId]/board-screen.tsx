import { AppHeader } from "@/components/app/app-header";
import { RememberWorkspace } from "@/components/app/remember-workspace";
import { BoardView } from "@/components/board/board-view";
import type { BoardViewName } from "@/components/board/board-header";
import { services } from "@/env";
import { getMemberBoard } from "@/server/board-pages";

/** The signed-in board screen, shared by the board and whiteboard routes. */
export async function BoardScreen({ boardId, view }: { boardId: string; view: BoardViewName }) {
  const snapshot = await getMemberBoard(boardId);
  return (
    <>
      <AppHeader workspaceId={snapshot.workspace.id} />
      <RememberWorkspace slug={snapshot.workspace.slug} />
      {/* A fixed height lets the lists scroll inside the board instead of the whole page. */}
      <main className="flex h-[calc(100dvh-3rem)] flex-col">
        <BoardView key={snapshot.board.id} snapshot={snapshot} realtime={services.realtime} uploads={services.uploads} view={view} />
      </main>
    </>
  );
}
