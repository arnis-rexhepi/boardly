import { requireCard } from "@/server/access";
import { jsonRoute } from "@/server/http";
import { loadCardDetails } from "@/server/queries";

/** Everything shown in the open card: checklists, attachments, comments and history. */
export async function GET(_request: Request, context: RouteContext<"/api/cards/[cardId]">) {
  return jsonRoute(async () => {
    const { cardId } = await context.params;
    const { card } = await requireCard(cardId, "board:view");
    return loadCardDetails(card.id);
  });
}
