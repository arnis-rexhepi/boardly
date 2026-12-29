import { requireBoard } from "@/server/auth";
import { jsonRoute } from "@/server/http";
import { loadBoardActivity } from "@/server/queries";

/** Recent history of everything that happened on a board. */
export async function GET(_request: Request, context: RouteContext<"/api/boards/[boardId]/activity">) {
  return jsonRoute(async () => {
    const { boardId } = await context.params;
    const { board } = await requireBoard(boardId, "board:view");
    return loadBoardActivity(board.id);
  });
}
