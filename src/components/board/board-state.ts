import { neighbourAbove, positionAfter, positionAtEnd, sortByPosition } from "@/lib/ordering";
import type { Role } from "@/lib/permissions";
import type {
  BoardDto,
  BoardEvent,
  BoardSnapshot,
  CardSummary,
  LabelDto,
  ListDto,
  Member,
  WorkspaceDto,
} from "@/lib/types";

/**
 * Everything about a board that the client holds in memory. All functions in
 * this file are pure (state in, new state out), which keeps them easy to test
 * and lets the store apply them for optimistic updates, server replies and
 * live events alike.
 */
export type BoardState = {
  board: BoardDto;
  workspace: WorkspaceDto;
  lists: Record<string, ListDto>;
  cards: Record<string, CardSummary>;
  labels: Record<string, LabelDto>;
  members: Member[];
  me: { id: string; role: Role } | null;
  /** Cards and lists archived during this session, kept so undo can bring them back instantly. */
  archivedCards: Record<string, CardSummary>;
  archivedLists: Record<string, ListDto>;
};

/** Optimistic records start "infinitely old", so any version from the server replaces them. */
export const OPTIMISTIC_TIME = new Date(0).toISOString();

const byId = <T extends { id: string }>(items: T[]) => Object.fromEntries(items.map((i) => [i.id, i]));

/** A copy of `records` without one of them. */
function without<T>(records: Record<string, T>, id: string): Record<string, T> {
  const { [id]: _, ...rest } = records;
  return rest;
}

export function stateFromSnapshot(snapshot: BoardSnapshot): BoardState {
  return {
    board: snapshot.board,
    workspace: snapshot.workspace,
    lists: byId(snapshot.lists),
    cards: byId(snapshot.cards),
    labels: byId(snapshot.labels),
    members: snapshot.members,
    me: snapshot.me,
    archivedCards: {},
    archivedLists: {},
  };
}

// ---------- Reading ----------

export function orderedLists(state: BoardState): ListDto[] {
  return sortByPosition(Object.values(state.lists));
}

/** The cards of one list, in no particular order. */
export function cardsIn(state: BoardState, listId: string): CardSummary[] {
  return Object.values(state.cards).filter((card) => card.listId === listId);
}

/** Cards grouped by list, each group in display order. Cards of archived lists are left out. */
export function cardsByList(state: BoardState): Map<string, CardSummary[]> {
  return new Map(Object.keys(state.lists).map((listId) => [listId, sortByPosition(cardsIn(state, listId))]));
}

// ---------- Applying server data (guarded by updatedAt) ----------

/** Keeps whichever version of a record is newer, so late or repeated messages can't undo newer data. */
function newer<T extends { updatedAt: string }>(current: T | undefined, incoming: T): boolean {
  return !current || current.updatedAt <= incoming.updatedAt;
}

/** Shows a card on the board, whatever version we had before. */
function putCard(state: BoardState, card: CardSummary): BoardState {
  return {
    ...state,
    cards: { ...state.cards, [card.id]: card },
    archivedCards: without(state.archivedCards, card.id),
  };
}

function putList(state: BoardState, list: ListDto): BoardState {
  return {
    ...state,
    lists: { ...state.lists, [list.id]: list },
    archivedLists: without(state.archivedLists, list.id),
  };
}

function putLabel(state: BoardState, label: LabelDto): BoardState {
  return { ...state, labels: { ...state.labels, [label.id]: label } };
}

/** Shows a card from the server, unless we already have a newer version. */
export function upsertCard(state: BoardState, card: CardSummary): BoardState {
  return newer(state.cards[card.id] ?? state.archivedCards[card.id], card) ? putCard(state, card) : state;
}

function upsertList(state: BoardState, list: ListDto): BoardState {
  return newer(state.lists[list.id] ?? state.archivedLists[list.id], list) ? putList(state, list) : state;
}

function removeCard(state: BoardState, cardId: string): BoardState {
  const card = state.cards[cardId];
  if (!card) return state;
  return { ...state, cards: without(state.cards, cardId), archivedCards: { ...state.archivedCards, [cardId]: card } };
}

function removeList(state: BoardState, listId: string): BoardState {
  const list = state.lists[listId];
  if (!list) return state;
  return { ...state, lists: without(state.lists, listId), archivedLists: { ...state.archivedLists, [listId]: list } };
}

function removeLabel(state: BoardState, labelId: string): BoardState {
  const cards = Object.values(state.cards).map((card) =>
    card.labelIds.includes(labelId) ? { ...card, labelIds: card.labelIds.filter((id) => id !== labelId) } : card,
  );
  return { ...state, labels: without(state.labels, labelId), cards: byId(cards) };
}

/** Updates the board's own details. Live events leave out the share link, so the one we have is kept. */
export function updateBoardDto(state: BoardState, board: Omit<BoardDto, "shareToken"> & Partial<BoardDto>): BoardState {
  return state.board.updatedAt <= board.updatedAt ? { ...state, board: { ...state.board, ...board } } : state;
}

/** Which locally tracked record a live event touches (used to hold events back while our own change is in flight). */
export function eventKey(event: BoardEvent): string | null {
  switch (event.type) {
    case "card.upserted":
      return `card:${event.card.id}`;
    case "card.removed":
      return `card:${event.cardId}`;
    case "list.upserted":
      return `list:${event.list.id}`;
    case "list.removed":
      return `list:${event.listId}`;
    case "label.upserted":
      return `label:${event.label.id}`;
    case "label.removed":
      return `label:${event.labelId}`;
    case "board.updated":
      return "board";
    default:
      return null;
  }
}

/** Applies a live event from the server. Safe to call twice with the same event. */
export function applyEvent(state: BoardState, event: BoardEvent): BoardState {
  switch (event.type) {
    case "card.upserted":
      // A card can arrive for a list we archived meanwhile; it simply stays hidden.
      return upsertCard(state, event.card);
    case "card.removed":
      return removeCard(state, event.cardId);
    case "list.upserted":
      return upsertList(state, event.list);
    case "list.removed":
      return removeList(state, event.listId);
    case "label.upserted":
      return putLabel(state, event.label);
    case "label.removed":
      return removeLabel(state, event.labelId);
    case "board.updated":
      return updateBoardDto(state, event.board);
    default:
      return state;
  }
}

// ---------- Commands: optimistic updates, server calls, undo ----------

export type Command =
  | { type: "createCard"; input: { id: string; listId: string; title: string; afterCardId?: string | null } }
  | {
      type: "updateCard";
      input: {
        cardId: string;
        title?: string;
        dueAt?: string | null;
        dueCompleted?: boolean;
        coverColor?: string | null;
        coverAttachmentId?: string | null;
      };
    }
  | { type: "moveCard"; input: { cardId: string; toListId: string; afterCardId: string | null } }
  | { type: "archiveCard"; input: { cardId: string } }
  | { type: "restoreCard"; input: { cardId: string } }
  | { type: "toggleCardLabel"; input: { cardId: string; labelId: string; on: boolean } }
  | { type: "toggleAssignee"; input: { cardId: string; userId: string; on: boolean } }
  | { type: "createList"; input: { boardId: string; id: string; title: string } }
  | { type: "renameList"; input: { listId: string; title: string } }
  | { type: "moveList"; input: { listId: string; afterListId: string | null } }
  | { type: "archiveList"; input: { listId: string } }
  | { type: "restoreList"; input: { listId: string } }
  | { type: "updateBoard"; input: { boardId: string; title?: string; background?: string } }
  | { type: "createLabel"; input: { boardId: string; id: string; name: string; color: string } }
  | { type: "updateLabel"; input: { labelId: string; name?: string; color?: string } }
  | { type: "deleteLabel"; input: { labelId: string } };

/** What a command of one type carries. */
type Input<T extends Command["type"]> = Extract<Command, { type: T }>["input"];

/** The records a command changes. While a command is in flight, live events for these keys wait. */
export function commandKeys(command: Command): string[] {
  const i = command.input as Record<string, string | undefined>;
  switch (command.type) {
    case "createCard":
      return [`card:${i.id}`];
    case "createList":
      return [`list:${i.id}`];
    case "createLabel":
      return [`label:${i.id}`];
    case "updateBoard":
      return ["board"];
    default:
      if (i.cardId) return [`card:${i.cardId}`];
      if (i.listId) return [`list:${i.listId}`];
      if (i.labelId) return [`label:${i.labelId}`];
      return [];
  }
}

const COLLECTIONS = { card: "cards", list: "lists", label: "labels" } as const;

/** Looks up a record by its key, as made by `commandKeys`. Archived ones count too. */
export function readRecord(state: BoardState, key: string): unknown {
  const [kind, id] = key.split(":");
  if (kind === "board") return state.board;
  if (kind === "card") return state.cards[id] ?? state.archivedCards[id];
  if (kind === "list") return state.lists[id] ?? state.archivedLists[id];
  return state.labels[id];
}

/** Puts back a record from `readRecord`. Without a value, the record is taken off the board. */
export function writeRecord(state: BoardState, key: string, value: unknown): BoardState {
  const [kind, id] = key.split(":");
  if (kind === "board") return { ...state, board: value as BoardDto };
  const name = COLLECTIONS[kind as keyof typeof COLLECTIONS];
  const others = without<unknown>(state[name], id);
  return { ...state, [name]: value ? { ...others, [id]: value } : others };
}

/** Adds `id` to a list of ids, or takes it out. */
function toggled(ids: string[], id: string, on: boolean): string[] {
  const others = ids.filter((other) => other !== id);
  return on ? [...others, id] : others;
}

/** Shows the effect of a command immediately, before the server confirms it. */
export function applyOptimistic(state: BoardState, command: Command): BoardState {
  switch (command.type) {
    case "createCard": {
      const { id, listId, title, afterCardId } = command.input;
      const siblings = cardsIn(state, listId);
      const position = afterCardId === undefined ? positionAtEnd(siblings) : positionAfter(siblings, afterCardId);
      return putCard(state, {
        id,
        boardId: state.board.id,
        listId,
        title,
        position,
        dueAt: null,
        dueCompleted: false,
        coverColor: null,
        coverImageUrl: null,
        labelIds: [],
        assigneeIds: [],
        checklistDone: 0,
        checklistTotal: 0,
        commentCount: 0,
        attachmentCount: 0,
        hasDescription: false,
        updatedAt: OPTIMISTIC_TIME,
      });
    }
    case "updateCard": {
      const { cardId, coverAttachmentId, ...changes } = command.input;
      const card = state.cards[cardId];
      if (!card) return state;
      return putCard(state, {
        ...card,
        ...changes,
        // A card without a due date can't be done, and a card has one cover: a color or an image.
        ...(changes.dueAt === null && { dueCompleted: false }),
        ...((changes.coverColor || coverAttachmentId === null) && { coverImageUrl: null }),
      });
    }
    case "moveCard": {
      const { cardId, toListId, afterCardId } = command.input;
      const card = state.cards[cardId];
      if (!card || !state.lists[toListId]) return state;
      const position = positionAfter(cardsIn(state, toListId), afterCardId, cardId);
      return putCard(state, { ...card, listId: toListId, position });
    }
    case "archiveCard":
      return removeCard(state, command.input.cardId);
    case "restoreCard": {
      const card = state.archivedCards[command.input.cardId];
      return card ? putCard(state, card) : state;
    }
    case "toggleCardLabel": {
      const { cardId, labelId, on } = command.input;
      const card = state.cards[cardId];
      return card ? putCard(state, { ...card, labelIds: toggled(card.labelIds, labelId, on) }) : state;
    }
    case "toggleAssignee": {
      const { cardId, userId, on } = command.input;
      const card = state.cards[cardId];
      return card ? putCard(state, { ...card, assigneeIds: toggled(card.assigneeIds, userId, on) }) : state;
    }
    case "createList":
      return putList(state, {
        id: command.input.id,
        boardId: state.board.id,
        title: command.input.title,
        position: positionAtEnd(Object.values(state.lists)),
        updatedAt: OPTIMISTIC_TIME,
      });
    case "renameList": {
      const list = state.lists[command.input.listId];
      return list ? putList(state, { ...list, title: command.input.title }) : state;
    }
    case "moveList": {
      const list = state.lists[command.input.listId];
      if (!list) return state;
      const position = positionAfter(Object.values(state.lists), command.input.afterListId, list.id);
      return putList(state, { ...list, position });
    }
    case "archiveList":
      return removeList(state, command.input.listId);
    case "restoreList": {
      const list = state.archivedLists[command.input.listId];
      return list ? putList(state, list) : state;
    }
    case "updateBoard": {
      const { boardId: _, ...changes } = command.input;
      return { ...state, board: { ...state.board, ...changes } };
    }
    case "createLabel":
      return putLabel(state, command.input);
    case "updateLabel": {
      const { labelId, ...changes } = command.input;
      const label = state.labels[labelId];
      return label ? putLabel(state, { ...label, ...changes }) : state;
    }
    case "deleteLabel":
      return removeLabel(state, command.input.labelId);
  }
}

export type HistoryEntry = { label: string; undo: Command; redo: Command };

/**
 * Works out how to undo a command, from the state *before* it runs.
 * Returns null for commands that can't be undone (like deleting a label).
 */
export function historyEntryFor(state: BoardState, command: Command): HistoryEntry | null {
  switch (command.type) {
    case "createCard":
      return {
        label: "Add card",
        undo: { type: "archiveCard", input: { cardId: command.input.id } },
        // Redo restores the same card instead of creating a duplicate.
        redo: { type: "restoreCard", input: { cardId: command.input.id } },
      };
    case "moveCard": {
      const card = state.cards[command.input.cardId];
      if (!card) return null;
      const siblings = sortByPosition(cardsIn(state, card.listId)).map((c) => c.id);
      return {
        label: "Move card",
        undo: {
          type: "moveCard",
          input: { cardId: card.id, toListId: card.listId, afterCardId: neighbourAbove(siblings, card.id) },
        },
        redo: command,
      };
    }
    case "updateCard": {
      const card = state.cards[command.input.cardId];
      if (!card) return null;
      const { title, dueAt, dueCompleted } = command.input;
      // Cover changes aren't undoable: the previous cover image isn't known on the client.
      if (title === undefined && dueAt === undefined && dueCompleted === undefined) return null;
      const before: Input<"updateCard"> = { cardId: card.id };
      if (title !== undefined) before.title = card.title;
      if (dueAt !== undefined) before.dueAt = card.dueAt;
      if (dueCompleted !== undefined || dueAt !== undefined) before.dueCompleted = card.dueCompleted;
      return {
        label: title !== undefined ? "Rename card" : "Change due date",
        undo: { type: "updateCard", input: before },
        redo: command,
      };
    }
    case "archiveCard":
      return { label: "Archive card", undo: { type: "restoreCard", input: command.input }, redo: command };
    case "restoreCard":
      return { label: "Restore card", undo: { type: "archiveCard", input: command.input }, redo: command };
    case "toggleCardLabel":
      return {
        label: command.input.on ? "Add label" : "Remove label",
        undo: { type: "toggleCardLabel", input: { ...command.input, on: !command.input.on } },
        redo: command,
      };
    case "toggleAssignee":
      return {
        label: command.input.on ? "Assign" : "Unassign",
        undo: { type: "toggleAssignee", input: { ...command.input, on: !command.input.on } },
        redo: command,
      };
    case "createList":
      return {
        label: "Add list",
        undo: { type: "archiveList", input: { listId: command.input.id } },
        redo: { type: "restoreList", input: { listId: command.input.id } },
      };
    case "renameList": {
      const list = state.lists[command.input.listId];
      if (!list) return null;
      return { label: "Rename list", undo: { type: "renameList", input: { listId: list.id, title: list.title } }, redo: command };
    }
    case "moveList": {
      const list = state.lists[command.input.listId];
      if (!list) return null;
      const siblings = orderedLists(state).map((l) => l.id);
      return {
        label: "Move list",
        undo: { type: "moveList", input: { listId: list.id, afterListId: neighbourAbove(siblings, list.id) } },
        redo: command,
      };
    }
    case "archiveList":
      return { label: "Archive list", undo: { type: "restoreList", input: command.input }, redo: command };
    case "restoreList":
      return { label: "Restore list", undo: { type: "archiveList", input: command.input }, redo: command };
    case "updateBoard": {
      const before: Input<"updateBoard"> = { boardId: state.board.id };
      if (command.input.title !== undefined) before.title = state.board.title;
      if (command.input.background !== undefined) before.background = state.board.background;
      return { label: command.input.title !== undefined ? "Rename board" : "Change background", undo: { type: "updateBoard", input: before }, redo: command };
    }
    default:
      return null;
  }
}

/** Writes a server action's answer into the state, replacing the optimistic guess. */
export function settleCommand(state: BoardState, command: Command, data: unknown): BoardState {
  switch (command.type) {
    case "createCard":
    case "updateCard":
    case "moveCard":
    case "restoreCard":
    case "toggleCardLabel":
    case "toggleAssignee":
      return upsertCard(state, data as CardSummary);
    case "createList":
    case "renameList":
    case "moveList":
    case "restoreList":
      return upsertList(state, data as ListDto);
    case "updateBoard":
      return updateBoardDto(state, data as BoardDto);
    case "createLabel":
    case "updateLabel":
      return putLabel(state, data as LabelDto);
    case "deleteLabel":
      return removeLabel(state, command.input.labelId);
    case "archiveCard":
    case "archiveList":
      return state;
  }
}
