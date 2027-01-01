import { AppBarEnd, AppBarStart } from "@/components/app/app-header";
import { RememberWorkspace } from "@/components/app/remember-workspace";
import { BoardView } from "@/components/board/board-view";
import type { BoardViewName } from "@/components/board/board-header";
import { services } from "@/env";
import { getMemberBoard } from "@/server/page-data";

/** The signed-in board screen, shared by the board and whiteboard routes. */
export async function BoardScreen({ boardId, view }: { boardId: string; view: BoardViewName }) {
  const snapshot = await getMemberBoard(boardId);
  return (
    <>
      <RememberWorkspace slug={snapshot.workspace.slug} />
      <BoardView
        key={snapshot.board.id}
        snapshot={snapshot}
        realtime={services.realtime}
        uploads={services.uploads}
        view={view}
        bar={{ start: <AppBarStart workspaceId={snapshot.workspace.id} />, end: <AppBarEnd compactSearch /> }}
      />
    </>
  );
}
