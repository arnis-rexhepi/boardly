import { requireBoard } from "@/server/auth";
import { jsonRoute } from "@/server/http";
import { loadArchived } from "@/server/queries";

/** Archived cards and lists of a board, so they can be restored. */
export async function GET(_request: Request, context: RouteContext<"/api/boards/[boardId]/archived">) {
  return jsonRoute(async () => {
    const { boardId } = await context.params;
    const { board } = await requireBoard(boardId, "board:view");
    return loadArchived(board.id);
  });
}
