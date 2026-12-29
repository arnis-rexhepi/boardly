import { describe, expect, it } from "vitest";
import { compareKeys, initialPositions, sortByPosition } from "@/lib/ordering";
import {
  applyEvent,
  applyOptimistic,
  cardsByList,
  historyEntryFor,
  OPTIMISTIC_TIME,
  stateFromSnapshot,
} from "@/components/board/board-state";
import { card, list, NOW, snapshot } from "./fixtures";

const [p0, p1, p2] = initialPositions(3);
const later = "2026-03-01T12:05:00.000Z";
const earlier = "2026-03-01T11:55:00.000Z";

function board() {
  return stateFromSnapshot(
    snapshot(
      [list({ id: "todo", position: p0 }), list({ id: "done", position: p1 })],
      [
        card({ id: "a", listId: "todo", position: p0 }),
        card({ id: "b", listId: "todo", position: p1 }),
        card({ id: "c", listId: "todo", position: p2 }),
      ],
    ),
  );
}

const ids = (state: ReturnType<typeof board>, listId: string) => (cardsByList(state).get(listId) ?? []).map((c) => c.id);

describe("live events", () => {
  it("applies the same event twice without changing the result", () => {
    const event = { type: "card.upserted" as const, actorId: "u", card: card({ id: "a", listId: "done", position: p0, updatedAt: later }) };
    const once = applyEvent(board(), event);
    const twice = applyEvent(once, event);
    expect(twice).toEqual(once);
    expect(ids(twice, "done")).toEqual(["a"]);
  });

  it("ignores an event that is older than what we already have", () => {
    const state = applyEvent(board(), {
      type: "card.upserted",
      actorId: "u",
      card: card({ id: "a", listId: "done", position: p0, updatedAt: later }),
    });
    const stale = applyEvent(state, {
      type: "card.upserted",
      actorId: "u",
      card: card({ id: "a", listId: "todo", position: p0, updatedAt: earlier }),
    });
    expect(stale.cards.a.listId).toBe("done");
  });

  it("moves removed cards aside so undo can bring them back", () => {
    const state = applyEvent(board(), { type: "card.removed", actorId: "u", cardId: "b" });
    expect(state.cards.b).toBeUndefined();
    expect(state.archivedCards.b.id).toBe("b");
  });

  it("keeps the share link we know when a live event changes the board's title", () => {
    const start = board();
    const shared = { ...start, board: { ...start.board, shareToken: "link" } };
    const { shareToken: _token, ...details } = { ...shared.board, title: "Renamed", updatedAt: later };
    const state = applyEvent(shared, { type: "board.updated", actorId: "u", board: details });
    expect(state.board).toMatchObject({ title: "Renamed", shareToken: "link" });
  });
});

describe("optimistic updates", () => {
  it("moves a card to the top of another list", () => {
    const state = applyOptimistic(board(), { type: "moveCard", input: { cardId: "b", toListId: "done", afterCardId: null } });
    expect(ids(state, "done")).toEqual(["b"]);
    expect(ids(state, "todo")).toEqual(["a", "c"]);
  });

  it("reorders inside a list by changing only the moved card's key", () => {
    const before = board();
    const state = applyOptimistic(before, { type: "moveCard", input: { cardId: "a", toListId: "todo", afterCardId: "c" } });
    expect(ids(state, "todo")).toEqual(["b", "c", "a"]);
    expect(state.cards.b.position).toBe(before.cards.b.position);
    expect(state.cards.c.position).toBe(before.cards.c.position);
  });

  it("adds new cards as placeholders the server will replace", () => {
    const state = applyOptimistic(board(), {
      type: "createCard",
      input: { id: "new", listId: "todo", title: "New one" },
    });
    expect(ids(state, "todo").at(-1)).toBe("new");
    expect(state.cards.new.updatedAt).toBe(OPTIMISTIC_TIME);
    // Any real version from the server wins over the placeholder.
    const confirmed = applyEvent(state, {
      type: "card.upserted",
      actorId: "u",
      card: card({ id: "new", listId: "todo", position: state.cards.new.position, title: "New one", updatedAt: NOW }),
    });
    expect(confirmed.cards.new.updatedAt).toBe(NOW);
  });

  it("keeps lists in order when one moves", () => {
    const state = applyOptimistic(board(), { type: "moveList", input: { listId: "todo", afterListId: "done" } });
    const order = sortByPosition(Object.values(state.lists)).map((l) => l.id);
    expect(order).toEqual(["done", "todo"]);
    expect(compareKeys(state.lists.todo.position, state.lists.done.position)).toBeGreaterThan(0);
  });
});

describe("undo", () => {
  it("undoes a move by moving the card back under its old neighbour", () => {
    const before = board();
    const entry = historyEntryFor(before, { type: "moveCard", input: { cardId: "c", toListId: "done", afterCardId: null } });
    expect(entry?.undo).toEqual({ type: "moveCard", input: { cardId: "c", toListId: "todo", afterCardId: "b" } });
  });

  it("undoes a new card by archiving it, and redoes by restoring the same card", () => {
    const entry = historyEntryFor(board(), { type: "createCard", input: { id: "n", listId: "todo", title: "x" } });
    expect(entry?.undo.type).toBe("archiveCard");
    expect(entry?.redo).toEqual({ type: "restoreCard", input: { cardId: "n" } });
  });

  it("undoes a rename with the old title", () => {
    const entry = historyEntryFor(board(), { type: "updateCard", input: { cardId: "a", title: "Renamed" } });
    expect(entry?.undo).toEqual({ type: "updateCard", input: { cardId: "a", title: "Card a" } });
  });

  it("flips label toggles", () => {
    const entry = historyEntryFor(board(), { type: "toggleCardLabel", input: { cardId: "a", labelId: "l", on: true } });
    expect(entry?.undo).toEqual({ type: "toggleCardLabel", input: { cardId: "a", labelId: "l", on: false } });
  });
});
