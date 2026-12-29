"use server";

import { eq } from "drizzle-orm";
import { positionAfter, positionAtEnd } from "@/lib/ordering";
import type { ActionResult, ListDto } from "@/lib/types";
import { createListInput, listIdInput, moveListInput, renameListInput } from "@/lib/validation";
import { lockBoard, requireList } from "../access";
import { logActivity } from "../activity";
import { requireBoard } from "../auth";
import { db } from "../db";
import { lists } from "../db/schema";
import { AppError, parse, runAction } from "../errors";
import { broadcast } from "../liveblocks";
import { toListDto } from "../queries";

/** Adds a list at the end of the board. The client picks the id so it can show the list right away. */
export async function createList(input: unknown): Promise<ActionResult<ListDto>> {
  return runAction(async () => {
    const data = parse(createListInput, input);
    const { user, board } = await requireBoard(data.boardId, "board:edit");
    const list = await db.transaction(async (tx) => {
      await lockBoard(tx, board.id);
      const siblings = await tx.select({ id: lists.id, position: lists.position }).from(lists).where(eq(lists.boardId, board.id));
      const [row] = await tx
        .insert(lists)
        .values({ id: data.id, boardId: board.id, title: data.title, position: positionAtEnd(siblings) })
        // A retry of the same request (same id) returns the existing list instead of failing.
        .onConflictDoNothing({ target: lists.id })
        .returning();
      if (!row) {
        const [existing] = await tx.select().from(lists).where(eq(lists.id, data.id));
        if (existing?.boardId !== board.id) throw new AppError("CONFLICT", "That list id is taken.");
        return existing;
      }
      await logActivity(tx, {
        workspaceId: board.workspaceId,
        boardId: board.id,
        actorId: user.id,
        type: "list.created",
        data: { title: data.title },
      });
      return row;
    });
    const dto = toListDto(list);
    broadcast(board.id, { type: "list.upserted", list: dto, actorId: user.id });
    return dto;
  });
}

/** Renames a list. */
export async function renameList(input: unknown): Promise<ActionResult<ListDto>> {
  return runAction(async () => {
    const data = parse(renameListInput, input);
    const { user, list, board } = await requireList(data.listId, "board:edit");
    const updated = await db.transaction(async (tx) => {
      const [row] = await tx.update(lists).set({ title: data.title }).where(eq(lists.id, list.id)).returning();
      await logActivity(tx, {
        workspaceId: board.workspaceId,
        boardId: board.id,
        actorId: user.id,
        type: "list.renamed",
        data: { from: list.title, to: data.title },
      });
      return row;
    });
    const dto = toListDto(updated);
    broadcast(board.id, { type: "list.upserted", list: dto, actorId: user.id });
    return dto;
  });
}

/** Moves a list so it sits right after `afterListId` (or first). Only the moved list gets a new key. */
export async function moveList(input: unknown): Promise<ActionResult<ListDto>> {
  return runAction(async () => {
    const data = parse(moveListInput, input);
    const { user, list, board } = await requireList(data.listId, "board:edit");
    const updated = await db.transaction(async (tx) => {
      await lockBoard(tx, board.id);
      const siblings = await tx.select({ id: lists.id, position: lists.position }).from(lists).where(eq(lists.boardId, board.id));
      const position = positionAfter(siblings, data.afterListId, list.id);
      const [row] = await tx.update(lists).set({ position }).where(eq(lists.id, list.id)).returning();
      return row;
    });
    const dto = toListDto(updated);
    broadcast(board.id, { type: "list.upserted", list: dto, actorId: user.id });
    return dto;
  });
}

/** Archives a list (and hides its cards). It can be restored later. */
export async function archiveList(input: unknown): Promise<ActionResult<{ listId: string }>> {
  return runAction(async () => {
    const data = parse(listIdInput, input);
    const { user, list, board } = await requireList(data.listId, "board:edit");
    await db.transaction(async (tx) => {
      await tx.update(lists).set({ archivedAt: new Date() }).where(eq(lists.id, list.id));
      await logActivity(tx, {
        workspaceId: board.workspaceId,
        boardId: board.id,
        actorId: user.id,
        type: "list.archived",
        data: { title: list.title },
      });
    });
    broadcast(board.id, { type: "list.removed", listId: list.id, actorId: user.id });
    return { listId: list.id };
  });
}

/** Brings an archived list (and its cards) back to the board. */
export async function restoreList(input: unknown): Promise<ActionResult<ListDto>> {
  return runAction(async () => {
    const data = parse(listIdInput, input);
    const { user, list, board } = await requireList(data.listId, "board:edit");
    const restored = await db.transaction(async (tx) => {
      const [row] = await tx
        .update(lists)
        .set({ archivedAt: null })
        .where(eq(lists.id, list.id))
        .returning();
      await logActivity(tx, {
        workspaceId: board.workspaceId,
        boardId: board.id,
        actorId: user.id,
        type: "list.restored",
        data: { title: list.title },
      });
      return row;
    });
    // Its cards come back too, so everyone reloads the board.
    broadcast(board.id, { type: "board.resync", actorId: user.id });
    return toListDto(restored);
  });
}

