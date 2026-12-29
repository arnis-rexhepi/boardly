import { requireBoard } from "@/server/auth";
import { jsonRoute } from "@/server/http";
import { loadBoardSnapshot } from "@/server/queries";

/** The full board, used to resync after reconnecting or when the server asks everyone to reload. */
export async function GET(_request: Request, context: RouteContext<"/api/boards/[boardId]">) {
  return jsonRoute(async () => {
    const { boardId } = await context.params;
    const { user, board, role } = await requireBoard(boardId, "board:view");
    return loadBoardSnapshot(board, { id: user.id, role });
  });
}
