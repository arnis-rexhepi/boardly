import "server-only";
import { createId } from "@/lib/ids";
import type { Tx } from "./db";
import { activities } from "./db/schema";

export type ActivityInput = {
  workspaceId: string;
  boardId: string;
  cardId?: string | null;
  actorId: string;
  type: string;
  data?: Record<string, unknown>;
};

/**
 * Records something that happened on a board. Call it inside the same
 * transaction as the change, so history never shows a change that was rolled back.
 */
export async function logActivity(tx: Tx, input: ActivityInput | ActivityInput[]) {
  const rows = (Array.isArray(input) ? input : [input]).map((a) => ({
    id: createId(),
    workspaceId: a.workspaceId,
    boardId: a.boardId,
    cardId: a.cardId ?? null,
    actorId: a.actorId,
    type: a.type,
    data: a.data ?? {},
  }));
  if (rows.length > 0) await tx.insert(activities).values(rows);
}
