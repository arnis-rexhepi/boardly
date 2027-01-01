import "server-only";
import { and, eq, isNull } from "drizzle-orm";
import type { Action } from "@/lib/permissions";
import { requireBoard } from "./auth";
import { db, type Tx } from "./db";
import {
  attachments,
  boards,
  cards,
  checklistItems,
  checklists,
  comments,
  labels,
  lists,
} from "./db/schema";
import { notFound } from "./errors";

/*
 * Each helper loads a record, finds the board it belongs to and checks the
 * caller's permission on that board. Actions never touch a row without going
 * through one of these.
 */

export async function requireList(listId: string, action: Action) {
  const [list] = await db.select().from(lists).where(eq(lists.id, listId));
  if (!list) throw notFound("That list");
  return { list, ...(await requireBoard(list.boardId, action)) };
}

export async function requireCard(cardId: string, action: Action) {
  const [card] = await db.select().from(cards).where(eq(cards.id, cardId));
  if (!card) throw notFound("That card");
  return { card, ...(await requireBoard(card.boardId, action)) };
}

export async function requireLabel(labelId: string, action: Action) {
  const [label] = await db.select().from(labels).where(eq(labels.id, labelId));
  if (!label) throw notFound("That label");
  return { label, ...(await requireBoard(label.boardId, action)) };
}

export async function requireChecklist(checklistId: string, action: Action) {
  const [row] = await db
    .select({ checklist: checklists, card: cards })
    .from(checklists)
    .innerJoin(cards, eq(cards.id, checklists.cardId))
    .where(eq(checklists.id, checklistId));
  if (!row) throw notFound("That checklist");
  return { ...row, ...(await requireBoard(row.card.boardId, action)) };
}

export async function requireChecklistItem(itemId: string, action: Action) {
  const [row] = await db
    .select({ item: checklistItems, checklist: checklists, card: cards })
    .from(checklistItems)
    .innerJoin(checklists, eq(checklists.id, checklistItems.checklistId))
    .innerJoin(cards, eq(cards.id, checklists.cardId))
    .where(eq(checklistItems.id, itemId));
  if (!row) throw notFound("That checklist item");
  return { ...row, ...(await requireBoard(row.card.boardId, action)) };
}

export async function requireComment(commentId: string, action: Action) {
  const [row] = await db
    .select({ comment: comments, card: cards })
    .from(comments)
    .innerJoin(cards, eq(cards.id, comments.cardId))
    .where(eq(comments.id, commentId));
  if (!row) throw notFound("That comment");
  return { ...row, ...(await requireBoard(row.card.boardId, action)) };
}

export async function requireAttachment(attachmentId: string, action: Action) {
  const [row] = await db
    .select({ attachment: attachments, card: cards })
    .from(attachments)
    .innerJoin(cards, eq(cards.id, attachments.cardId))
    .where(eq(attachments.id, attachmentId));
  if (!row) throw notFound("That attachment");
  return { ...row, ...(await requireBoard(row.card.boardId, action)) };
}

/** The board behind a public share link. Works without signing in, as long as the link is on. */
export async function requireSharedBoard(token: string) {
  const [board] = await db
    .select()
    .from(boards)
    .where(and(eq(boards.shareToken, token), isNull(boards.archivedAt)));
  if (!board) throw notFound("That board");
  return board;
}

/**
 * Locks the board row until the transaction ends. Moves and inserts on the
 * same board then run one at a time, so two people dropping cards into the
 * same gap can never be given the same order key.
 */
export async function lockBoard(tx: Tx, boardId: string) {
  await tx.select({ id: boards.id }).from(boards).where(eq(boards.id, boardId)).for("update");
}
