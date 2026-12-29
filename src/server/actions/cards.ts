"use server";

import { and, eq } from "drizzle-orm";
import { positionAfter, positionAtEnd } from "@/lib/ordering";
import type { ActionResult, CardSummary } from "@/lib/types";
import {
  cardIdInput,
  createCardInput,
  moveCardInput,
  toggleAssigneeInput,
  toggleCardLabelInput,
  updateCardInput,
} from "@/lib/validation";
import { lockBoard, requireCard, requireList } from "../access";
import { logActivity } from "../activity";
import { db, type Tx } from "../db";
import { attachments, cardAssignees, cardLabels, cards, labels, lists, memberships } from "../db/schema";
import { syncDescriptions } from "../description-sync";
import { AppError, notFound, parse, runAction } from "../errors";
import { broadcast } from "../liveblocks";
import { createNotifications, queueNotificationEmails } from "../notify";
import { loadCardSummary } from "../queries";

async function summaryOrThrow(tx: Tx, cardId: string): Promise<CardSummary> {
  const summary = await loadCardSummary(tx, cardId);
  if (!summary) throw notFound("That card");
  return summary;
}

/** Adds a card to a list, at the end or right after `afterCardId`. */
export async function createCard(input: unknown): Promise<ActionResult<CardSummary>> {
  return runAction(async () => {
    const data = parse(createCardInput, input);
    const { user, list, board } = await requireList(data.listId, "board:edit");
    if (list.archivedAt) throw new AppError("INVALID", "That list is archived.");

    const summary = await db.transaction(async (tx) => {
      await lockBoard(tx, board.id);
      const siblings = await tx.select({ id: cards.id, position: cards.position }).from(cards).where(eq(cards.listId, list.id));
      const position = data.afterCardId === undefined ? positionAtEnd(siblings) : positionAfter(siblings, data.afterCardId);
      const [row] = await tx
        .insert(cards)
        .values({ id: data.id, boardId: board.id, listId: list.id, title: data.title, position, createdById: user.id })
        // Retrying the same request (same id) is harmless.
        .onConflictDoNothing({ target: cards.id })
        .returning({ id: cards.id });
      if (row) {
        await logActivity(tx, {
          workspaceId: board.workspaceId,
          boardId: board.id,
          cardId: data.id,
          actorId: user.id,
          type: "card.created",
          data: { title: data.title, listTitle: list.title },
        });
      }
      const summary = await summaryOrThrow(tx, data.id);
      if (summary.boardId !== board.id) throw new AppError("CONFLICT", "That card id is taken.");
      return summary;
    });

    broadcast(board.id, { type: "card.upserted", card: summary, actorId: user.id });
    return summary;
  });
}

/** Changes a card's title, due date or cover. Only the fields that are sent change. */
export async function updateCard(input: unknown): Promise<ActionResult<CardSummary>> {
  return runAction(async () => {
    const data = parse(updateCardInput, input);
    const { user, card, board } = await requireCard(data.cardId, "board:edit");

    const patch: Partial<typeof cards.$inferInsert> = {};
    const activity: { type: string; data?: Record<string, unknown> }[] = [];

    if (data.title !== undefined && data.title !== card.title) {
      patch.title = data.title;
      activity.push({ type: "card.renamed", data: { from: card.title, to: data.title } });
    }
    if (data.dueAt !== undefined) {
      const dueAt = data.dueAt ? new Date(data.dueAt) : null;
      patch.dueAt = dueAt;
      // A new due date deserves a new reminder.
      patch.dueReminderSentAt = null;
      if (!dueAt) patch.dueCompletedAt = null;
      activity.push(dueAt ? { type: "card.due_set", data: { dueAt: data.dueAt } } : { type: "card.due_removed" });
    }
    if (data.dueCompleted !== undefined) {
      patch.dueCompletedAt = data.dueCompleted ? new Date() : null;
      if (data.dueCompleted) activity.push({ type: "card.due_completed" });
    }
    if (data.coverColor !== undefined) {
      patch.coverColor = data.coverColor;
      if (data.coverColor) patch.coverAttachmentId = null;
    }
    if (data.coverAttachmentId !== undefined) {
      if (data.coverAttachmentId) {
        const [attachment] = await db
          .select({ contentType: attachments.contentType })
          .from(attachments)
          .where(and(eq(attachments.id, data.coverAttachmentId), eq(attachments.cardId, card.id)));
        if (!attachment?.contentType.startsWith("image/")) {
          throw new AppError("INVALID", "Only images attached to this card can be used as a cover.");
        }
        patch.coverColor = null;
      }
      patch.coverAttachmentId = data.coverAttachmentId;
    }

    const summary = await db.transaction(async (tx) => {
      if (Object.keys(patch).length > 0) {
        await tx.update(cards).set(patch).where(eq(cards.id, card.id));
      }
      await logActivity(
        tx,
        activity.map((a) => ({
          workspaceId: board.workspaceId,
          boardId: board.id,
          cardId: card.id,
          actorId: user.id,
          ...a,
        })),
      );
      return summaryOrThrow(tx, card.id);
    });

    broadcast(board.id, { type: "card.upserted", card: summary, actorId: user.id }, { type: "card.details", cardId: card.id, actorId: user.id });
    return summary;
  });
}

/**
 * Moves a card to a list, right below `afterCardId` (or to the top).
 * The server works out the order key from the current state while holding the
 * board lock, so concurrent moves never get the same key and never renumber other cards.
 */
export async function moveCard(input: unknown): Promise<ActionResult<CardSummary>> {
  return runAction(async () => {
    const data = parse(moveCardInput, input);
    const { user, card, board } = await requireCard(data.cardId, "board:edit");

    const summary = await db.transaction(async (tx) => {
      await lockBoard(tx, board.id);
      const [target] = await tx.select().from(lists).where(eq(lists.id, data.toListId));
      if (!target || target.boardId !== board.id || target.archivedAt) {
        throw new AppError("INVALID", "That list no longer exists.");
      }
      const siblings = await tx.select({ id: cards.id, position: cards.position }).from(cards).where(eq(cards.listId, target.id));
      const position = positionAfter(siblings, data.afterCardId, card.id);
      await tx.update(cards).set({ listId: target.id, position }).where(eq(cards.id, card.id));

      if (target.id !== card.listId) {
        const [from] = await tx.select({ title: lists.title }).from(lists).where(eq(lists.id, card.listId));
        await logActivity(tx, {
          workspaceId: board.workspaceId,
          boardId: board.id,
          cardId: card.id,
          actorId: user.id,
          type: "card.moved",
          data: { from: from?.title, to: target.title, title: card.title },
        });
      }
      return summaryOrThrow(tx, card.id);
    });

    broadcast(board.id, { type: "card.upserted", card: summary, actorId: user.id });
    return summary;
  });
}

/** Archives a card. It disappears from the board but can be restored. */
export async function archiveCard(input: unknown): Promise<ActionResult<{ cardId: string }>> {
  return runAction(async () => {
    const data = parse(cardIdInput, input);
    const { user, card, board } = await requireCard(data.cardId, "board:edit");
    await db.transaction(async (tx) => {
      await tx.update(cards).set({ archivedAt: new Date() }).where(eq(cards.id, card.id));
      await logActivity(tx, {
        workspaceId: board.workspaceId,
        boardId: board.id,
        cardId: card.id,
        actorId: user.id,
        type: "card.archived",
        data: { title: card.title },
      });
    });
    broadcast(board.id, { type: "card.removed", cardId: card.id, actorId: user.id });
    return { cardId: card.id };
  });
}

/** Restores an archived card to its old spot (or the end of its list if that spot is gone). */
export async function restoreCard(input: unknown): Promise<ActionResult<CardSummary>> {
  return runAction(async () => {
    const data = parse(cardIdInput, input);
    const { user, card, board } = await requireCard(data.cardId, "board:edit");
    const summary = await db.transaction(async (tx) => {
      const [list] = await tx.select().from(lists).where(eq(lists.id, card.listId));
      if (list?.archivedAt) await tx.update(lists).set({ archivedAt: null }).where(eq(lists.id, list.id));
      await tx.update(cards).set({ archivedAt: null }).where(eq(cards.id, card.id));
      await logActivity(tx, {
        workspaceId: board.workspaceId,
        boardId: board.id,
        cardId: card.id,
        actorId: user.id,
        type: "card.restored",
        data: { title: card.title },
      });
      return summaryOrThrow(tx, card.id);
    });
    broadcast(board.id, { type: "board.resync", actorId: user.id });
    return summary;
  });
}

/** Adds or removes a label on a card. */
export async function toggleCardLabel(input: unknown): Promise<ActionResult<CardSummary>> {
  return runAction(async () => {
    const data = parse(toggleCardLabelInput, input);
    const { user, card, board } = await requireCard(data.cardId, "board:edit");
    const [label] = await db.select().from(labels).where(eq(labels.id, data.labelId));
    if (!label || label.boardId !== board.id) throw notFound("That label");

    const summary = await db.transaction(async (tx) => {
      if (data.on) {
        await tx.insert(cardLabels).values({ cardId: card.id, labelId: label.id }).onConflictDoNothing();
      } else {
        await tx.delete(cardLabels).where(and(eq(cardLabels.cardId, card.id), eq(cardLabels.labelId, label.id)));
      }
      await tx.update(cards).set({ updatedAt: new Date() }).where(eq(cards.id, card.id));
      return summaryOrThrow(tx, card.id);
    });
    broadcast(board.id, { type: "card.upserted", card: summary, actorId: user.id });
    return summary;
  });
}

/** Assigns or unassigns a workspace member. New assignees get a notification. */
export async function toggleAssignee(input: unknown): Promise<ActionResult<CardSummary>> {
  return runAction(async () => {
    const data = parse(toggleAssigneeInput, input);
    const { user, card, board } = await requireCard(data.cardId, "board:edit");
    const [member] = await db
      .select({ role: memberships.role })
      .from(memberships)
      .where(and(eq(memberships.workspaceId, board.workspaceId), eq(memberships.userId, data.userId)));
    if (data.on && !member) throw new AppError("INVALID", "Only workspace members can be assigned.");
    if (data.on && member?.role === "guest") throw new AppError("INVALID", "Guests can only look, so they can't be assigned.");

    let notificationIds: string[] = [];
    const summary = await db.transaction(async (tx) => {
      if (data.on) {
        const inserted = await tx
          .insert(cardAssignees)
          .values({ cardId: card.id, userId: data.userId })
          .onConflictDoNothing()
          .returning();
        if (inserted.length > 0) {
          await logActivity(tx, {
            workspaceId: board.workspaceId,
            boardId: board.id,
            cardId: card.id,
            actorId: user.id,
            type: "card.assigned",
            data: { userId: data.userId },
          });
          notificationIds = await createNotifications(tx, [
            {
              userId: data.userId,
              actorId: user.id,
              type: "assigned",
              workspaceId: board.workspaceId,
              boardId: board.id,
              cardId: card.id,
              data: { cardTitle: card.title, boardTitle: board.title },
            },
          ]);
        }
      } else {
        const removed = await tx
          .delete(cardAssignees)
          .where(and(eq(cardAssignees.cardId, card.id), eq(cardAssignees.userId, data.userId)))
          .returning();
        if (removed.length > 0) {
          await logActivity(tx, {
            workspaceId: board.workspaceId,
            boardId: board.id,
            cardId: card.id,
            actorId: user.id,
            type: "card.unassigned",
            data: { userId: data.userId },
          });
        }
      }
      await tx.update(cards).set({ updatedAt: new Date() }).where(eq(cards.id, card.id));
      return summaryOrThrow(tx, card.id);
    });

    queueNotificationEmails(notificationIds);
    broadcast(board.id, { type: "card.upserted", card: summary, actorId: user.id }, { type: "card.details", cardId: card.id, actorId: user.id });
    return summary;
  });
}

/**
 * Copies the card's collaborative description from Liveblocks into Postgres.
 * Called when someone closes a card they edited.
 */
export async function syncCardDescription(input: unknown): Promise<ActionResult<CardSummary | null>> {
  return runAction(async () => {
    const data = parse(cardIdInput, input);
    const { user, card, board } = await requireCard(data.cardId, "board:edit");
    const changed = await syncDescriptions(board.id, [card.id]);
    if (changed.length === 0) return null;
    const summary = await summaryOrThrow(db, card.id);
    broadcast(board.id, { type: "card.upserted", card: summary, actorId: user.id });
    return summary;
  });
}
