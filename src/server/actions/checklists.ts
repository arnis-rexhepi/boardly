"use server";

import { eq } from "drizzle-orm";
import { positionAtEnd } from "@/lib/ordering";
import type { ActionResult } from "@/lib/types";
import {
  checklistIdInput,
  checklistItemIdInput,
  createChecklistInput,
  createChecklistItemInput,
  renameChecklistInput,
  updateChecklistItemInput,
} from "@/lib/validation";
import { requireCard, requireChecklist, requireChecklistItem } from "../access";
import { logActivity } from "../activity";
import { db } from "../db";
import { cards, checklistItems, checklists } from "../db/schema";
import { parse, runAction } from "../errors";
import { broadcast } from "../liveblocks";
import { loadCardSummary } from "../queries";

/** Tells everyone the card's checklist progress changed. */
async function announce(boardId: string, cardId: string, actorId: string) {
  await db.update(cards).set({ updatedAt: new Date() }).where(eq(cards.id, cardId));
  const summary = await loadCardSummary(db, cardId);
  if (summary) broadcast(boardId, { type: "card.upserted", card: summary, actorId });
  broadcast(boardId, { type: "card.details", cardId, actorId });
}

/** Adds a checklist to a card. */
export async function createChecklist(input: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const data = parse(createChecklistInput, input);
    const { user, card, board } = await requireCard(data.cardId, "board:edit");
    const siblings = await db.select({ id: checklists.id, position: checklists.position }).from(checklists).where(eq(checklists.cardId, card.id));
    await db
      .insert(checklists)
      .values({ id: data.id, cardId: card.id, title: data.title, position: positionAtEnd(siblings) })
      .onConflictDoNothing();
    await announce(board.id, card.id, user.id);
    return { id: data.id };
  });
}

export async function renameChecklist(input: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const data = parse(renameChecklistInput, input);
    const { user, checklist, card, board } = await requireChecklist(data.checklistId, "board:edit");
    await db.update(checklists).set({ title: data.title }).where(eq(checklists.id, checklist.id));
    broadcast(board.id, { type: "card.details", cardId: card.id, actorId: user.id });
    return { id: checklist.id };
  });
}

export async function deleteChecklist(input: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const data = parse(checklistIdInput, input);
    const { user, checklist, card, board } = await requireChecklist(data.checklistId, "board:edit");
    await db.delete(checklists).where(eq(checklists.id, checklist.id));
    await announce(board.id, card.id, user.id);
    return { id: checklist.id };
  });
}

/** Adds an item at the bottom of a checklist. */
export async function createChecklistItem(input: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const data = parse(createChecklistItemInput, input);
    const { user, checklist, card, board } = await requireChecklist(data.checklistId, "board:edit");
    const siblings = await db
      .select({ id: checklistItems.id, position: checklistItems.position })
      .from(checklistItems)
      .where(eq(checklistItems.checklistId, checklist.id));
    await db
      .insert(checklistItems)
      .values({ id: data.id, checklistId: checklist.id, text: data.text, position: positionAtEnd(siblings) })
      .onConflictDoNothing();
    await announce(board.id, card.id, user.id);
    return { id: data.id };
  });
}

/** Edits an item's text or ticks it off. */
export async function updateChecklistItem(input: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const data = parse(updateChecklistItemInput, input);
    const { user, item, card, board } = await requireChecklistItem(data.itemId, "board:edit");
    await db.transaction(async (tx) => {
      await tx
        .update(checklistItems)
        .set({
          ...(data.text !== undefined && { text: data.text }),
          ...(data.done !== undefined && { done: data.done }),
        })
        .where(eq(checklistItems.id, item.id));
      if (data.done === true && !item.done) {
        await logActivity(tx, {
          workspaceId: board.workspaceId,
          boardId: board.id,
          cardId: card.id,
          actorId: user.id,
          type: "checklist.item_completed",
          data: { text: item.text },
        });
      }
    });
    await announce(board.id, card.id, user.id);
    return { id: item.id };
  });
}

export async function deleteChecklistItem(input: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const data = parse(checklistItemIdInput, input);
    const { user, item, card, board } = await requireChecklistItem(data.itemId, "board:edit");
    await db.delete(checklistItems).where(eq(checklistItems.id, item.id));
    await announce(board.id, card.id, user.id);
    return { id: item.id };
  });
}
