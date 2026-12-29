import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/server/db";
import { boards, cards } from "@/server/db/schema";
import { notFound } from "@/server/errors";
import { jsonRoute } from "@/server/http";
import { loadCardDetails } from "@/server/queries";

/** A card's details on a public board. Only cards that belong to the shared board are served. */
export async function GET(_request: Request, context: RouteContext<"/api/share/[token]/cards/[cardId]">) {
  return jsonRoute(async () => {
    const { token, cardId } = await context.params;
    const [row] = await db
      .select({ cardId: cards.id })
      .from(cards)
      .innerJoin(boards, eq(boards.id, cards.boardId))
      .where(and(eq(boards.shareToken, token), isNull(boards.archivedAt), eq(cards.id, cardId), isNull(cards.archivedAt)));
    if (!row) throw notFound("That card");
    const details = await loadCardDetails(row.cardId);
    if (!details) throw notFound("That card");
    return details;
  });
}
