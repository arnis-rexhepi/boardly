import "server-only";
import { createId } from "@/lib/ids";
import type { Tx } from "./db";
import { activities } from "./db/schema";

/** Who did something, and where. The `require…` helpers return exactly these. */
export type Scope = {
  user: { id: string };
  board: { id: string; workspaceId: string };
  card?: { id: string };
};

export type ActivityEntry = { type: string; data?: Record<string, unknown> };

/**
 * Records something that happened on a board. Call it inside the same
 * transaction as the change, so history never shows a change that was rolled back.
 */
export async function logActivity(tx: Tx, { user, board, card }: Scope, ...entries: ActivityEntry[]) {
  if (entries.length === 0) return;
  await tx.insert(activities).values(
    entries.map(({ type, data = {} }) => ({
      id: createId(),
      workspaceId: board.workspaceId,
      boardId: board.id,
      cardId: card?.id,
      actorId: user.id,
      type,
      data,
    })),
  );
}
