import { requireCard } from "@/server/access";
import { jsonRoute } from "@/server/http";
import { notFound } from "@/server/errors";
import { loadCardDetails } from "@/server/queries";

/** Everything shown in the card dialog: checklists, attachments, comments and history. */
export async function GET(_request: Request, context: RouteContext<"/api/cards/[cardId]">) {
  return jsonRoute(async () => {
    const { cardId } = await context.params;
    const { card } = await requireCard(cardId, "board:view");
    const details = await loadCardDetails(card.id);
    if (!details) throw notFound("That card");
    return details;
  });
}
