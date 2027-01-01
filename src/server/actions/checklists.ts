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
import { logActivity, type Scope } from "../activity";
import { announceCard, touchCard } from "../card-changes";
import { db } from "../db";
import { checklistItems, checklists } from "../db/schema";
import { parse, runAction } from "../errors";
import { broadcast } from "../liveblocks";

/** Tells everyone the card's checklist progress changed. */
async function announceProgress(scope: Required<Scope>) {
  await touchCard(db, scope.card.id);
  await announceCard(scope);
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
    await announceProgress({ user, board, card });
    return { id: data.id };
  });
}

/** Renames a checklist. */
export async function renameChecklist(input: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const data = parse(renameChecklistInput, input);
    const { user, checklist, card, board } = await requireChecklist(data.checklistId, "board:edit");
    await db.update(checklists).set({ title: data.title }).where(eq(checklists.id, checklist.id));
    broadcast(board.id, { type: "card.details", cardId: card.id, actorId: user.id });
    return { id: checklist.id };
  });
}

/** Deletes a checklist with its items. */
export async function deleteChecklist(input: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const data = parse(checklistIdInput, input);
    const { user, checklist, card, board } = await requireChecklist(data.checklistId, "board:edit");
    await db.delete(checklists).where(eq(checklists.id, checklist.id));
    await announceProgress({ user, board, card });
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
    await announceProgress({ user, board, card });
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
        // Fields that weren't sent are undefined, which Drizzle skips.
        .set({ text: data.text, done: data.done })
        .where(eq(checklistItems.id, item.id));
      if (data.done === true && !item.done) {
        await logActivity(tx, { user, board, card }, { type: "checklist.item_completed", data: { text: item.text } });
      }
    });
    await announceProgress({ user, board, card });
    return { id: item.id };
  });
}

/** Deletes one item from a checklist. */
export async function deleteChecklistItem(input: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const data = parse(checklistItemIdInput, input);
    const { user, item, card, board } = await requireChecklistItem(data.itemId, "board:edit");
    await db.delete(checklistItems).where(eq(checklistItems.id, item.id));
    await announceProgress({ user, board, card });
    return { id: item.id };
  });
}
