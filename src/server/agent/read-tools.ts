import "server-only";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { env } from "@/env";
import { describeActivity } from "@/lib/activity-format";
import { ID_PATTERN } from "@/lib/ids";
import { mentionsToPlainText } from "@/lib/mentions";
import type { ActivityDto } from "@/lib/types";
import { searchInput } from "@/lib/validation";
import { requireCard } from "../access";
import { listMyWorkspaces, requireBoard, requireUser, requireWorkspace } from "../auth";
import { db } from "../db";
import { labels as labelsTable, lists } from "../db/schema";
import { notFound } from "../errors";
import {
  loadAssignedCards,
  loadBoardActivity,
  loadBoardSnapshot,
  loadCardDetails,
  loadNotifications,
  loadUserNames,
  loadWorkspaceBoards,
  loadWorkspaceMembers,
} from "../queries";
import { searchEverything } from "../search";
import { defineTool } from "./tool";

export const boardId = z.string().regex(ID_PATTERN, "Invalid id").describe("A board's id, from list_boards or search");
export const cardId = z.string().regex(ID_PATTERN, "Invalid id").describe("A card's id, from get_board, search or list_my_cards");
export const workspaceId = z.string().min(1).describe("A workspace's id, from list_workspaces");

export const boardUrl = (board: string) => `${env.NEXT_PUBLIC_APP_URL}/b/${board}`;
export const cardUrl = (board: string, card: string) => `${boardUrl(board)}?card=${card}`;

const SOMEONE = "Someone";

/** History entries as short sentences with names in them. */
async function describeHistory(entries: ActivityDto[]) {
  const ids = entries.flatMap((e) => [e.actorId, e.data.userId]).filter((id) => typeof id === "string");
  const names = await loadUserNames([...new Set(ids)]);
  const nameOf = (id: string | null | undefined) => names.get(id ?? "") ?? SOMEONE;
  return entries.map((entry) => ({
    at: entry.createdAt,
    who: nameOf(entry.actorId),
    // Exact time: the app's wording uses the reader's time zone, which the server doesn't know.
    did: entry.type === "card.due_set" ? `set the due date to ${entry.data.dueAt}` : describeActivity(entry, nameOf),
    cardId: entry.cardId,
  }));
}

/** Everything an agent can look up. None of these change anything. */
export const readTools = [
  defineTool({
    name: "list_workspaces",
    title: "List workspaces",
    description:
      "Shows who you are acting for and the workspaces (teams) they belong to, with their role in each. Guests can only look. Start here.",
    kind: "read",
    input: z.strictObject({}),
    run: async () => {
      const user = await requireUser();
      const mine = await listMyWorkspaces(user.id);
      return {
        you: { id: user.id, name: user.name },
        workspaces: mine.map(({ id, name, role }) => ({ id, name, role })),
      };
    },
  }),
  defineTool({
    name: "list_boards",
    title: "List boards",
    description: "Lists the boards in a workspace, most recently active first.",
    kind: "read",
    input: z.strictObject({ workspaceId }),
    run: async (input) => {
      const { workspace } = await requireWorkspace(input.workspaceId, "board:view");
      const rows = await loadWorkspaceBoards(workspace.id);
      return rows.map(({ id, title, updatedAt, listCount, cardCount }) => ({
        id,
        title,
        listCount,
        cardCount,
        lastActiveAt: updatedAt,
        url: boardUrl(id),
      }));
    },
  }),
  defineTool({
    name: "list_members",
    title: "List members",
    description:
      "Lists the people in a workspace, with the ids needed to assign or mention them. If a name could mean more than one person, ask which one instead of guessing.",
    kind: "read",
    input: z.strictObject({ workspaceId }),
    run: async (input) => {
      const { workspace } = await requireWorkspace(input.workspaceId, "board:view");
      const members = await loadWorkspaceMembers(workspace.id);
      // Email addresses stay out: an agent doesn't need them.
      return members.map(({ id, name, role }) => ({ id, name, role }));
    },
  }),
  defineTool({
    name: "search",
    title: "Search",
    description:
      "Finds boards and cards by words in their title or description, across all workspaces. Comments are not searched. Use it to check whether something is already on a board before adding it.",
    kind: "read",
    input: z.strictObject({ query: searchInput.shape.q }),
    run: async (input) => {
      const user = await requireUser();
      const results = await searchEverything(user.id, input.query);
      return results.map((result) =>
        result.kind === "board"
          ? { kind: result.kind, id: result.id, title: result.title, workspace: result.workspaceName, url: boardUrl(result.id) }
          : {
              kind: result.kind,
              id: result.id,
              title: result.title,
              list: result.listTitle,
              board: result.boardTitle,
              boardId: result.boardId,
              snippet: result.snippet,
              url: cardUrl(result.boardId, result.id),
            },
      );
    },
  }),
  defineTool({
    name: "get_board",
    title: "Read a board",
    description:
      "Shows a whole board: its lists and cards in order, plus its labels and the people who can be assigned. Use get_card for one card's description, checklists and comments.",
    kind: "read",
    input: z.strictObject({ boardId }),
    run: async (input) => {
      const { user, board, role } = await requireBoard(input.boardId, "board:view");
      const snapshot = await loadBoardSnapshot(board, { id: user.id, role });
      const labelNames = new Map(snapshot.labels.map((l) => [l.id, l.name || l.color]));
      const memberNames = new Map(snapshot.members.map((m) => [m.id, m.name]));
      return {
        id: board.id,
        title: board.title,
        workspace: { id: snapshot.workspace.id, name: snapshot.workspace.name },
        yourRole: role,
        url: boardUrl(board.id),
        lists: snapshot.lists.map((list) => ({
          id: list.id,
          title: list.title,
          cards: snapshot.cards
            .filter((card) => card.listId === list.id)
            .map((card) => ({
              id: card.id,
              title: card.title,
              dueAt: card.dueAt,
              dueCompleted: card.dueCompleted,
              labels: card.labelIds.map((id) => labelNames.get(id)),
              assignees: card.assigneeIds.map((id) => memberNames.get(id)),
              checklist: card.checklistTotal > 0 ? `${card.checklistDone}/${card.checklistTotal}` : null,
              comments: card.commentCount,
              hasDescription: card.hasDescription,
            })),
        })),
        labels: snapshot.labels.map(({ id, name, color }) => ({ id, name, color })),
        assignable: snapshot.members.filter((m) => m.role !== "guest").map(({ id, name }) => ({ id, name })),
      };
    },
  }),
  defineTool({
    name: "get_card",
    title: "Read a card",
    description: "Shows everything on one card: description, checklists, comments (newest first), files and history.",
    kind: "read",
    input: z.strictObject({ cardId }),
    run: async (input) => {
      const { card, board } = await requireCard(input.cardId, "board:view");
      const [details, [list], labels] = await Promise.all([
        loadCardDetails(card.id),
        db.select({ id: lists.id, title: lists.title }).from(lists).where(eq(lists.id, card.listId)),
        db.select().from(labelsTable).where(eq(labelsTable.boardId, board.id)),
      ]);
      if (!details) throw notFound("That card");
      const names = await loadUserNames([
        ...new Set([...details.card.assigneeIds, ...details.comments.flatMap((c) => c.authorId ?? [])]),
      ]);
      return {
        id: card.id,
        title: card.title,
        url: cardUrl(board.id, card.id),
        board: { id: board.id, title: board.title },
        list,
        archived: details.card.archived,
        description: details.card.descriptionText,
        dueAt: details.card.dueAt,
        dueCompleted: details.card.dueCompleted,
        labels: labels.filter((l) => details.card.labelIds.includes(l.id)).map(({ id, name, color }) => ({ id, name, color })),
        assignees: details.card.assigneeIds.map((id) => ({ id, name: names.get(id) })),
        checklists: details.checklists.map((checklist) => ({
          id: checklist.id,
          title: checklist.title,
          items: checklist.items.map(({ id, text, done }) => ({ id, text, done })),
        })),
        comments: details.comments.map((comment) => ({
          author: names.get(comment.authorId ?? "") ?? SOMEONE,
          at: comment.createdAt,
          text: mentionsToPlainText(comment.body),
        })),
        files: details.attachments.map(({ name, contentType, size }) => ({ name, contentType, size })),
        history: await describeHistory(details.activity),
      };
    },
  }),
  defineTool({
    name: "get_board_history",
    title: "Read a board's history",
    description:
      "Shows what happened on a board, newest first: cards added, moved, completed, commented on and so on. Good for questions such as what was finished this week. Returns at most 200 entries.",
    kind: "read",
    input: z.strictObject({
      boardId,
      since: z.iso.datetime({ offset: true }).optional().describe("Only show what happened after this time, such as 2030-01-31T09:00:00Z"),
    }),
    run: async (input) => {
      const { board } = await requireBoard(input.boardId, "board:view");
      return describeHistory(await loadBoardActivity(board.id, 200, input.since ? new Date(input.since) : undefined));
    },
  }),
  defineTool({
    name: "list_my_cards",
    title: "List my cards",
    description:
      "Lists the cards assigned to the person you are acting for, on all their boards, earliest due date first. Cards without a due date come last.",
    kind: "read",
    input: z.strictObject({}),
    run: async () => {
      const user = await requireUser();
      const rows = await loadAssignedCards(user.id);
      return rows.map((card) => ({
        id: card.id,
        title: card.title,
        dueAt: card.dueAt?.toISOString() ?? null,
        dueCompleted: card.dueCompletedAt !== null,
        list: card.listTitle,
        board: card.boardTitle,
        boardId: card.boardId,
        workspace: card.workspaceName,
        url: cardUrl(card.boardId, card.id),
      }));
    },
  }),
  defineTool({
    name: "list_my_notifications",
    title: "List my notifications",
    description:
      "Shows the latest notifications of the person you are acting for: mentions, assigned cards and cards due soon. Reading them here doesn't mark them as read.",
    kind: "read",
    input: z.strictObject({}),
    run: async () => {
      const user = await requireUser();
      const { items, unread } = await loadNotifications(user.id);
      return {
        unread,
        items: items.map((n) => ({
          type: n.type,
          from: n.actor?.name ?? null,
          card: n.data.cardTitle ?? null,
          board: n.data.boardTitle ?? null,
          text: n.data.excerpt ?? null,
          at: n.createdAt,
          read: n.readAt !== null,
          url: n.boardId && n.cardId ? cardUrl(n.boardId, n.cardId) : null,
        })),
      };
    },
  }),
];
