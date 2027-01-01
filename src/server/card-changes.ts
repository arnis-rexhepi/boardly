import "server-only";
import { eq } from "drizzle-orm";
import type { Scope } from "./activity";
import { db, type Tx } from "./db";
import { cards } from "./db/schema";
import { broadcast } from "./liveblocks";
import { loadCardSummary } from "./queries";

/**
 * Marks a card as changed now. Needed when only something on the card changed,
 * such as a label: screens use this time to ignore older news about the card.
 */
export async function touchCard(tx: Tx, cardId: string) {
  await tx.update(cards).set({ updatedAt: new Date() }).where(eq(cards.id, cardId));
}

/** Tells everyone on the board that both the card's tile and its open panel have changed. */
export async function announceCard({ user, board, card }: Required<Scope>) {
  const summary = await loadCardSummary(db, card.id);
  broadcast(
    board.id,
    { type: "card.upserted", card: summary, actorId: user.id },
    { type: "card.details", cardId: card.id, actorId: user.id },
  );
}
