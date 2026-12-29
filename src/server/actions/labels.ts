"use server";

import { eq } from "drizzle-orm";
import type { ActionResult, LabelDto } from "@/lib/types";
import { createLabelInput, labelIdInput, updateLabelInput } from "@/lib/validation";
import { requireLabel } from "../access";
import { requireBoard } from "../auth";
import { db } from "../db";
import { labels } from "../db/schema";
import { parse, runAction } from "../errors";
import { broadcast } from "../liveblocks";
import { toLabelDto } from "../queries";

/** Creates a board label. */
export async function createLabel(input: unknown): Promise<ActionResult<LabelDto>> {
  return runAction(async () => {
    const data = parse(createLabelInput, input);
    const { user, board } = await requireBoard(data.boardId, "board:edit");
    const [row] = await db
      .insert(labels)
      .values({ id: data.id, boardId: board.id, name: data.name, color: data.color })
      .onConflictDoNothing()
      .returning();
    const label = row ?? (await db.select().from(labels).where(eq(labels.id, data.id)))[0];
    const dto = toLabelDto(label);
    broadcast(board.id, { type: "label.upserted", label: dto, actorId: user.id });
    return dto;
  });
}

/** Renames or recolors a label. */
export async function updateLabel(input: unknown): Promise<ActionResult<LabelDto>> {
  return runAction(async () => {
    const data = parse(updateLabelInput, input);
    const { user, label, board } = await requireLabel(data.labelId, "board:edit");
    const [row] = await db
      .update(labels)
      .set({
        ...(data.name !== undefined && { name: data.name }),
        ...(data.color !== undefined && { color: data.color }),
      })
      .where(eq(labels.id, label.id))
      .returning();
    const dto = toLabelDto(row);
    broadcast(board.id, { type: "label.upserted", label: dto, actorId: user.id });
    return dto;
  });
}

/** Deletes a label and removes it from every card. */
export async function deleteLabel(input: unknown): Promise<ActionResult<{ labelId: string }>> {
  return runAction(async () => {
    const data = parse(labelIdInput, input);
    const { user, label, board } = await requireLabel(data.labelId, "board:edit");
    await db.delete(labels).where(eq(labels.id, label.id));
    // Cards lost a label, so everyone reloads the board.
    broadcast(board.id, { type: "label.removed", labelId: label.id, actorId: user.id }, { type: "board.resync", actorId: user.id });
    return { labelId: label.id };
  });
}
