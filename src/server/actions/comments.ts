"use server";

import { and, eq, inArray } from "drizzle-orm";
import { mentionsToPlainText, parseMentions } from "@/lib/mentions";
import type { ActionResult } from "@/lib/types";
import { commentIdInput, createCommentInput, editCommentInput, toggleReactionInput } from "@/lib/validation";
import { requireCard, requireComment } from "../access";
import { logActivity } from "../activity";
import { announceCard, touchCard } from "../card-changes";
import { db } from "../db";
import { commentReactions, comments, memberships } from "../db/schema";
import { forbidden, parse, runAction } from "../errors";
import { broadcast } from "../liveblocks";
import { createNotifications, queueNotificationEmails } from "../notify";

/** The start of a comment, for history and notifications. */
function shorten(body: string): string {
  const text = mentionsToPlainText(body);
  return text.length > 280 ? `${text.slice(0, 277)}…` : text;
}

/** Posts a comment. Everyone @mentioned (who is in the workspace) gets notified. */
export async function createComment(input: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const data = parse(createCommentInput, input);
    const { user, card, board } = await requireCard(data.cardId, "comment:create");

    // Only notify real workspace members, whatever ids the text claims to mention.
    const mentioned = parseMentions(data.body);
    const validMentions = mentioned.length
      ? (
          await db
            .select({ userId: memberships.userId })
            .from(memberships)
            .where(and(eq(memberships.workspaceId, board.workspaceId), inArray(memberships.userId, mentioned)))
        ).map((m) => m.userId)
      : [];

    const excerpt = shorten(data.body);
    const notificationIds = await db.transaction(async (tx) => {
      const inserted = await tx
        .insert(comments)
        .values({ id: data.id, cardId: card.id, authorId: user.id, body: data.body })
        .onConflictDoNothing()
        .returning({ id: comments.id });
      if (inserted.length === 0) return [];
      await touchCard(tx, card.id);
      await logActivity(tx, { user, board, card }, { type: "comment.created", data: { excerpt } });
      return createNotifications(
        tx,
        validMentions.map((userId) => ({
          userId,
          actorId: user.id,
          type: "mention" as const,
          workspaceId: board.workspaceId,
          boardId: board.id,
          cardId: card.id,
          data: { cardTitle: card.title, boardTitle: board.title, excerpt },
        })),
      );
    });

    queueNotificationEmails(notificationIds);
    await announceCard({ user, board, card });
    return { id: data.id };
  });
}

/** Edits your own comment. */
export async function editComment(input: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const data = parse(editCommentInput, input);
    const { user, comment, card, board } = await requireComment(data.commentId, "comment:create");
    if (comment.authorId !== user.id) throw forbidden("You can only edit your own comments.");
    await db.update(comments).set({ body: data.body, editedAt: new Date() }).where(eq(comments.id, comment.id));
    broadcast(board.id, { type: "card.details", cardId: card.id, actorId: user.id });
    return { id: comment.id };
  });
}

/** Deletes a comment. Authors can delete their own; admins can delete any. */
export async function deleteComment(input: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const data = parse(commentIdInput, input);
    const { user, comment, card, board, role } = await requireComment(data.commentId, "comment:create");
    if (comment.authorId !== user.id && role !== "admin") throw forbidden("You can only delete your own comments.");
    await db.delete(comments).where(eq(comments.id, comment.id));
    await announceCard({ user, board, card });
    return { id: comment.id };
  });
}

/** Adds or removes your emoji reaction on a comment. */
export async function toggleReaction(input: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const data = parse(toggleReactionInput, input);
    const { user, comment, card, board } = await requireComment(data.commentId, "comment:create");
    if (data.on) {
      await db.insert(commentReactions).values({ commentId: comment.id, userId: user.id, emoji: data.emoji }).onConflictDoNothing();
    } else {
      await db
        .delete(commentReactions)
        .where(
          and(
            eq(commentReactions.commentId, comment.id),
            eq(commentReactions.userId, user.id),
            eq(commentReactions.emoji, data.emoji),
          ),
        );
    }
    broadcast(board.id, { type: "card.details", cardId: card.id, actorId: user.id });
    return { id: comment.id };
  });
}
