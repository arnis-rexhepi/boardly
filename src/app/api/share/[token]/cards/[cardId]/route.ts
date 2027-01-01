import { and, eq, isNull } from "drizzle-orm";
import { requireSharedBoard } from "@/server/access";
import { db } from "@/server/db";
import { cards } from "@/server/db/schema";
import { notFound } from "@/server/errors";
import { jsonRoute } from "@/server/http";
import { loadCardDetails } from "@/server/queries";

/** A card's details on a public board. Only cards that belong to the shared board are served. */
export async function GET(_request: Request, context: RouteContext<"/api/share/[token]/cards/[cardId]">) {
  return jsonRoute(async () => {
    const { token, cardId } = await context.params;
    const board = await requireSharedBoard(token);
    const onBoard = await db.$count(cards, and(eq(cards.id, cardId), eq(cards.boardId, board.id), isNull(cards.archivedAt)));
    if (!onBoard) throw notFound("That card");
    return loadCardDetails(cardId);
  });
}
