import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/server/db";
import { boards } from "@/server/db/schema";
import { notFound } from "@/server/errors";
import { jsonRoute } from "@/server/http";
import { loadBoardSnapshot } from "@/server/queries";

/** The read-only board behind a public share link. Works without signing in. */
export async function GET(_request: Request, context: RouteContext<"/api/share/[token]">) {
  return jsonRoute(async () => {
    const { token } = await context.params;
    const [board] = await db
      .select()
      .from(boards)
      .where(and(eq(boards.shareToken, token), isNull(boards.archivedAt)));
    if (!board) throw notFound("That board");
    return loadBoardSnapshot(board, null);
  });
}
