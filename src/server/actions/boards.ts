"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { createId, createToken } from "@/lib/ids";
import { initialPositions } from "@/lib/ordering";
import { TEMPLATES } from "@/lib/templates";
import {
  boardIdInput,
  createBoardInput,
  setSharingInput,
  updateBoardInput,
} from "@/lib/validation";
import type { ActionResult, BoardDto } from "@/lib/types";
import { logActivity } from "../activity";
import { requireBoard, requireWorkspace } from "../auth";
import { db } from "../db";
import {
  boards,
  cardLabels,
  cards,
  checklistItems,
  checklists,
  labels,
  lists,
  workspaces,
} from "../db/schema";
import { forbidden, parse, runAction } from "../errors";
import { announceAccessChange, broadcast } from "../liveblocks";
import { toBoardDto } from "../queries";

/** Due date for a template card: a round afternoon hour, not the minute the board was created. */
function templateDueDate(daysFromNow: number): Date {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + daysFromNow);
  date.setUTCHours(15, 0, 0, 0);
  return date;
}

/** Creates a board from a template, with its lists, labels and sample cards, in one transaction. */
export async function createBoard(input: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const data = parse(createBoardInput, input);
    const { user, workspace } = await requireWorkspace(data.workspaceId, "board:create");
    const template = TEMPLATES[data.templateKey];
    const boardId = createId();

    await db.transaction(async (tx) => {
      await tx.insert(boards).values({
        id: boardId,
        workspaceId: workspace.id,
        title: data.title,
        background: data.background,
        templateKey: template.key,
        createdById: user.id,
      });

      const labelIds = new Map<string, string>();
      if (template.labels.length > 0) {
        await tx.insert(labels).values(
          template.labels.map((label, index) => {
            const id = createId();
            labelIds.set(label.name || `#${index}`, id);
            return { id, boardId, name: label.name, color: label.color };
          }),
        );
      }

      const listPositions = initialPositions(template.lists.length);
      for (const [listIndex, listTemplate] of template.lists.entries()) {
        const listId = createId();
        await tx.insert(lists).values({
          id: listId,
          boardId,
          title: listTemplate.title,
          position: listPositions[listIndex],
        });

        const cardPositions = initialPositions(listTemplate.cards.length);
        for (const [cardIndex, cardTemplate] of listTemplate.cards.entries()) {
          const cardId = createId();
          await tx.insert(cards).values({
            id: cardId,
            boardId,
            listId,
            title: cardTemplate.title,
            position: cardPositions[cardIndex],
            dueAt: cardTemplate.dueInDays === undefined ? null : templateDueDate(cardTemplate.dueInDays),
            createdById: user.id,
          });
          const cardLabelIds = (cardTemplate.labels ?? []).flatMap((name) => labelIds.get(name) ?? []);
          if (cardLabelIds.length > 0) {
            await tx.insert(cardLabels).values(cardLabelIds.map((labelId) => ({ cardId, labelId })));
          }
          if (cardTemplate.checklist) {
            const checklistId = createId();
            await tx.insert(checklists).values({
              id: checklistId,
              cardId,
              title: cardTemplate.checklist.title,
              position: initialPositions(1)[0],
            });
            const itemPositions = initialPositions(cardTemplate.checklist.items.length);
            await tx.insert(checklistItems).values(
              cardTemplate.checklist.items.map((text, i) => ({
                id: createId(),
                checklistId,
                text,
                position: itemPositions[i],
              })),
            );
          }
        }
      }

      await logActivity(tx, {
        workspaceId: workspace.id,
        boardId,
        actorId: user.id,
        type: "board.created",
        data: { title: data.title, template: template.key },
      });
    });

    revalidatePath(`/w/${workspace.slug}`);
    return { id: boardId };
  });
}

/** Renames a board or changes its background. */
export async function updateBoard(input: unknown): Promise<ActionResult<BoardDto>> {
  return runAction(async () => {
    const data = parse(updateBoardInput, input);
    const { user, board } = await requireBoard(data.boardId, "board:edit");
    const patch = {
      ...(data.title !== undefined && { title: data.title }),
      ...(data.background !== undefined && { background: data.background }),
    };
    const updated = await db.transaction(async (tx) => {
      const [row] = await tx.update(boards).set(patch).where(eq(boards.id, board.id)).returning();
      if (data.title !== undefined && data.title !== board.title) {
        await logActivity(tx, {
          workspaceId: board.workspaceId,
          boardId: board.id,
          actorId: user.id,
          type: "board.renamed",
          data: { from: board.title, to: data.title },
        });
      }
      return row;
    });
    const dto = toBoardDto(updated);
    const { shareToken: _token, ...publicDto } = dto;
    broadcast(board.id, { type: "board.updated", board: publicDto, actorId: user.id });
    await revalidateWorkspace(board.workspaceId);
    return dto;
  });
}

/** Archives a board. Only admins or the person who created it may do this. */
export async function archiveBoard(input: unknown): Promise<ActionResult<{ workspaceSlug: string }>> {
  return runAction(async () => {
    const data = parse(boardIdInput, input);
    const { user, board, role } = await requireBoard(data.boardId, "board:view");
    if (role !== "admin" && !(role === "member" && board.createdById === user.id)) {
      throw forbidden("Only workspace admins or the board's creator can archive it.");
    }
    await db.update(boards).set({ archivedAt: new Date() }).where(eq(boards.id, board.id));
    broadcast(board.id, { type: "board.resync", actorId: user.id });
    return { workspaceSlug: await revalidateWorkspace(board.workspaceId) };
  });
}

/** Turns the read-only public link on (with a fresh random token) or off. */
export async function setBoardSharing(input: unknown): Promise<ActionResult<BoardDto>> {
  return runAction(async () => {
    const data = parse(setSharingInput, input);
    const { user, board } = await requireBoard(data.boardId, "board:share");
    const updated = await db.transaction(async (tx) => {
      const [row] = await tx
        .update(boards)
        .set({ shareToken: data.enabled ? (board.shareToken ?? createToken()) : null })
        .where(eq(boards.id, board.id))
        .returning();
      await logActivity(tx, {
        workspaceId: board.workspaceId,
        boardId: board.id,
        actorId: user.id,
        type: data.enabled ? "board.shared" : "board.unshared",
      });
      return row;
    });
    const dto = toBoardDto(updated);
    broadcast(board.id, { type: "board.resync", actorId: user.id });
    if (!data.enabled) announceAccessChange([board.id], null);
    return dto;
  });
}

async function revalidateWorkspace(workspaceId: string): Promise<string> {
  const [workspace] = await db.select({ slug: workspaces.slug }).from(workspaces).where(eq(workspaces.id, workspaceId));
  if (workspace) revalidatePath(`/w/${workspace.slug}`);
  return workspace?.slug ?? "";
}
