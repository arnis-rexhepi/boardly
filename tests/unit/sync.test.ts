import { describe, expect, it, vi } from "vitest";
import { initialPositions } from "@/lib/ordering";
import type { ActionResult, CardSummary } from "@/lib/types";
import { applyOptimistic, settleCommand, type Command } from "@/components/board/board-state";
import { BoardStore, History } from "@/components/board/board-store";
import { MutationQueue } from "@/components/board/mutation-queue";
import { card, list, snapshot } from "./fixtures";

const [p0, p1] = initialPositions(2);
const later = "2026-03-01T12:05:00.000Z";

function setup(send: (command: Command) => Promise<ActionResult<unknown>>) {
  const store = new BoardStore(
    snapshot(
      [list({ id: "todo", position: p0 }), list({ id: "done", position: p1 })],
      [card({ id: "a", listId: "todo", position: p0 }), card({ id: "b", listId: "todo", position: p1 })],
    ),
  );
  const rejected = vi.fn();
  const signedOut = vi.fn();
  const queue = new MutationQueue({
    storageKey: "test",
    store,
    send,
    // Tests that don't care about the server's answer reply with null.
    settle: (state, command, data) => (data ? settleCommand(state, command, data) : state),
    onRejected: rejected,
    onSignedOut: signedOut,
    onBackOnline: vi.fn(),
  });
  // What the board does on every change: queue it, then show it right away.
  const dispatch = (command: Command) => {
    queue.enqueue(command, store.getState());
    store.update((s) => applyOptimistic(s, command));
  };
  return { store, queue, dispatch, rejected, signedOut };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("mutation queue", () => {
  it("sends changes one at a time, in order", async () => {
    const sent: string[] = [];
    let release!: () => void;
    const { dispatch } = setup(async (command) => {
      sent.push(command.type);
      if (sent.length === 1) await new Promise<void>((resolve) => (release = resolve));
      return { ok: true, data: null };
    });

    dispatch({ type: "renameList", input: { listId: "todo", title: "Backlog" } });
    dispatch({ type: "moveCard", input: { cardId: "a", toListId: "done", afterCardId: null } });
    await flush();
    expect(sent).toEqual(["renameList"]);
    release();
    await flush();
    expect(sent).toEqual(["renameList", "moveCard"]);
  });

  it("puts things back when the server says no", async () => {
    const { store, dispatch, rejected } = setup(async () => ({ ok: false, error: "Not allowed", code: "FORBIDDEN" }));
    dispatch({ type: "moveCard", input: { cardId: "a", toListId: "done", afterCardId: null } });
    expect(store.getState().cards.a.listId).toBe("done");
    await flush();
    expect(store.getState().cards.a.listId).toBe("todo");
    expect(rejected).toHaveBeenCalledWith(expect.objectContaining({ type: "moveCard" }), "Not allowed");
  });

  it("doesn't flash back to an earlier change when the same thing is changed twice", async () => {
    const answers: ((title: string) => void)[] = [];
    const { store, dispatch } = setup(
      () =>
        new Promise((resolve) =>
          answers.push((title) => resolve({ ok: true, data: list({ id: "todo", position: p0, title, updatedAt: later }) })),
        ),
    );
    const title = () => store.getState().lists.todo.title;

    dispatch({ type: "renameList", input: { listId: "todo", title: "First" } });
    dispatch({ type: "renameList", input: { listId: "todo", title: "Second" } });
    answers[0]("First");
    await flush();
    expect(title()).toBe("Second");
    answers[1]("Second");
    await flush();
    expect(title()).toBe("Second");
  });

  it("keeps a later change when the server refuses an earlier one", async () => {
    const { store, dispatch } = setup(async (command) =>
      command.type === "moveCard"
        ? { ok: false, error: "Not allowed", code: "FORBIDDEN" }
        : { ok: true, data: null },
    );
    dispatch({ type: "moveCard", input: { cardId: "a", toListId: "done", afterCardId: null } });
    dispatch({ type: "updateCard", input: { cardId: "a", title: "New title" } });
    await flush();
    expect(store.getState().cards.a).toMatchObject({ listId: "todo", title: "New title" });
  });

  it("keeps changes while offline and sends them when back online", async () => {
    vi.useFakeTimers();
    let online = false;
    const send = vi.fn(async (): Promise<ActionResult<unknown>> => {
      if (!online) throw new TypeError("Failed to fetch");
      return { ok: true, data: null };
    });
    const { store, queue, dispatch } = setup(send);

    dispatch({ type: "renameList", input: { listId: "todo", title: "Backlog" } });
    await vi.advanceTimersByTimeAsync(0);
    expect(queue.getStatus()).toEqual({ pending: 1, offline: true });
    // The change stays visible while we wait.
    expect(store.getState().lists.todo.title).toBe("Backlog");

    online = true;
    queue.setOnline(true);
    await vi.advanceTimersByTimeAsync(0);
    expect(queue.getStatus()).toEqual({ pending: 0, offline: false });
    expect(send).toHaveBeenCalledTimes(2);
  });

  it("keeps a change when the sign-in has lapsed, and sends it once it is back", async () => {
    vi.useFakeTimers();
    let signedIn = false;
    const { store, queue, dispatch, rejected, signedOut } = setup(async () =>
      signedIn ? { ok: true, data: null } : { ok: false, error: "Please sign in again.", code: "UNAUTHENTICATED" },
    );

    dispatch({ type: "renameList", input: { listId: "todo", title: "Backlog" } });
    await vi.advanceTimersByTimeAsync(0);
    // A single such answer is often just a gap while the sign-in renews itself.
    expect(signedOut).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(signedOut).toHaveBeenCalledTimes(1);
    expect(store.getState().lists.todo.title).toBe("Backlog");
    expect(queue.getStatus().pending).toBe(1);

    signedIn = true;
    await vi.advanceTimersByTimeAsync(30_000);
    expect(queue.getStatus().pending).toBe(0);
    expect(rejected).not.toHaveBeenCalled();
  });

  it("tells when a new card is saved, so its details can be loaded", async () => {
    let release!: () => void;
    const { queue, dispatch } = setup(async (command) => {
      if (command.type === "createCard") await new Promise<void>((resolve) => (release = resolve));
      return { ok: true, data: null };
    });
    const created = vi.fn();

    dispatch({ type: "createCard", input: { id: "new", listId: "todo", title: "New" } });
    void queue.whenCardCreated("new").then(created);
    await flush();
    expect(created).not.toHaveBeenCalled();
    // Cards the server already knows never wait.
    await queue.whenCardCreated("a");

    release();
    await flush();
    expect(created).toHaveBeenCalledOnce();
  });

  it("stops waiting for a new card when the server refuses it", async () => {
    const { queue, dispatch } = setup(async () => ({ ok: false, error: "Not allowed", code: "FORBIDDEN" }));
    dispatch({ type: "createCard", input: { id: "new", listId: "todo", title: "New" } });
    await expect(queue.whenCardCreated("new")).resolves.toBeUndefined();
  });
});

describe("board store", () => {
  it("holds back someone else's update to a card we are still saving", async () => {
    let release!: (value: ActionResult<unknown>) => void;
    const { store, dispatch } = setup(() => new Promise((resolve) => (release = resolve)));

    dispatch({ type: "moveCard", input: { cardId: "a", toListId: "done", afterCardId: null } });
    // An older update from another person arrives while ours is in flight.
    store.receive({
      type: "card.upserted",
      actorId: "someone",
      card: card({ id: "a", listId: "todo", position: p0, title: "Renamed by Bo" }),
    });
    expect(store.getState().cards.a.listId).toBe("done");

    const saved: CardSummary = card({ id: "a", listId: "done", position: p0, updatedAt: later });
    release({ ok: true, data: saved });
    await flush();
    // Our confirmed version is newer, so the held update doesn't drag the card back.
    expect(store.getState().cards.a.listId).toBe("done");
  });
});

describe("history", () => {
  it("undoes and redoes in the right order", () => {
    const history = new History();
    const entry = (label: string) => ({
      label,
      undo: { type: "archiveCard" as const, input: { cardId: label } },
      redo: { type: "restoreCard" as const, input: { cardId: label } },
    });
    history.push(entry("one"));
    history.push(entry("two"));
    expect(history.popUndo()?.label).toBe("two");
    expect(history.popRedo()?.label).toBe("two");
    expect(history.popUndo()?.label).toBe("two");
    expect(history.popUndo()?.label).toBe("one");
    expect(history.popUndo()).toBeUndefined();
  });

  it("forgets the redo stack after a new change", () => {
    const history = new History();
    const entry = { label: "x", undo: { type: "archiveCard" as const, input: { cardId: "x" } }, redo: { type: "restoreCard" as const, input: { cardId: "x" } } };
    history.push(entry);
    history.popUndo();
    history.push({ ...entry, label: "y" });
    expect(history.popRedo()).toBeUndefined();
  });
});
