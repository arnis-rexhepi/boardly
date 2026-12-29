import "server-only";
import { and, asc, count, desc, eq, gte, inArray, isNull, max, ne, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { sortByPosition } from "@/lib/ordering";
import type {
  ActivityDto,
  BoardDto,
  BoardSnapshot,
  CardDetails,
  CardSummary,
  LabelDto,
  ListDto,
  Member,
  NotificationDto,
} from "@/lib/types";
import type { Role } from "@/lib/permissions";
import { db, type Tx } from "./db";
import {
  activities,
  attachments,
  boards,
  cardAssignees,
  cardLabels,
  cards,
  checklistItems,
  checklists,
  commentReactions,
  comments,
  labels,
  lists,
  memberships,
  notifications,
  users,
  workspaces,
  type BoardRow,
  type LabelRow,
  type ListRow,
} from "./db/schema";

const iso = (date: Date | null) => (date ? date.toISOString() : null);

export function toBoardDto(board: BoardRow): BoardDto {
  return {
    id: board.id,
    workspaceId: board.workspaceId,
    title: board.title,
    background: board.background,
    shareToken: board.shareToken,
    createdById: board.createdById,
    updatedAt: board.updatedAt.toISOString(),
  };
}

export function toListDto(list: ListRow): ListDto {
  return {
    id: list.id,
    boardId: list.boardId,
    title: list.title,
    position: list.position,
    updatedAt: list.updatedAt.toISOString(),
  };
}

export function toLabelDto(label: LabelRow): LabelDto {
  return { id: label.id, boardId: label.boardId, name: label.name, color: label.color };
}

/**
 * Who is assigned to these cards. People who left the workspace or became
 * guests are skipped: they can't work on cards, and nobody could unassign them.
 * Their assignments count again if they come back.
 */
export async function loadAssignees(tx: Tx, cardIds: string[]): Promise<{ cardId: string; userId: string }[]> {
  return tx
    .select({ cardId: cardAssignees.cardId, userId: cardAssignees.userId })
    .from(cardAssignees)
    .innerJoin(cards, eq(cards.id, cardAssignees.cardId))
    .innerJoin(boards, eq(boards.id, cards.boardId))
    .innerJoin(
      memberships,
      and(eq(memberships.workspaceId, boards.workspaceId), eq(memberships.userId, cardAssignees.userId)),
    )
    .where(and(inArray(cardAssignees.cardId, cardIds), ne(memberships.role, "guest")));
}

/**
 * Builds the summaries shown on card tiles: labels, assignees, checklist
 * progress and counts. Done in a few grouped queries rather than one per card.
 * Filtering by board skips archived cards; filtering by ids returns them too.
 */
export async function loadCardSummaries(
  tx: Tx,
  filter: { boardId: string } | { cardIds: string[] },
): Promise<CardSummary[]> {
  const where =
    "boardId" in filter
      ? and(eq(cards.boardId, filter.boardId), isNull(cards.archivedAt))
      : filter.cardIds.length > 0
        ? inArray(cards.id, filter.cardIds)
        : sql`false`;

  const rows = await tx.select().from(cards).where(where);
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);

  const [labelRows, assigneeRows, checklistRows, commentRows, attachmentRows] = await Promise.all([
    tx.select().from(cardLabels).where(inArray(cardLabels.cardId, ids)),
    loadAssignees(tx, ids),
    tx
      .select({
        cardId: checklists.cardId,
        total: sql<number>`count(${checklistItems.id})::int`,
        done: sql<number>`count(${checklistItems.id}) filter (where ${checklistItems.done})::int`,
      })
      .from(checklists)
      .leftJoin(checklistItems, eq(checklistItems.checklistId, checklists.id))
      .where(inArray(checklists.cardId, ids))
      .groupBy(checklists.cardId),
    tx
      .select({ cardId: comments.cardId, count: sql<number>`count(*)::int` })
      .from(comments)
      .where(inArray(comments.cardId, ids))
      .groupBy(comments.cardId),
    tx
      .select({ id: attachments.id, cardId: attachments.cardId, url: attachments.url })
      .from(attachments)
      .where(inArray(attachments.cardId, ids)),
  ]);

  const group = <T extends { cardId: string }>(items: T[]) => {
    const map = new Map<string, T[]>();
    for (const item of items) map.set(item.cardId, [...(map.get(item.cardId) ?? []), item]);
    return map;
  };
  const labelsByCard = group(labelRows);
  const assigneesByCard = group(assigneeRows);
  const attachmentsByCard = group(attachmentRows);
  const checklistByCard = new Map(checklistRows.map((r) => [r.cardId, r]));
  const commentsByCard = new Map(commentRows.map((r) => [r.cardId, r.count]));

  return rows.map((card) => {
    const cardAttachments = attachmentsByCard.get(card.id) ?? [];
    return {
      id: card.id,
      boardId: card.boardId,
      listId: card.listId,
      title: card.title,
      position: card.position,
      dueAt: iso(card.dueAt),
      dueCompleted: card.dueCompletedAt !== null,
      coverColor: card.coverColor,
      coverImageUrl: cardAttachments.find((a) => a.id === card.coverAttachmentId)?.url ?? null,
      labelIds: (labelsByCard.get(card.id) ?? []).map((l) => l.labelId),
      assigneeIds: (assigneesByCard.get(card.id) ?? []).map((a) => a.userId),
      checklistDone: checklistByCard.get(card.id)?.done ?? 0,
      checklistTotal: checklistByCard.get(card.id)?.total ?? 0,
      commentCount: commentsByCard.get(card.id) ?? 0,
      attachmentCount: cardAttachments.length,
      hasDescription: card.descriptionText.trim().length > 0,
      updatedAt: card.updatedAt.toISOString(),
    };
  });
}

/** Loads one card's summary (archived cards included); null when it doesn't exist. */
export async function loadCardSummary(tx: Tx, cardId: string): Promise<CardSummary | null> {
  const [summary] = await loadCardSummaries(tx, { cardIds: [cardId] });
  return summary ?? null;
}

export async function loadWorkspaceMembers(workspaceId: string): Promise<Member[]> {
  const rows = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      imageUrl: users.imageUrl,
      role: memberships.role,
    })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(eq(memberships.workspaceId, workspaceId))
    .orderBy(asc(users.name));
  return rows;
}

/** Everything needed to render a board. `me` is null for public (logged-out) viewers. */
export async function loadBoardSnapshot(
  board: BoardRow,
  me: { id: string; role: Role } | null,
): Promise<BoardSnapshot> {
  const [workspace] = await db.select().from(workspaces).where(eq(workspaces.id, board.workspaceId));
  const [listRows, labelRows, cardSummaries, members] = await Promise.all([
    db
      .select()
      .from(lists)
      .where(and(eq(lists.boardId, board.id), isNull(lists.archivedAt))),
    db.select().from(labels).where(eq(labels.boardId, board.id)).orderBy(asc(labels.createdAt)),
    loadCardSummaries(db, { boardId: board.id }),
    loadWorkspaceMembers(board.workspaceId),
  ]);

  const listIds = new Set(listRows.map((l) => l.id));
  return {
    board: toBoardDto(board),
    workspace: { id: workspace.id, slug: workspace.slug, name: workspace.name, imageUrl: workspace.imageUrl },
    lists: sortByPosition(listRows.map(toListDto)),
    // Cards in archived lists stay hidden along with their list.
    cards: sortByPosition(cardSummaries.filter((c) => listIds.has(c.listId))),
    labels: labelRows.map(toLabelDto),
    // Public viewers don't get email addresses.
    members: me ? members : members.map((m) => ({ ...m, email: "" })),
    me,
  };
}

function toActivityDto(row: typeof activities.$inferSelect): ActivityDto {
  return {
    id: row.id,
    type: row.type,
    actorId: row.actorId,
    cardId: row.cardId,
    data: row.data,
    createdAt: row.createdAt.toISOString(),
  };
}

/** Full details of one card for the card dialog. */
export async function loadCardDetails(cardId: string): Promise<CardDetails | null> {
  const [card] = await db.select().from(cards).where(eq(cards.id, cardId));
  if (!card) return null;
  const [summary] = await loadCardSummaries(db, { cardIds: [cardId] });

  const [checklistRows, itemRows, attachmentRows, commentRows, reactionRows, activityRows] = await Promise.all([
    db.select().from(checklists).where(eq(checklists.cardId, cardId)),
    db
      .select({ item: checklistItems })
      .from(checklistItems)
      .innerJoin(checklists, eq(checklists.id, checklistItems.checklistId))
      .where(eq(checklists.cardId, cardId)),
    db.select().from(attachments).where(eq(attachments.cardId, cardId)).orderBy(desc(attachments.createdAt)),
    db.select().from(comments).where(eq(comments.cardId, cardId)).orderBy(desc(comments.createdAt)),
    db
      .select({ reaction: commentReactions })
      .from(commentReactions)
      .innerJoin(comments, eq(comments.id, commentReactions.commentId))
      .where(eq(comments.cardId, cardId))
      .orderBy(asc(commentReactions.createdAt)),
    db
      .select()
      .from(activities)
      .where(eq(activities.cardId, cardId))
      .orderBy(desc(activities.createdAt))
      .limit(50),
  ]);

  const reactionsByComment = new Map<string, Map<string, string[]>>();
  for (const { reaction } of reactionRows) {
    const byEmoji = reactionsByComment.get(reaction.commentId) ?? new Map<string, string[]>();
    byEmoji.set(reaction.emoji, [...(byEmoji.get(reaction.emoji) ?? []), reaction.userId]);
    reactionsByComment.set(reaction.commentId, byEmoji);
  }

  return {
    card: {
      ...summary,
      descriptionText: card.descriptionText,
      descriptionJson: card.descriptionJson,
      createdAt: card.createdAt.toISOString(),
      createdById: card.createdById,
      archived: card.archivedAt !== null,
    },
    checklists: sortByPosition(checklistRows).map((checklist) => ({
      id: checklist.id,
      title: checklist.title,
      position: checklist.position,
      items: sortByPosition(itemRows.map((r) => r.item).filter((i) => i.checklistId === checklist.id)).map(
        (i) => ({ id: i.id, text: i.text, done: i.done, position: i.position }),
      ),
    })),
    attachments: attachmentRows.map((a) => ({
      id: a.id,
      name: a.name,
      url: a.url,
      size: a.size,
      contentType: a.contentType,
      uploadedById: a.uploadedById,
      createdAt: a.createdAt.toISOString(),
    })),
    comments: commentRows.map((c) => ({
      id: c.id,
      authorId: c.authorId,
      body: c.body,
      createdAt: c.createdAt.toISOString(),
      editedAt: iso(c.editedAt),
      reactions: [...(reactionsByComment.get(c.id) ?? new Map()).entries()].map(([emoji, userIds]) => ({
        emoji,
        userIds,
      })),
    })),
    activity: activityRows.map(toActivityDto),
  };
}

/** Most recent activity across a board, optionally only what happened after `since`. */
export async function loadBoardActivity(boardId: string, limit = 80, since?: Date): Promise<ActivityDto[]> {
  const rows = await db
    .select()
    .from(activities)
    .where(and(eq(activities.boardId, boardId), since && gte(activities.createdAt, since)))
    .orderBy(desc(activities.createdAt))
    .limit(limit);
  return rows.map(toActivityDto);
}

/** Archived cards and lists of a board, so they can be restored. */
export async function loadArchived(boardId: string) {
  const [archivedCards, archivedLists] = await Promise.all([
    db
      .select({ id: cards.id, title: cards.title, listId: cards.listId, archivedAt: cards.archivedAt })
      .from(cards)
      .where(and(eq(cards.boardId, boardId), sql`${cards.archivedAt} is not null`))
      .orderBy(desc(cards.archivedAt))
      .limit(100),
    db
      .select({ id: lists.id, title: lists.title, archivedAt: lists.archivedAt })
      .from(lists)
      .where(and(eq(lists.boardId, boardId), sql`${lists.archivedAt} is not null`))
      .orderBy(desc(lists.archivedAt)),
  ]);
  return {
    cards: archivedCards.map((c) => ({ ...c, archivedAt: iso(c.archivedAt) })),
    lists: archivedLists.map((l) => ({ ...l, archivedAt: iso(l.archivedAt) })),
  };
}


export type BoardTile = {
  id: string;
  title: string;
  background: string;
  updatedAt: string;
  listCount: number;
  cardCount: number;
};

/** Boards of a workspace with small counts, newest activity first. */
export async function loadWorkspaceBoards(workspaceId: string): Promise<BoardTile[]> {
  const active = and(eq(boards.workspaceId, workspaceId), isNull(boards.archivedAt));
  const [rows, listCounts, cardCounts, activity] = await Promise.all([
    db.select().from(boards).where(active),
    db
      .select({ boardId: lists.boardId, count: count() })
      .from(lists)
      .innerJoin(boards, eq(boards.id, lists.boardId))
      .where(and(active, isNull(lists.archivedAt)))
      .groupBy(lists.boardId),
    // Cards in an archived list are hidden on the board, so they don't count here either.
    db
      .select({ boardId: cards.boardId, count: count() })
      .from(cards)
      .innerJoin(boards, eq(boards.id, cards.boardId))
      .innerJoin(lists, eq(lists.id, cards.listId))
      .where(and(active, isNull(cards.archivedAt), isNull(lists.archivedAt)))
      .groupBy(cards.boardId),
    db
      .select({ boardId: activities.boardId, last: max(activities.createdAt) })
      .from(activities)
      .innerJoin(boards, eq(boards.id, activities.boardId))
      .where(active)
      .groupBy(activities.boardId),
  ]);
  const listsOf = new Map(listCounts.map((r) => [r.boardId, r.count]));
  const cardsOf = new Map(cardCounts.map((r) => [r.boardId, r.count]));
  const lastOf = new Map(activity.map((r) => [r.boardId, r.last]));

  return rows
    .map((board) => {
      const last = lastOf.get(board.id) ?? board.updatedAt;
      return {
        id: board.id,
        title: board.title,
        background: board.background,
        updatedAt: (last > board.updatedAt ? last : board.updatedAt).toISOString(),
        listCount: listsOf.get(board.id) ?? 0,
        cardCount: cardsOf.get(board.id) ?? 0,
      };
    })
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

/** Someone's latest notifications and how many are unread. */
export async function loadNotifications(userId: string): Promise<{ items: NotificationDto[]; unread: number }> {
  const actor = alias(users, "actor");
  const [rows, [{ unread }]] = await Promise.all([
    db
      .select({ n: notifications, actorId: actor.id, actorName: actor.name, actorImage: actor.imageUrl })
      .from(notifications)
      .leftJoin(actor, eq(actor.id, notifications.actorId))
      .where(eq(notifications.userId, userId))
      .orderBy(desc(notifications.createdAt))
      .limit(50),
    db
      .select({ unread: sql<number>`count(*)::int` })
      .from(notifications)
      .where(and(eq(notifications.userId, userId), isNull(notifications.readAt))),
  ]);

  return {
    unread,
    items: rows.map(({ n, actorId, actorName, actorImage }) => ({
      id: n.id,
      type: n.type,
      actor: actorId && actorName ? { id: actorId, name: actorName, imageUrl: actorImage } : null,
      boardId: n.boardId,
      cardId: n.cardId,
      data: n.data,
      readAt: n.readAt?.toISOString() ?? null,
      createdAt: n.createdAt.toISOString(),
    })),
  };
}

/** Cards assigned to someone on boards they can still open, earliest due date first. */
export async function loadAssignedCards(userId: string) {
  return db
    .select({
      id: cards.id,
      title: cards.title,
      dueAt: cards.dueAt,
      dueCompletedAt: cards.dueCompletedAt,
      listTitle: lists.title,
      boardId: boards.id,
      boardTitle: boards.title,
      workspaceName: workspaces.name,
    })
    .from(cardAssignees)
    .innerJoin(cards, eq(cards.id, cardAssignees.cardId))
    .innerJoin(lists, eq(lists.id, cards.listId))
    .innerJoin(boards, eq(boards.id, cards.boardId))
    .innerJoin(workspaces, eq(workspaces.id, boards.workspaceId))
    // Guests can't be assigned, so leftover assignments from before someone became one don't count.
    .innerJoin(
      memberships,
      and(eq(memberships.workspaceId, boards.workspaceId), eq(memberships.userId, userId), ne(memberships.role, "guest")),
    )
    .where(
      and(
        eq(cardAssignees.userId, userId),
        isNull(cards.archivedAt),
        isNull(lists.archivedAt),
        isNull(boards.archivedAt),
      ),
    )
    .orderBy(sql`${cards.dueAt} asc nulls last`)
    .limit(200);
}

/** Names of these people, also when they have left the workspace. */
export async function loadUserNames(userIds: string[]): Promise<Map<string, string>> {
  if (userIds.length === 0) return new Map();
  const rows = await db.select({ id: users.id, name: users.name }).from(users).where(inArray(users.id, userIds));
  return new Map(rows.map((r) => [r.id, r.name]));
}
