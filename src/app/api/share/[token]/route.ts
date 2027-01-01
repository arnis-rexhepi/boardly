import { requireSharedBoard } from "@/server/access";
import { jsonRoute } from "@/server/http";
import { loadBoardSnapshot } from "@/server/queries";

/** The read-only board behind a public share link. Works without signing in. */
export async function GET(_request: Request, context: RouteContext<"/api/share/[token]">) {
  return jsonRoute(async () => {
    const { token } = await context.params;
    return loadBoardSnapshot(await requireSharedBoard(token), null);
  });
}
